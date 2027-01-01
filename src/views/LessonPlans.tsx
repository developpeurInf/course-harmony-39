/**
 * Fiches pédagogiques (جذاذات) rédigées avec l'IA. Le professeur choisit une classe, puis un ou
 * plusieurs cours de cette classe ; la fiche porte sur les cours complets ou sur certaines parties,
 * proposées par l'IA d'après les documents des cours ou saisies à la main. Déroulement complet
 * modifiable, impression A4, enregistrement. Limite de demandes atteinte : reprise automatique.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, Loader2, Minus, Pencil, Plus, Printer, Save, Sparkles, Trash2, Wand2, X } from "lucide-react";
import { PublishToLibraryButton } from "@/components/library/LibraryShared";
import { toast } from "sonner";
import { Navigate } from "@/lib/router";
import { useAuth } from "@/contexts/AuthContext";
import { useCourses } from "@/contexts/CourseContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { accessStore } from "@/contexts/AccessContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { AiProgress, useElapsed } from "@/components/ai/AiProgress";
import { getReportBranding } from "@/lib/reportBranding";
import { loadKatex } from "@/lib/mathRender";
import { buildLessonPlanHtml, readPlanHeader } from "@/lib/lessonPlanPrint";
import { openPrintable } from "@/lib/appreciations";
import { aiErrorMessage, loadAiMaterials, type CoursePart, type LessonPlan } from "@/lib/teacherAi";
import { useAiJob, waitMessage, type AiJob } from "@/lib/aiJobs";
import { Segmented } from "@/components/page/PageKit";
import { LEVELS, SUBJECTS, guessFromRoom } from "@/lib/proposed/catalog";
import type { CourseMaterialLike } from "@/lib/courseMedia";

interface RoomCourse { id: string; title: string; description: string | null; room_id: string | null; position: number | null; created_at: string }

const MIN_DURATION = 15, MAX_DURATION = 240;

/**
 * Durée en minutes : on efface et on tape librement (clavier numérique sur téléphone), les boutons
 * avancent de 5 en 5. Les limites ne s'appliquent qu'en quittant le champ, pas à chaque chiffre.
 */
function DurationInput({ value, onChange, label, less, more }: { value: number; onChange: (v: number) => void; label: string; less: string; more: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => { setText((t) => (Number(t) === value ? t : String(value))); }, [value]);
  const commit = (v: number) => {
    const n = Math.min(MAX_DURATION, Math.max(MIN_DURATION, v || value));
    setText(String(n));
    onChange(n);
  };
  const type = (raw: string) => {
    // chiffres arabes (٠-٩) acceptés
    const t = raw.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, "").slice(0, 3);
    setText(t);
    const n = Number(t);
    if (n >= MIN_DURATION && n <= MAX_DURATION) onChange(n);
  };
  const stepClass = "h-9 w-10 shrink-0 md:w-9";
  return (
    <div className="flex gap-1" dir="ltr">
      <Button type="button" variant="outline" size="icon" className={stepClass} onClick={() => commit((Number(text) || value) - 5)} aria-label={less}><Minus className="h-4 w-4" /></Button>
      <Input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={text} aria-label={label} className="min-w-0 flex-1 px-1 text-center tabular-nums"
        onFocus={(e) => e.currentTarget.select()} onChange={(e) => type(e.target.value)} onBlur={() => commit(Number(text))}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
      <Button type="button" variant="outline" size="icon" className={stepClass} onClick={() => commit((Number(text) || value) + 5)} aria-label={more}><Plus className="h-4 w-4" /></Button>
    </div>
  );
}

const ROOM_KEY = "lessonPlans.room";
const partKey = (p: CoursePart) => (p.course ? `${p.course} — ${p.title}` : p.title);
const plain = (h: string | null | undefined) => String(h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

interface Saved { id: string; title: string; level: string | null; language: string; content: LessonPlan; created_at: string }

const LABELS = {
  fr: { title: "Fiche pédagogique", level: "Niveau", duration: "Durée", competencies: "Compétences visées", objectives: "Objectifs", prerequisites: "Prérequis", materials: "Supports didactiques", steps: "Déroulement", phase: "Étape", time: "Durée", teacher: "Activités du professeur", students: "Activités des élèves", evaluation: "Évaluation", assessment: "Évaluation finale", homework: "Travail à la maison", remediation: "Remédiation / soutien" },
  ar: { title: "جذاذة", level: "المستوى", duration: "المدة", competencies: "الكفايات المستهدفة", objectives: "الأهداف", prerequisites: "المكتسبات القبلية", materials: "الوسائل الديداكتيكية", steps: "سير الحصة", phase: "المرحلة", time: "المدة", teacher: "أنشطة الأستاذ", students: "أنشطة المتعلمين", evaluation: "التقويم", assessment: "التقويم الختامي", homework: "الواجب المنزلي", remediation: "الدعم والمعالجة" },
};

const LessonPlans = () => {
  const { user } = useAuth();
  const { rooms } = useCourses();
  const { language } = useLanguage();
  const tr = useCallback((fr: string, ar: string, en: string) => (language === "ar" ? ar : language === "fr" ? fr : en), [language]);

  const [planLang, setPlanLang] = useState<"ar" | "fr">(language === "ar" ? "ar" : "fr");
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("");
  const [duration, setDuration] = useState(55);
  const [notes, setNotes] = useState("");
  const [materials, setMaterials] = useState<(CourseMaterialLike & { course_id: string })[]>([]);
  // Classe, cours de la classe et parties retenues
  const [roomId, setRoomId] = useState<string>(() => { try { return localStorage.getItem(ROOM_KEY) || ""; } catch { return ""; } });
  const [allCourses, setAllCourses] = useState<RoomCourse[]>([]);
  const [courseIds, setCourseIds] = useState<string[]>([]);
  const [scope, setScope] = useState<"full" | "parts">("full");
  const [aiParts, setAiParts] = useState<CoursePart[] | null>(null);
  const [pickedParts, setPickedParts] = useState<string[]>([]);
  const [manualParts, setManualParts] = useState<string[]>([]);
  const [manualInput, setManualInput] = useState("");
  const [useDocs, setUseDocs] = useState(true);
  const [plan, setPlan] = useState<LessonPlan | null>(null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [missing, setMissing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  const myRooms = useMemo(() => rooms.filter((r) => r.professor_id === user?.id && !r.archived_at).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })), [rooms, user?.id]);
  useEffect(() => {
    if (myRooms.length && !myRooms.some((r) => r.id === roomId)) setRoomId(myRooms[0].id);
  }, [myRooms, roomId]);
  const room = myRooms.find((r) => r.id === roomId);

  // Tous les cours du professeur, lus directement (la liste du contexte peut être limitée à une classe)
  useEffect(() => {
    if (!user?.id) return;
    void (supabase as any).from("courses").select("id, title, description, room_id, position, created_at").eq("professor_id", user.id)
      .then(({ data }: { data: RoomCourse[] | null }) => {
        const list = data || [];
        setAllCourses(list);
        void loadAiMaterials(list.map((c) => c.id)).then(setMaterials);
      });
  }, [user?.id]);
  const roomCourses = useMemo(() => allCourses.filter((c) => c.room_id === roomId)
    .sort((a, b) => (a.position ?? 1e9) - (b.position ?? 1e9) || a.created_at.localeCompare(b.created_at)), [allCourses, roomId]);
  const chosen = useMemo(() => roomCourses.filter((c) => courseIds.includes(c.id)), [roomCourses, courseIds]);

  // Niveau proposé d'après la classe (niveau et matière enregistrés, sinon devinés d'après son nom)
  useEffect(() => {
    if (!room) return;
    const g = room.level ? { level: room.level, subject: room.subject } : guessFromRoom(room.name, room.description);
    const k = planLang === "ar" ? 1 : 0;
    const label = [LEVELS.find((l) => l.key === g.level)?.label[k], SUBJECTS.find((x) => x.key === g.subject)?.label[k]].filter(Boolean).join(" · ");
    setLevel(label || room.name);
  }, [room?.id, planLang]); // eslint-disable-line react-hooks/exhaustive-deps

  // Documents lus par l'IA : le premier PDF (sinon la première image) de chaque cours choisi, 3 au plus
  const docs = useMemo(() => chosen.map((c) => {
    const list = materials.filter((m) => m.course_id === c.id);
    return list.find((m) => /\.pdf\b/i.test(`${m.file_path} ${m.file_name}`)) || list[0];
  }).filter((m): m is (typeof materials)[number] => !!m).slice(0, 3), [chosen, materials]);
  const docIds = useDocs ? docs.map((d) => d.id) : [];

  const partGroups = useMemo(() => {
    const m = new Map<string, CoursePart[]>();
    (aiParts || []).forEach((p) => m.set(p.course || "", [...(m.get(p.course || "") || []), p]));
    return [...m.entries()];
  }, [aiParts]);
  const partsText = useMemo(() => [
    ...(aiParts || []).filter((p) => pickedParts.includes(partKey(p))).map((p) => `${partKey(p)}${p.details ? ` : ${p.details}` : ""}`),
    ...manualParts,
  ], [aiParts, pickedParts, manualParts]);

  const pickRoom = (id: string) => {
    setRoomId(id);
    try { localStorage.setItem(ROOM_KEY, id); } catch { /* stockage indisponible */ }
    setCourseIds([]); setAiParts(null); setPickedParts([]);
  };
  const toggleCourse = (id: string) => {
    setCourseIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
    setAiParts(null); setPickedParts([]);
  };
  const addManual = () => {
    const v = manualInput.trim();
    if (!v) return;
    setManualParts((l) => (l.includes(v) ? l : [...l, v]));
    setManualInput("");
  };
  const coursePayload = () => chosen.map((c) => ({ title: c.title, description: plain(c.description).slice(0, 400) }));

  // Parties proposées et fiche : tâches suivies sur le serveur. Le professeur peut changer de page,
  // rafraîchir ou ouvrir l'appli sur un autre appareil : il retrouve l'avancement puis le résultat.
  type PartsMeta = { roomId: string; courseIds: string[] };
  const partsJob = useAiJob<{ parts: CoursePart[] }, PartsMeta>("course_parts", roomId ? `room:${roomId}` : "", {
    onFinish: (j, restored) => {
      const r = j.results?.[0];
      if (!r?.ok) { if (!restored) toast.error(aiErrorMessage(r?.error || j.error || "AI_ERROR", tr)); return; }
      const list = (r.data?.parts || []).filter((p) => p?.title?.trim());
      if (restored && j.meta?.courseIds?.length) setCourseIds(j.meta.courseIds);
      setScope("parts"); setAiParts(list); setPickedParts([]);
      if (!list.length && !restored) toast.error(tr("Aucune partie trouvée. Saisissez-les à la main.", "لم يتم العثور على أجزاء. أدخلها يدوياً.", "No parts found. Type them yourself."));
    },
  });
  const partsBusy = partsJob.busy;
  const suggestParts = async () => {
    if (partsBusy || !chosen.length) return;
    if (!accessStore.guard("ai.lesson_plan")) return;
    try {
      await partsJob.start([{ language: planLang, level, courses: coursePayload(), material_ids: docIds }], { meta: { roomId, courseIds } });
    } catch (e: any) {
      toast.error(aiErrorMessage(String(e?.message || ""), tr));
    }
  };
  const needParts = chosen.length > 0 && scope === "parts" && !partsText.length;
  const canGenerate = (!!topic.trim() || chosen.length > 0) && !needParts;

  const loadSaved = useCallback(async () => {
    const { data, error } = await (supabase as any).from("lesson_plans").select("id, title, level, language, content, created_at").order("created_at", { ascending: false }).limit(200);
    if (error) {
      setMissing(true);
      return;
    }
    setSaved(data || []);
  }, []);
  useEffect(() => {
    void loadSaved();
  }, [loadSaved]);

  type PlanMeta = { roomId: string; courseIds: string[]; topic: string; scope: "full" | "parts"; parts: string[]; planLang: "ar" | "fr"; duration: number; notes: string; level: string };
  const showPlan = async (j: AiJob<{ plan: LessonPlan }, PlanMeta>, restored: boolean) => {
    const r = j.results?.[0];
    if (!r?.ok || !r.data?.plan) { if (!restored) toast.error(aiErrorMessage(r?.error || j.error || "AI_ERROR", tr)); return; }
    const m = j.meta;
    if (restored && m) {
      // réglages de la fiche, pour la retrouver telle qu'elle a été demandée
      if (m.roomId) setRoomId(m.roomId);
      setCourseIds(m.courseIds || []); setTopic(m.topic || ""); setScope(m.scope || "full"); setManualParts(m.scope === "parts" ? m.parts || [] : []);
      setPlanLang(m.planLang || "fr"); setDuration(m.duration || 55); setNotes(m.notes || ""); if (m.level) setLevel(m.level);
    }
    setFinishing(true);
    const html = await planHtml(r.data.plan, false);
    setPlan(r.data.plan);
    setPreview(html || null);
    setPlanId(null);
    toast.success(tr("Fiche prête.", "الجذاذة جاهزة.", "Plan ready."));
  };
  const planJob = useAiJob<{ plan: LessonPlan }, PlanMeta>("lesson_plan", user?.id ? "plan" : "", { onFinish: (j, restored) => void showPlan(j, restored) });
  const busy = planJob.busy;
  const elapsed = useElapsed(planJob.startedAt);
  const waitNote = waitMessage(planJob.waitLeft ?? partsJob.waitLeft, tr);

  const generate = async () => {
    if (busy) return;
    if (!accessStore.guard("ai.lesson_plan")) return;
    if (!canGenerate) return;
    setFinishing(false);
    const parts = chosen.length && scope === "parts" ? partsText : [];
    try {
      await planJob.start([{
        language: planLang, topic, level, duration, notes,
        courses: coursePayload(), parts, material_ids: docIds,
      }], { meta: { roomId, courseIds, topic, scope, parts, planLang, duration, notes, level } });
    } catch (e: any) {
      toast.error(aiErrorMessage(String(e?.message || ""), tr));
    }
  };

  const save = async () => {
    if (!plan || saving) return;
    if (!accessStore.guard("ai.lesson_plan")) return;
    setSaving(true);
    const row = { title: plan.title || topic || "—", level: plan.level || level || null, language: planLang, content: plan, updated_at: new Date().toISOString() };
    const res = planId
      ? await (supabase as any).from("lesson_plans").update(row).eq("id", planId).select("id").single()
      : await (supabase as any).from("lesson_plans").insert(row).select("id").single();
    setSaving(false);
    if (res.error) {
      toast.error(tr("Enregistrement impossible.", "تعذر الحفظ.", "Unable to save."));
      return;
    }
    setPlanId(res.data.id);
    toast.success(tr("Fiche enregistrée.", "تم حفظ الجذاذة.", "Plan saved."));
    void loadSaved();
  };

  const remove = async (id: string) => {
    if (!accessStore.guard("ai.lesson_plan")) return;
    const { error } = await (supabase as any).from("lesson_plans").delete().eq("id", id);
    if (error) return;
    setSaved((l) => l.filter((x) => x.id !== id));
    if (planId === id) {
      setPlan(null);
      setPlanId(null);
    }
  };

  const L = LABELS[planLang];
  const set = <K extends keyof LessonPlan>(k: K, v: LessonPlan[K]) => setPlan((p) => (p ? { ...p, [k]: v } : p));
  const listField = (k: "competencies" | "objectives" | "prerequisites" | "materials") => (
    <div className="space-y-1">
      <Label className="text-xs font-semibold">{L[k]}</Label>
      <Textarea rows={Math.max(2, plan?.[k].length || 2)} value={(plan?.[k] || []).join("\n")} onChange={(e) => set(k, e.target.value.split("\n"))} className="text-sm" />
    </div>
  );

  const planHtml = async (p: LessonPlan | null, autoPrint: boolean) => {
    if (!p) return "";
    const katex = await loadKatex().catch(() => null);
    return buildLessonPlanHtml({ plan: p, lang: planLang, branding: getReportBranding(planLang), header: readPlanHeader(user?.name || ""), katex, autoPrint });
  };

  const print = async () => {
    const html = await planHtml(plan, true);
    if (html && !openPrintable(html)) toast.error(tr("Autorisez les fenêtres pop-up pour imprimer.", "اسمح بالنوافذ المنبثقة للطباعة.", "Allow pop-ups to print."));
  };

  const togglePreview = async () => {
    if (preview) return setPreview(null);
    setPreview(await planHtml(plan, false));
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">{tr("Fiches pédagogiques", "الجذاذات", "Lesson plans")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {tr("Le système rédige une première version de la fiche (compétences, objectifs, déroulement). Vous la corrigez, l'imprimez et l'enregistrez.",
            "يكتب النظام نسخة أولى من الجذاذة (الكفايات، الأهداف، سير الحصة). تصححها ثم تطبعها وتحفظها.",
            "The system drafts the plan (competencies, objectives, steps). You edit, print and save it.")}
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[22rem_1fr]">
        <aside className="space-y-4">
          <section className="space-y-4 rounded-lg border bg-card p-4">
            <div className="space-y-1.5">
              <Label>{tr("Classe", "القسم", "Class")}</Label>
              {myRooms.length ? (
                <Select value={roomId} onValueChange={pickRoom}>
                  <SelectTrigger><SelectValue placeholder={tr("Choisir une classe", "اختر قسماً", "Pick a class")} /></SelectTrigger>
                  <SelectContent>{myRooms.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent>
                </Select>
              ) : (
                <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">{tr("Aucune classe pour le moment.", "لا توجد أقسام بعد.", "No class yet.")}</p>
              )}
            </div>

            {room && (
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <Label>{tr("Cours de la séance", "دروس الحصة", "Courses")}</Label>
                  <span className="text-[11px] text-muted-foreground">{chosen.length ? tr(`${chosen.length} choisi(s)`, `${chosen.length} مختار`, `${chosen.length} selected`) : tr("un ou plusieurs", "درس أو أكثر", "one or more")}</span>
                </div>
                {roomCourses.length === 0 ? (
                  <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">{tr("Aucun cours dans cette classe. Vous pouvez quand même saisir un sujet plus bas.", "لا توجد دروس في هذا القسم. يمكنك كتابة موضوع أسفله.", "No course in this class. You can still type a topic below.")}</p>
                ) : (
                  <ul className="max-h-60 divide-y overflow-y-auto rounded-md border">
                    {roomCourses.map((c) => {
                      const on = courseIds.includes(c.id);
                      const n = materials.filter((m) => m.course_id === c.id).length;
                      return (
                        <li key={c.id}>
                          <label className={cn("flex cursor-pointer items-start gap-2.5 px-3 py-2 text-sm transition-colors hover:bg-muted/60", on && "bg-primary/5")}>
                            <input type="checkbox" checked={on} onChange={() => toggleCourse(c.id)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
                            <span className="min-w-0 flex-1">
                              <span className={cn("block truncate", on && "font-medium")} dir="auto">{c.title}</span>
                              <span className="block text-[11px] text-muted-foreground">{n ? tr(`${n} document(s)`, `${n} وثيقة`, `${n} document(s)`) : tr("sans document", "بدون وثيقة", "no document")}</span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {docs.length > 0 && (
                  <label className="flex cursor-pointer items-start gap-2 pt-1 text-xs text-muted-foreground">
                    <input type="checkbox" checked={useDocs} onChange={(e) => setUseDocs(e.target.checked)} className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-primary" />
                    <span className="min-w-0">{tr(`Lire les documents des cours (${docs.length})`, `قراءة وثائق الدروس (${docs.length})`, `Read the course documents (${docs.length})`)}
                      <span className="block truncate" title={docs.map((d) => d.file_name).join(" · ")}>{docs.map((d) => d.file_name).join(" · ")}</span>
                    </span>
                  </label>
                )}
              </div>
            )}

            {chosen.length > 0 && (
              <div className="space-y-2">
                <Label>{tr("Contenu de la fiche", "محتوى الجذاذة", "Plan content")}</Label>
                <Segmented<"full" | "parts"> size="sm" value={scope} onChange={setScope} ariaLabel={tr("Contenu de la fiche", "محتوى الجذاذة", "Plan content")} className="w-full [&>button]:flex-1"
                  options={[{ value: "full", label: chosen.length > 1 ? tr("Cours complets", "الدروس كاملة", "Whole courses") : tr("Cours complet", "الدرس كاملاً", "Whole course") }, { value: "parts", label: tr("Une partie", "جزء من الدرس", "Some parts") }]} />
                {scope === "parts" && (
                  <div className="space-y-3 rounded-md border bg-muted/30 p-3">
                    <div className="space-y-1.5">
                      <Button type="button" variant="outline" size="sm" className="w-full gap-1.5" onClick={() => void suggestParts()} disabled={partsBusy}>
                        {partsBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                        {aiParts ? tr("Analyser à nouveau", "تحليل من جديد", "Analyse again") : tr("Proposer les parties du cours", "اقتراح أجزاء الدرس", "Suggest the course parts")}
                      </Button>
                      <p className="text-[11px] text-muted-foreground" role="status">
                        {partsBusy
                          ? waitNote || (docIds.length ? tr("Le système lit les documents du cours…", "يقرأ النظام وثائق الدرس…", "Reading the course documents…") : tr("Le système analyse les cours…", "يحلل النظام الدروس…", "Analysing the courses…"))
                          : docIds.length ? tr("Les parties sont tirées des documents du cours.", "تستخرج الأجزاء من وثائق الدرس.", "Parts come from the course documents.") : tr("Sans document, le système propose les parties habituelles du programme.", "بدون وثيقة، يقترح النظام الأجزاء المعتادة في المنهاج.", "Without a document, the system suggests the usual curriculum parts.")}
                      </p>
                    </div>
                    {partGroups.length > 0 && (
                      <div className="max-h-72 space-y-2 overflow-y-auto">
                        {partGroups.map(([course, list]) => (
                          <div key={course}>
                            {partGroups.length > 1 && <p className="mb-0.5 truncate px-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground" dir="auto">{course}</p>}
                            <ul className="space-y-0.5">
                              {list.map((p) => {
                                const k = partKey(p);
                                const on = pickedParts.includes(k);
                                return (
                                  <li key={k}>
                                    <label className={cn("flex cursor-pointer items-start gap-2 rounded px-1.5 py-1 text-sm hover:bg-background", on && "bg-background")}>
                                      <input type="checkbox" checked={on} onChange={() => setPickedParts((l) => (on ? l.filter((x) => x !== k) : [...l, k]))} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
                                      <span className="min-w-0" dir="auto">
                                        <span className={cn("block", on && "font-medium")}>{p.title}</span>
                                        {p.details && <span className="block text-[11px] leading-snug text-muted-foreground">{p.details}</span>}
                                      </span>
                                    </label>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="space-y-1.5 border-t pt-3">
                      <span className="text-[11px] font-medium text-muted-foreground">{tr("Ou saisissez les parties vous-même", "أو أدخل الأجزاء بنفسك", "Or type the parts yourself")}</span>
                      <div className="flex gap-1.5">
                        <Input value={manualInput} onChange={(e) => setManualInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addManual(); } }}
                          dir="auto" className="h-8 text-sm" placeholder={tr("ex. II- Les intervalles de ℝ", "مثلاً: II- المجالات في ℝ", "e.g. II- Intervals")} />
                        <Button type="button" variant="outline" size="icon" className="h-8 w-8 shrink-0" onClick={addManual} disabled={!manualInput.trim()} aria-label={tr("Ajouter la partie", "إضافة الجزء", "Add part")}><Plus className="h-3.5 w-3.5" /></Button>
                      </div>
                      {manualParts.length > 0 && (
                        <ul className="flex flex-wrap gap-1.5">
                          {manualParts.map((m) => (
                            <li key={m} className="inline-flex max-w-full items-center gap-1 rounded border bg-background px-2 py-0.5 text-xs" dir="auto">
                              <span className="truncate">{m}</span>
                              <button type="button" onClick={() => setManualParts((l) => l.filter((x) => x !== m))} className="text-muted-foreground hover:text-destructive" aria-label={tr("Retirer", "حذف", "Remove")}><X className="h-3 w-3" /></button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <p className={cn("text-[11px]", partsText.length ? "text-muted-foreground" : "text-amber-700")}>
                      {partsText.length ? tr(`${partsText.length} partie(s) retenue(s)`, `${partsText.length} جزء مختار`, `${partsText.length} part(s) selected`) : tr("Cochez ou saisissez au moins une partie.", "اختر أو أدخل جزءاً واحداً على الأقل.", "Pick or type at least one part.")}
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5"><Label>{chosen.length ? tr("Titre de la séance (facultatif)", "عنوان الحصة (اختياري)", "Lesson title (optional)") : tr("Sujet de la leçon", "موضوع الدرس", "Lesson topic")}</Label><Input value={topic} onChange={(e) => setTopic(e.target.value)} dir="auto" placeholder={tr("ex. Théorème de Pythagore", "مثلاً: مبرهنة فيثاغورس", "e.g. Pythagorean theorem")} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5"><Label>{tr("Niveau", "المستوى", "Level")}</Label><Input value={level} onChange={(e) => setLevel(e.target.value)} dir="auto" /></div>
              <div className="space-y-1.5"><Label>{tr("Durée (min)", "المدة (د)", "Duration (min)")}</Label><DurationInput value={duration} onChange={setDuration} label={tr("Durée en minutes", "المدة بالدقائق", "Duration in minutes")} less={tr("Moins 5 minutes", "ناقص 5 دقائق", "5 minutes less")} more={tr("Plus 5 minutes", "زائد 5 دقائق", "5 minutes more")} /></div>
            </div>
            <div className="space-y-1.5">
              <Label>{tr("Langue de la fiche", "لغة الجذاذة", "Plan language")}</Label>
              <Select value={planLang} onValueChange={(v) => setPlanLang(v as "ar" | "fr")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="ar">العربية</SelectItem><SelectItem value="fr">Français</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label>{tr("Précisions (facultatif)", "توضيحات (اختياري)", "Notes (optional)")}</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} dir="auto" placeholder={tr("travail en groupes, classe de 40 élèves…", "عمل في مجموعات، قسم من 40 تلميذاً…", "group work, 40 students…")} /></div>
            <Button className="w-full gap-1.5" onClick={() => void generate()} disabled={busy || partsBusy || !canGenerate}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{tr("Rédiger la fiche", "كتابة الجذاذة", "Draft the plan")}
            </Button>
          </section>

          <section className="rounded-lg border bg-card p-3">
            <h2 className="mb-2 text-sm font-semibold">{tr("Fiches enregistrées", "الجذاذات المحفوظة", "Saved plans")}</h2>
            {missing ? (
              <p className="text-xs text-muted-foreground">{tr("Disponible après la mise à jour de la base de données (migration 20261031090000).", "متاح بعد تحديث قاعدة البيانات.", "Available after the database update.")}</p>
            ) : saved.length === 0 ? (
              <p className="text-xs text-muted-foreground">{tr("Aucune fiche.", "لا توجد جذاذات.", "No plans.")}</p>
            ) : (
              <ul className="space-y-1">
                {saved.map((s) => (
                  <li key={s.id} className={cn("flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm hover:bg-muted", planId === s.id && "bg-muted")}>
                    <button type="button" className="min-w-0 flex-1 truncate text-start" onClick={() => { setPlan(s.content); setPreview(null); setPlanId(s.id); setPlanLang(s.language === "ar" ? "ar" : "fr"); }}>
                      {s.title}{s.level ? <span className="text-xs text-muted-foreground"> · {s.level}</span> : null}
                    </button>
                    <PublishToLibraryButton kind="lesson_plan" sourceId={s.id} tr={tr} iconOnly />
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-rose-600" onClick={() => void remove(s.id)} aria-label={tr("Supprimer", "حذف", "Delete")}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>

        <section className="min-w-0 rounded-lg border bg-card p-4" dir={planLang === "ar" ? "rtl" : "ltr"}>
          {busy ? (
            <>
            {waitNote && <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status">{waitNote}</p>}
            <AiProgress
              elapsed={elapsed}
              finishing={finishing}
              expected={docIds.length > 0 ? 60 : 40}
              title={tr("Rédaction de la fiche", "كتابة الجذاذة", "Drafting the plan")}
              stages={[
                { at: 0, label: tr("Envoi de la demande", "إرسال الطلب", "Sending the request") },
                ...(docIds.length > 0 ? [{ at: 8, label: tr("Lecture du document du cours", "قراءة وثيقة الدرس", "Reading the course document") }] : []),
                { at: docIds.length > 0 ? 22 : 10, label: tr("Compétences, objectifs et prérequis", "الكفايات والأهداف والمكتسبات القبلية", "Competencies, objectives and prerequisites") },
                { at: 40, label: tr("Déroulement de la séance (étapes)", "سير الحصة (المراحل)", "Lesson steps") },
                { at: 72, label: tr("Évaluation, devoirs et remédiation", "التقويم والواجب والدعم", "Assessment, homework and remediation") },
                { at: 100, label: tr("Mise en page de la fiche", "إخراج الجذاذة", "Laying out the plan") },
              ]}
              note={tr("L'avancement est estimé : le système renvoie la fiche complète en une fois. La fiche mise en page s'affichera ici.", "التقدم تقديري: يرسل النظام الجذاذة كاملة دفعة واحدة. ستظهر الجذاذة هنا.", "Progress is estimated: the system returns the whole plan at once. The laid-out plan will appear here.")}
              lateLabel={tr("encore un instant…", "لحظة من فضلك…", "almost there…")}
            />
            </>
          ) : !plan ? (
            <div className="flex flex-col items-center gap-2 py-20 text-center text-sm text-muted-foreground"><Plus className="h-8 w-8" />{tr("Choisissez la classe et les cours, puis cliquez sur « Rédiger la fiche ».", "اختر القسم والدروس ثم اضغط « كتابة الجذاذة ».", "Pick the class and courses, then click “Draft the plan”.")}</div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Input value={plan.title} onChange={(e) => set("title", e.target.value)} className="min-w-[12rem] flex-1 text-lg font-semibold" />
                <Button variant="outline" className="gap-1.5" onClick={() => void togglePreview()}>{preview ? <Pencil className="h-4 w-4" /> : <Eye className="h-4 w-4" />}{preview ? tr("Modifier", "تعديل", "Edit") : tr("Aperçu", "معاينة", "Preview")}</Button>
                <Button variant="outline" className="gap-1.5" onClick={() => void print()}><Printer className="h-4 w-4" />{tr("Imprimer / PDF", "طباعة / PDF", "Print / PDF")}</Button>
                <Button className="gap-1.5" onClick={() => void save()} disabled={saving || missing}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{tr("Enregistrer", "حفظ", "Save")}</Button>
              </div>
              {preview ? (
                <iframe title={tr("Aperçu de la fiche", "معاينة الجذاذة", "Plan preview")} srcDoc={preview} className="h-[80vh] w-full rounded-lg border bg-muted" />
              ) : (
                <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label className="text-xs font-semibold">{L.level}</Label><Input value={plan.level} onChange={(e) => set("level", e.target.value)} /></div>
                <div className="space-y-1"><Label className="text-xs font-semibold">{L.duration}</Label><Input value={plan.duration} onChange={(e) => set("duration", e.target.value)} /></div>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {listField("competencies")}
                {listField("objectives")}
                {listField("prerequisites")}
                {listField("materials")}
              </div>
              <div>
                <Label className="text-xs font-semibold">{L.steps}</Label>
                <div className="mt-1 space-y-2">
                  {plan.steps.map((s, i) => (
                    <div key={i} className="rounded-lg border p-2">
                      <div className="mb-1.5 flex gap-2">
                        <Input value={s.phase} onChange={(e) => set("steps", plan.steps.map((x, k) => (k === i ? { ...x, phase: e.target.value } : x)))} className="h-8 flex-1 font-semibold" />
                        <Input value={s.duration} onChange={(e) => set("steps", plan.steps.map((x, k) => (k === i ? { ...x, duration: e.target.value } : x)))} className="h-8 w-24" />
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-rose-600" onClick={() => set("steps", plan.steps.filter((_, k) => k !== i))} aria-label={tr("Supprimer l'étape", "حذف المرحلة", "Delete step")}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </div>
                      <div className="grid gap-2 md:grid-cols-3">
                        {(["teacher", "students", "evaluation"] as const).map((f) => (
                          <div key={f} className="space-y-0.5">
                            <span className="text-[11px] text-muted-foreground">{L[f]}</span>
                            <Textarea rows={3} value={s[f]} onChange={(e) => set("steps", plan.steps.map((x, k) => (k === i ? { ...x, [f]: e.target.value } : x)))} className="text-sm" />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  <Button variant="outline" size="sm" className="gap-1" onClick={() => set("steps", [...plan.steps, { phase: "", duration: "", teacher: "", students: "", evaluation: "" }])}><Plus className="h-3.5 w-3.5" />{tr("Étape", "مرحلة", "Step")}</Button>
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                {(["assessment", "homework", "remediation"] as const).map((k) => (
                  <div key={k} className="space-y-1"><Label className="text-xs font-semibold">{L[k]}</Label><Textarea rows={3} value={plan[k]} onChange={(e) => set(k, e.target.value)} className="text-sm" /></div>
                ))}
              </div>
                </>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default LessonPlans;
