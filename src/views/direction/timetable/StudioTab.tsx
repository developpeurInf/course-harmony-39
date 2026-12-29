import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Download, FileSpreadsheet, Loader2, Lock, LockOpen, MoreVertical, Printer, Redo2, Save, Send, Square, Trash2, Undo2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { DAYS, subjectStyle, type Slot } from "@/components/establishment/Timetable";
import { db, useT } from "@/views/admin/adminShared";
import { useConfirm } from "@/views/admin/ConfirmDialog";
import { downloadBlob } from "@/lib/download";
import { Empty, FormDialog, Panel, selectCls } from "../dirShared";
import { buildModel, halfDays, type Config, type Placement } from "@/lib/timetable/model";
import { Solver, type Reason } from "@/lib/timetable/solver";
import { checkModel, type Step } from "@/lib/timetable/check";
import { runJob, type Job, type Progress } from "@/lib/timetable/job";
import { toFet, toLessons, type ViewKind } from "@/lib/timetable/output";
import { periodsOk } from "./SetupTab";
import { useOutput } from "./useOutput";
import type { TimetableData, Version } from "./useTimetable";

interface Draft { id: string | null; name: string; list: Placement[] }

/** Le calcul tourne à part pour que l'écran reste fluide ; sans Web Worker, il tourne dans la page */
function startJob(job: Job, onProgress: (p: Progress) => void): { stop: () => void; kill: () => void } {
  let over = false, stopLocal = () => {}, worker: Worker | null = null;
  const send = (p: Progress) => { if (over) return; if (p.phase === "done") { over = true; worker?.terminate(); } onProgress(p); };
  const local = () => { clearTimeout(timer); worker?.terminate(); worker = null; if (!over) stopLocal = runJob(job, send, 40); };
  // pas de réponse du Worker (navigateur ancien, fichier bloqué) : calcul dans la page
  const timer = setTimeout(local, 5000);
  let ready = false;
  try {
    worker = new Worker(new URL("../../../lib/timetable/worker.ts", import.meta.url));
    worker.onmessage = (e) => {
      if (e.data === "ready") { ready = true; clearTimeout(timer); worker?.postMessage(job); } else send(e.data);
    };
    worker.onerror = () => { if (!ready && worker) local(); };
  } catch {
    local();
  }
  return {
    stop: () => { if (worker) worker.postMessage("stop"); else stopLocal(); },
    kill: () => { over = true; clearTimeout(timer); worker?.terminate(); stopLocal(); },
  };
}

export function StudioTab({ data, cfg, published, goTo, onPublished }: { data: TimetableData; cfg: Config; published: Slot[]; goTo: (s: Step) => void; onPublished: () => void }) {
  const { L, lang } = useT();
  const { ask, dialog } = useConfirm();
  const out = useOutput();
  const classes = data.classes;
  const model = useMemo(() => buildModel(cfg, classes), [cfg, classes]);
  const issues = useMemo(() => checkModel(cfg, classes, model), [cfg, classes, model]);
  const errors = issues.filter((i) => i.level === "error"), hoursOk = periodsOk(cfg.grid.periods) && periodsOk(cfg.grid.alt);
  const [allIssues, setAllIssues] = useState(false);

  // --- brouillon, annuler / rétablir
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [past, setPast] = useState<Placement[][]>([]);
  const [future, setFuture] = useState<Placement[][]>([]);
  const [busy, setBusy] = useState(false);
  const open = useCallback((d: Draft | null, isDirty = false) => { setDraft(d); setDirty(isDirty); setPast([]); setFuture([]); setSel(null); }, []);
  const edit = (list: Placement[]) => { if (!draft) return; setPast((p) => [...p.slice(-49), draft.list]); setFuture([]); setDraft({ ...draft, list }); setDirty(true); };
  const undo = () => { if (!draft || !past.length) return; setFuture((f) => [draft.list, ...f]); setDraft({ ...draft, list: past[past.length - 1] }); setPast((p) => p.slice(0, -1)); setDirty(true); };
  const redo = () => { if (!draft || !future.length) return; setPast((p) => [...p, draft.list]); setDraft({ ...draft, list: future[0] }); setFuture((f) => f.slice(1)); setDirty(true); };
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // état calculé du brouillon : sert aux couleurs, aux explications et aux statistiques
  const { engine, lost } = useMemo(() => { const s = new Solver(model); return { engine: s, lost: draft ? s.load(draft.list) : 0 }; }, [model, draft]);
  const stats = useMemo(() => engine.stats(), [engine]);
  const placed = useMemo(() => engine.dump(), [engine]);
  const lessons = useMemo(() => toLessons(placed, cfg, classes), [placed, cfg, classes]);

  const openVersion = async (v: Version) => {
    setBusy(true);
    const { data: list, error } = await db.rpc("dir_tt_version", { p_id: v.id });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    open({ id: v.id, name: v.name, list });
  };
  const guard = (fn: () => void) => dirty ? ask({ title: L("Abandonner les modifications ?", "التخلي عن التعديلات؟", "Discard changes?"), description: L("Ce brouillon a des modifications non enregistrées.", "تحتوي هذه المسودة على تعديلات غير محفوظة.", "This draft has unsaved changes."), confirmLabel: L("Abandonner", "تخلٍّ", "Discard"), destructive: true, onConfirm: fn }) : fn();
  const save = async (d = draft, list = placed, st: object = stats) => {
    if (!d) return null;
    setBusy(true);
    const { data: id, error } = await db.rpc("dir_tt_save_version", { p_id: d.id, p_name: d.name, p_slots: list, p_stats: st });
    setBusy(false);
    if (error) { toast.error(error.message); return null; }
    setDraft((x) => (x ? { ...x, id } : x)); setDirty(false);
    void data.reload();
    return id as string;
  };

  // --- calcul
  const [seconds, setSeconds] = useState(20);
  const [run, setRun] = useState<Progress | null>(null);
  const job = useRef<{ stop: () => void; kill: () => void } | null>(null);
  useEffect(() => () => job.current?.kill(), []);
  const generate = (keepAll: boolean) => {
    if (run) return;
    setSel(null);
    const start = draft ? placed : [];
    setRun({ phase: "place", unplaced: model.acts.length, cost: 0, part: 0 });
    job.current = startJob({ cfg, classes, start, keepAll, seconds: keepAll ? 8 : seconds, seed: Math.floor(Math.random() * 1e9) + 1 }, (p) => {
      if (p.phase !== "done") { setRun(p); return; }
      setRun(null); job.current = null;
      if (keepAll) { edit(p.result!); }
      else {
        const used = data.versions.map((v) => v.name);
        let n = 1; const nm = () => L(`Proposition ${n}`, `اقتراح ${n}`, `Proposal ${n}`);
        while (used.includes(nm())) n++;
        const d = { id: null, name: nm(), list: p.result! };
        open(d, true);
        void save(d, p.result!, p.stats!);
      }
      if (p.unplaced) toast.warning(L(`${p.unplaced} séance(s) sans place : voyez la liste sous la grille.`, `${p.unplaced} حصة بدون مكان: انظر القائمة أسفل الجدول.`, `${p.unplaced} lesson(s) not placed: see the list below the grid.`));
      else toast.success(L("Toutes les séances sont placées, sans conflit.", "تم وضع جميع الحصص دون أي تعارض.", "Every lesson is placed, with no conflict."));
    });
  };

  // --- grille
  const [kind, setKind] = useState<ViewKind | "all">("class");
  const [item, setItem] = useState("");
  const options = useMemo(() => kind === "class" ? classes.map((c) => ({ id: c.id, name: c.name })) : kind === "teacher" ? model.teachers.map((t) => ({ id: t.id, name: t.name })).sort((a, b) => a.name.localeCompare(b.name)) : cfg.places.map((p) => ({ id: p.name, name: p.name })), [kind, classes, model, cfg.places]);
  const current = options.some((o) => o.id === item) ? item : options[0]?.id || "";
  const shown = lessons.filter((l) => (kind === "class" ? l.class_id : kind === "teacher" ? l.teacher_id : l.place) === current);
  const [sel, setSel] = useState<string | null>(null);
  const selIdx = sel ? model.byId.get(sel) ?? -1 : -1;
  const reasonText = useCallback((r: Reason) => {
    const a = r.act !== undefined && r.act >= 0 ? model.acts[r.act] : null, who = a ? `${a.subject}, ${model.classes[a.cls].name}` : "";
    switch (r.kind) {
      case "closed": return L("École fermée", "المؤسسة مغلقة", "School closed");
      case "teacherOff": return L("Professeur indisponible", "الأستاذ غير متاح", "Teacher unavailable");
      case "classOff": return L("Classe indisponible", "القسم غير متاح", "Class unavailable");
      case "class": return L(`La classe a déjà ${a?.subject || ""}`, `للقسم حصة ${a?.subject || ""}`, `Class already has ${a?.subject || ""}`);
      case "teacher": return L(`Le professeur a ${who}`, `للأستاذ حصة: ${who}`, `Teacher has ${who}`);
      case "place": return L(`Aucune salle libre (${who})`, `لا قاعة شاغرة (${who})`, `No free room (${who})`);
      case "teacherMax": return L("Maximum du jour atteint (professeur)", "بلغ الأستاذ الحد اليومي", "Daily maximum reached (teacher)");
      case "classMax": return L("Maximum du jour atteint (classe)", "بلغ القسم الحد اليومي", "Daily maximum reached (class)");
      case "long": return L("Pas assez d'heures à la suite", "لا ساعات متتالية كافية", "Not enough hours in a row");
    }
  }, [L, model]);
  /** Pour la séance choisie : chaque case est libre, échangeable ou impossible */
  const targets = useMemo(() => {
    if (selIdx < 0) return null;
    const m = new Map<string, { ok: boolean; hard: boolean; why: Reason[] }>();
    for (let d = 0; d < model.D; d++) for (let p = 0; p < model.P; p++) {
      const why = engine.why(selIdx, d * model.P + p);
      const hard = why.some((r) => ["closed", "teacherOff", "classOff", "long"].includes(r.kind) || (r.act !== undefined && r.act >= 0 && engine.lock[r.act]));
      m.set(`${model.days[d]}:${p}`, { ok: !why.length, hard, why });
    }
    return m;
  }, [selIdx, engine, model]);

  const moveTo = (key: string, d: number, p: number) => {
    const i = model.byId.get(key);
    if (i === undefined) return;
    if (engine.lock[i]) { toast.error(L("Séance verrouillée : déverrouillez-la d'abord.", "الحصة مقفلة: افتحها أولا.", "Locked lesson: unlock it first.")); return; }
    const s = new Solver(model); s.load(placed);
    const at = model.days.indexOf(d) * model.P + p;
    const r = s.move(i, at);
    if (!r.moved) { toast.error(engine.why(i, at).map(reasonText).join(" · ") || L("Déplacement impossible", "لا يمكن النقل", "Cannot move")); return; }
    edit(s.dump());
    const label = (x: number) => `${model.acts[x].subject} (${model.classes[model.acts[x].cls].name})`;
    if (r.swapped.length) toast.success(L(`Échangé avec ${r.swapped.map(label).join(", ")}`, `تم التبديل مع ${r.swapped.map(label).join("، ")}`, `Swapped with ${r.swapped.map(label).join(", ")}`));
    if (r.removed.length) toast.warning(L(`À replacer : ${r.removed.map(label).join(", ")}`, `حصص يجب إعادة وضعها: ${r.removed.map(label).join("، ")}`, `To place again: ${r.removed.map(label).join(", ")}`));
  };
  const withEngine = (fn: (s: Solver) => void) => { const s = new Solver(model); s.load(placed); fn(s); edit(s.dump()); };
  const waiting = model.acts.map((a, i) => ({ a, i })).filter(({ i }) => engine.pos[i] < 0);
  const locks = placed.filter((x) => x.lock).length;

  // --- publication
  const [pub, setPub] = useState<{ alt: boolean; notify: boolean } | null>(null);
  const [pubError, setPubError] = useState("");
  const publish = async () => {
    if (!pub || !draft) return;
    setPubError("");
    const id = dirty || !draft.id ? await save() : draft.id;
    if (!id) return;
    setBusy(true);
    const slots = toLessons(placed, cfg, classes, pub.alt ? cfg.grid.alt : cfg.grid.periods).map((l) => ({ room_id: l.room_id, weekday: l.day, start: l.start, end: l.end, place: l.place || null, grp: l.grp || null }));
    const { error } = await db.rpc("dir_tt_publish", { p_slots: slots, p_version: id, p_notify: pub.notify });
    setBusy(false);
    if (error) { setPubError(error.message); return; }
    setPub(null);
    toast.success(L("Emploi du temps publié", "تم نشر استعمال الزمن", "Timetable published"));
    void data.reload(); onPublished();
  };
  const fromPublished = () => {
    const p = cfg.grid.periods, alt = cfg.grid.alt;
    const list = published.flatMap((s): Placement[] => {
      const t = [p, alt].find((x) => x.some((q) => q.s === s.start) && x.some((q) => q.e === s.end));
      if (!t) return [];
      const a = t.findIndex((q) => q.s === s.start), b = t.findIndex((q) => q.e === s.end);
      return b < a ? [] : [{ a: "", room: s.room_id, grp: (s.grp || 0) as 0 | 1 | 2, len: b - a + 1, d: s.weekday, p: a, place: cfg.places.find((q) => q.name === s.place)?.id || "" }];
    });
    open({ id: null, name: L("Copie de l'emploi publié", "نسخة من المنشور", "Copy of the published timetable"), list }, true);
  };
  const outArgs = { lessons, cfg, periods: cfg.grid.periods };

  const when = (s: string) => new Date(s).toLocaleString(lang === "ar" ? "ar-MA" : lang === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="space-y-4">
      {/* 1. contrôle et lancement */}
      <Panel title={L("Génération automatique", "الإنشاء التلقائي", "Automatic generation")} hint={L(`${model.acts.length} séances, ${model.teachers.length} professeurs, ${model.classes.length} classes`, `${model.acts.length} حصة، ${model.teachers.length} أستاذا، ${model.classes.length} قسما`, `${model.acts.length} lessons, ${model.teachers.length} teachers, ${model.classes.length} classes`)}>
        {run ? (
          <div role="status" className="space-y-3">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2 font-medium"><Loader2 className="h-4 w-4 animate-spin" />{run.phase === "place" ? L("Placement des séances…", "وضع الحصص…", "Placing lessons…") : L("Amélioration du résultat…", "تحسين النتيجة…", "Improving the result…")}</span>
              <span className="tabular-nums text-muted-foreground">{L(`${model.acts.length - run.unplaced} sur ${model.acts.length} placées`, `${model.acts.length - run.unplaced} من ${model.acts.length}`, `${model.acts.length - run.unplaced} of ${model.acts.length} placed`)}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.max(3, run.part * 100)}%` }} /></div>
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => job.current?.stop()}><Square className="h-3.5 w-3.5" />{L("Arrêter et garder le meilleur", "إيقاف والاحتفاظ بالأفضل", "Stop and keep the best")}</Button>
          </div>
        ) : (
          <div className="space-y-3">
            {!hoursOk && <Problem level="error" text={L("Les horaires ne se suivent pas : corrigez-les.", "الساعات غير متتالية: صححها.", "The hours do not follow each other: fix them.")} onFix={() => goTo("hours")} />}
            {issues.length === 0 && hoursOk && <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="h-4 w-4" />{L("Tout est prêt, aucun problème trouvé.", "كل شيء جاهز، لا توجد مشاكل.", "Everything is ready, no problem found.")}</p>}
            <div className="space-y-1.5">{(allIssues ? issues : issues.slice(0, 5)).map((i, k) => <Problem key={k} level={i.level} text={L(...i.text)} onFix={() => goTo(i.step)} />)}</div>
            {issues.length > 5 && <button type="button" className="text-xs font-medium text-primary underline" onClick={() => setAllIssues(!allIssues)}>{allIssues ? L("Voir moins", "عرض أقل", "Show less") : L(`Voir les ${issues.length} remarques`, `عرض ${issues.length} ملاحظة`, `Show all ${issues.length} notes`)}</button>}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <select className={cn(selectCls, "w-auto")} aria-label={L("Durée du calcul", "مدة الحساب", "Calculation time")} value={seconds} onChange={(e) => setSeconds(Number(e.target.value))}>
                <option value={8}>{L("Rapide (8 s)", "سريع (8 ث)", "Quick (8 s)")}</option><option value={20}>{L("Normal (20 s)", "عادي (20 ث)", "Normal (20 s)")}</option><option value={90}>{L("Approfondi (1 min 30)", "معمق (دقيقة ونصف)", "Thorough (1 min 30)")}</option>
              </select>
              <Button className="gap-1.5" disabled={!model.acts.length || !hoursOk || busy} onClick={() => guard(() => generate(false))}><Wand2 className="h-4 w-4" />{locks ? L(`Régénérer autour des ${locks} verrouillées`, `إعادة الإنشاء مع ${locks} حصة مقفلة`, `Regenerate around ${locks} locked`) : L("Générer une proposition", "إنشاء اقتراح", "Generate a proposal")}</Button>
              {published.length > 0 && <Button variant="outline" disabled={busy} onClick={() => guard(fromPublished)}>{L("Partir de l'emploi publié", "الانطلاق من المنشور", "Start from the published one")}</Button>}
            </div>
            {errors.length > 0 && <p className="text-xs text-muted-foreground">{L("Vous pouvez lancer quand même : les séances impossibles resteront à placer.", "يمكنك المتابعة: ستبقى الحصص غير الممكنة في انتظار الوضع.", "You can still run it: impossible lessons will stay unplaced.")}</p>}
          </div>
        )}
      </Panel>

      {/* 2. brouillons */}
      {data.versions.length > 0 && (
        <Panel title={L("Brouillons", "المسودات", "Drafts")} hint={L("Invisibles des professeurs et des élèves tant qu'ils ne sont pas publiés.", "لا يراها الأساتذة والتلاميذ قبل نشرها.", "Hidden from teachers and students until published.")}>
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead><tr className="border-b text-xs text-muted-foreground"><th className="pb-2 text-start font-medium">{L("Nom", "الاسم", "Name")}</th><th className="pb-2 font-medium">{L("À placer", "بدون مكان", "Unplaced")}</th><th className="pb-2 font-medium">{L("Trous élèves", "فراغات التلاميذ", "Student gaps")}</th><th className="pb-2 font-medium">{L("Trous profs", "فراغات الأساتذة", "Teacher gaps")}</th><th /></tr></thead>
            <tbody>{data.versions.map((v) => (
              <tr key={v.id} className={cn("border-b last:border-0", draft?.id === v.id && "bg-primary/5")}>
                <td className="py-1.5"><button type="button" disabled={busy || !!run} className="text-start font-medium hover:text-primary hover:underline" onClick={() => guard(() => void openVersion(v))}>{v.name}</button>
                  <span className="block text-xs text-muted-foreground">{when(v.updated_at)}{v.published_at && <b className="ms-1.5 text-emerald-700 dark:text-emerald-400">{L("publié", "منشور", "published")}</b>}</span></td>
                {([v.stats.unplaced, v.stats.classGaps, v.stats.teacherGaps]).map((n, k) => <td key={k} className={cn("text-center tabular-nums", k === 0 && !!n && "font-semibold text-destructive")}>{n ?? "–"}{k > 0 && n !== undefined ? ` ${L("h", "س", "h")}` : ""}</td>)}
                <td className="text-end"><Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground" aria-label={L(`Supprimer ${v.name}`, `حذف ${v.name}`, `Delete ${v.name}`)} onClick={() => ask({ title: L(`Supprimer « ${v.name} » ?`, `حذف «${v.name}»؟`, `Delete “${v.name}”?`), description: L("L'emploi du temps publié ne change pas.", "لن يتغير استعمال الزمن المنشور.", "The published timetable does not change."), confirmLabel: L("Supprimer", "حذف", "Delete"), destructive: true, onConfirm: async () => { const { error } = await db.rpc("dir_tt_delete_version", { p_id: v.id }); if (error) { toast.error(error.message); return false; } if (draft?.id === v.id) open(null); void data.reload(); } })}><Trash2 className="h-4 w-4" /></Button></td>
              </tr>))}</tbody></table></div>
        </Panel>
      )}

      {/* 3. atelier */}
      {!draft ? data.versions.length === 0 && !run && <Empty icon={Wand2}>{L("Votre première proposition s'affichera ici. Vous pourrez ensuite déplacer chaque séance.", "سيظهر اقتراحك الأول هنا، ثم يمكنك نقل كل حصة.", "Your first proposal will show here. You can then move each lesson.")}</Empty> : (
        <section className="rounded-lg border bg-card">
          <div className="flex flex-wrap items-center gap-2 border-b p-3">
            <input value={draft.name} maxLength={80} aria-label={L("Nom du brouillon", "اسم المسودة", "Draft name")} onChange={(e) => { setDraft({ ...draft, name: e.target.value }); setDirty(true); }} className="h-9 min-w-40 flex-1 rounded-md bg-transparent px-2 font-semibold hover:bg-muted focus:bg-background" />
            <Button size="icon" variant="ghost" className="h-9 w-9" disabled={!past.length || !!run} onClick={undo} aria-label={L("Annuler", "تراجع", "Undo")}><Undo2 className="h-4 w-4 rtl:-scale-x-100" /></Button>
            <Button size="icon" variant="ghost" className="h-9 w-9" disabled={!future.length || !!run} onClick={redo} aria-label={L("Rétablir", "إعادة", "Redo")}><Redo2 className="h-4 w-4 rtl:-scale-x-100" /></Button>
            <Button size="sm" variant="outline" className="h-9 gap-1.5" disabled={!dirty || busy || !draft.name.trim() || !!run} onClick={() => void save()}>{dirty ? <Save className="h-4 w-4" /> : <Check className="h-4 w-4" />}{dirty ? L("Enregistrer", "حفظ", "Save") : L("Enregistré", "محفوظ", "Saved")}</Button>
            <Button size="sm" className="h-9 gap-1.5" disabled={busy || !!run || !placed.length} onClick={() => { setPubError(""); setPub({ alt: false, notify: true }); }}><Send className="h-4 w-4 rtl:-scale-x-100" />{L("Publier", "نشر", "Publish")}</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="h-9 w-9" aria-label={L("Imprimer et exporter", "طباعة وتصدير", "Print and export")}><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => out.print({ ...outArgs, kind: "class" })}><Printer className="me-2 h-4 w-4" />{L("Imprimer toutes les classes", "طباعة كل الأقسام", "Print all classes")}</DropdownMenuItem>
                <DropdownMenuItem onClick={() => out.print({ ...outArgs, kind: "teacher" })}><Printer className="me-2 h-4 w-4" />{L("Imprimer tous les professeurs", "طباعة كل الأساتذة", "Print all teachers")}</DropdownMenuItem>
                {cfg.places.length > 0 && <DropdownMenuItem onClick={() => out.print({ ...outArgs, kind: "place" })}><Printer className="me-2 h-4 w-4" />{L("Imprimer toutes les salles", "طباعة كل القاعات", "Print all rooms")}</DropdownMenuItem>}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => void out.excel(outArgs)}><FileSpreadsheet className="me-2 h-4 w-4" />Excel</DropdownMenuItem>
                <DropdownMenuItem onClick={() => void downloadBlob(new Blob([toFet(cfg, classes, placed, out.school, DAYS.map((d) => L(...d)))], { type: "application/octet-stream" }), `${draft.name || "emploi"}.fet`)}><Download className="me-2 h-4 w-4" />{L("Fichier pour FET", "ملف لبرنامج FET", "File for FET")}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-1 border-b px-4 py-2 text-xs text-muted-foreground">
            <span className={cn(stats.unplaced > 0 && "font-semibold text-destructive")}>{L("À placer", "بدون مكان", "Unplaced")} : <b>{stats.unplaced}</b></span>
            <span>{L("Heures vides élèves", "ساعات فارغة للتلاميذ", "Student gaps")} : <b>{stats.classGaps}</b></span>
            <span>{L("Heures vides professeurs", "ساعات فارغة للأساتذة", "Teacher gaps")} : <b>{stats.teacherGaps}</b></span>
            <span>{L("Matière 2 fois le même jour", "مادة مرتين في اليوم", "Subject twice a day")} : <b>{stats.sameDay}</b></span>
            <span>{L("Verrouillées", "مقفلة", "Locked")} : <b>{locks}</b></span>
          </div>
          {lost > 0 && <p className="border-b bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{L(`Les réglages ont changé : ${lost} séance(s) ne peuvent plus rester à leur place.`, `تغيرت الإعدادات: ${lost} حصة لا يمكن أن تبقى في مكانها.`, `Settings changed: ${lost} lesson(s) can no longer stay in place.`)}</p>}

          <div className="space-y-3 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-md border p-0.5" role="group" aria-label={L("Afficher", "عرض", "Show")}>{([["class", L("Classes", "الأقسام", "Classes")], ["teacher", L("Professeurs", "الأساتذة", "Teachers")], ...(cfg.places.length ? [["place", L("Salles", "القاعات", "Rooms")]] : []), ["all", L("Tout", "الكل", "All")]] as [ViewKind | "all", string][]).map(([k, label]) => (
                <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={cn("h-8 rounded px-3 text-xs font-medium", kind === k ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{label}</button>))}</div>
              {kind !== "all" && <select className={cn(selectCls, "h-9 w-auto min-w-44")} aria-label={L("Emploi du temps affiché", "الجدول المعروض", "Timetable shown")} value={current} onChange={(e) => setItem(e.target.value)}>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>}
              {waiting.length > 0 && placed.length > 0 && <Button size="sm" variant="outline" className="h-9 gap-1.5" disabled={!!run} onClick={() => generate(true)}><Wand2 className="h-4 w-4" />{L("Placer le reste", "وضع الباقي", "Place the rest")}</Button>}
            </div>

            {/* place réservée : la grille ne bouge pas pendant un glisser-déposer */}
            <div className="min-h-[4.5rem] sm:min-h-14">{selIdx >= 0 ? selectionBar() : kind !== "all" && <p className="rounded-md border border-dashed p-2.5 text-xs text-muted-foreground">{L("Cliquez une séance pour voir où elle peut aller, ou faites-la glisser vers une autre case.", "انقر على حصة لمعرفة أين يمكن وضعها، أو اسحبها إلى خانة أخرى.", "Click a lesson to see where it can go, or drag it to another cell.")}</p>}</div>

            {kind === "all" ? <Overview lessons={lessons} cfg={cfg} classes={classes} onPick={(l) => { setKind("class"); setItem(l.class_id); setSel(l.key); }} /> : grid()}

            {waiting.length > 0 && (
              <div className="rounded-md border border-dashed border-destructive/50 p-3">
                <p className="mb-2 text-sm font-semibold">{L("Séances à placer", "حصص في انتظار الوضع", "Lessons to place")} ({waiting.length})</p>
                <div className="flex flex-wrap gap-1.5">{waiting.slice(0, 80).map(({ a }) => (
                  <button key={a.id} type="button" draggable aria-pressed={sel === a.id} onDragStart={(e) => { e.dataTransfer.setData("text/plain", a.id); setSel(a.id); setKind("class"); setItem(model.classes[a.cls].id); }}
                    onClick={() => { setSel(sel === a.id ? null : a.id); setKind("class"); setItem(model.classes[a.cls].id); }}
                    className={cn("rounded-md px-2 py-1 text-start text-xs", sel === a.id && "ring-2 ring-primary")} style={subjectStyle(a.subject)}>
                    <b>{a.subject}</b> {a.len} {L("h", "س", "h")}{a.grp ? ` · ${out.group(a.grp)}` : ""}<span className="block text-2xs text-muted-foreground">{model.classes[a.cls].name} · {model.teachers[a.tch].name}</span>
                  </button>))}</div>
                {waiting.length > 80 && <p className="mt-1 text-xs text-muted-foreground">+ {waiting.length - 80}</p>}
              </div>
            )}
          </div>
        </section>
      )}

      {pub && draft && (
        <FormDialog open onClose={() => setPub(null)} busy={busy} onSubmit={() => void publish()} submitLabel={L("Publier", "نشر", "Publish")} title={L("Publier cet emploi du temps", "نشر استعمال الزمن هذا", "Publish this timetable")}
          description={published.length ? L("Il remplace celui que voient les professeurs et les élèves. Enregistrez d'abord l'ancien avec « Partir de l'emploi publié » si vous voulez le garder.", "سيعوض ما يراه الأساتذة والتلاميذ. احفظ القديم أولا عبر «الانطلاق من المنشور» إن أردت الاحتفاظ به.", "It replaces the one teachers and students see. Save the old one first with “Start from the published one” if you want to keep it.") : L("Les professeurs et les élèves le verront aussitôt.", "سيراه الأساتذة والتلاميذ فورا.", "Teachers and students will see it at once.")}>
          {stats.unplaced > 0 && <p className="flex items-start gap-2 rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{L(`${stats.unplaced} séance(s) ne sont pas placées et n'apparaîtront pas.`, `${stats.unplaced} حصة بدون مكان ولن تظهر.`, `${stats.unplaced} lesson(s) are not placed and will not appear.`)}</p>}
          {cfg.grid.alt.length === cfg.grid.periods.length && <label className="flex items-center gap-2 text-sm"><Checkbox checked={pub.alt} onCheckedChange={(v) => setPub({ ...pub, alt: !!v })} />{L("Utiliser les horaires du Ramadan", "استعمال توقيت رمضان", "Use the Ramadan times")}</label>}
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={pub.notify} onCheckedChange={(v) => setPub({ ...pub, notify: !!v })} />{L("Prévenir les professeurs et les élèves par une notification", "إشعار الأساتذة والتلاميذ", "Notify teachers and students")}</label>
          {pubError && <p role="alert" className="text-sm font-medium text-destructive">{pubError}</p>}
        </FormDialog>
      )}
      {dialog}
    </div>
  );

  // --- morceaux de l'atelier (simples fonctions, pas des composants : un glisser-déposer ne doit pas être interrompu) --------------------

  function selectionBar() {
    const a = model.acts[selIdx], s = engine.pos[selIdx], locked = !!engine.lock[selIdx], free = engine.freePlaces(selIdx);
    const okCount = targets ? [...targets.values()].filter((t) => t.ok).length : 0;
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-primary/40 bg-primary/5 p-2 text-sm">
        <span className="min-w-0 flex-1"><b>{a.subject}</b>{a.grp ? ` (${out.group(a.grp)})` : ""} · {model.classes[a.cls].name} · {model.teachers[a.tch].name}
          <span className="block text-xs text-muted-foreground">{locked ? L("Verrouillée : elle ne bougera pas à la prochaine génération.", "مقفلة: لن تتحرك في الإنشاء القادم.", "Locked: it will not move in the next generation.") : L(`Cliquez une case. Vert : libre (${okCount}). Orange : échange ou séance à replacer.`, `انقر على خانة. أخضر: شاغرة (${okCount}). برتقالي: تبديل أو حصة تعاد.`, `Click a cell. Green: free (${okCount}). Orange: swap, or a lesson to place again.`)}</span></span>
        {s >= 0 && free.length > 0 && <select className="h-8 rounded-md border bg-background px-2 text-xs" aria-label={L("Salle", "القاعة", "Room")} value={engine.plc[selIdx]} onChange={(e) => { const pl = Number(e.target.value); withEngine((x) => x.setPlace(selIdx, pl)); }}>{engine.plc[selIdx] < 0 && <option value={-1}>–</option>}{free.map((p) => <option key={p} value={p}>{cfg.places[p].name}</option>)}</select>}
        {s >= 0 && <Button size="sm" variant="outline" className="h-8 gap-1" onClick={() => withEngine((x) => { x.lock[selIdx] = locked ? 0 : 1; })}>{locked ? <LockOpen className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}{locked ? L("Déverrouiller", "فتح", "Unlock") : L("Verrouiller", "قفل", "Lock")}</Button>}
        {s >= 0 && !locked && <Button size="sm" variant="ghost" className="h-8" onClick={() => withEngine((x) => x.remove(selIdx))}>{L("Retirer", "إزالة", "Remove")}</Button>}
        <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={L("Fermer", "إغلاق", "Close")} onClick={() => setSel(null)}><X className="h-4 w-4" /></Button>
      </div>
    );
  }

  function grid() {
    const half = halfDays(cfg.grid.periods);
    return (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] table-fixed border-separate border-spacing-1">
          <thead><tr><th className="w-16" />{cfg.grid.periods.map((p, i) => <th key={i} dir="ltr" className={cn("text-2xs font-medium tabular-nums text-muted-foreground", i > 0 && half[i] !== half[i - 1] && "border-s-4 border-transparent")}>{p.s} – {p.e}</th>)}</tr></thead>
          <tbody>{cfg.grid.days.map((d) => (
            <tr key={d}>
              <th className="text-start text-xs font-semibold">{L(...DAYS[d - 1])}</th>
              {cfg.grid.periods.map((_, p) => {
                const here = shown.filter((l) => l.day === d && l.p <= p && l.p + l.len > p);
                const t = targets?.get(`${d}:${p}`), closed = cfg.grid.closed.includes(`${d}:${p}`);
                const tip = t?.why.map(reasonText).join(" · ");
                return (
                  <td key={p} className={cn("h-16 rounded-md p-0 align-top", p > 0 && half[p] !== half[p - 1] && "border-s-4 border-transparent", closed ? "bg-muted" : "bg-muted/30", t && (t.ok ? "bg-emerald-200 dark:bg-emerald-900/60" : t.hard ? "opacity-60" : "bg-amber-100 dark:bg-amber-900/40"))}
                    title={tip} onDragOver={(e) => { if (!t?.hard) e.preventDefault(); }}
                    onDrop={(e) => { e.preventDefault(); const k = e.dataTransfer.getData("text/plain"); if (k) moveTo(k, d, p); }}
                    onClick={() => { if (sel && !here.some((l) => l.key === sel)) moveTo(sel, d, p); }}>
                    <div className="flex h-16 gap-0.5">
                      {here.map((l) => (
                        <button key={l.key} type="button" draggable={!l.lock} onDragStart={(e) => { e.dataTransfer.setData("text/plain", l.key); setSel(l.key); }}
                          onClick={(e) => { if (sel && sel !== l.key && !t?.hard) return; e.stopPropagation(); setSel(sel === l.key ? null : l.key); }}
                          aria-pressed={sel === l.key} style={subjectStyle(l.subject || l.class)}
                          aria-label={`${l.subject}, ${l.class}, ${l.teacher}, ${L(...DAYS[d - 1])} ${l.start}`}
                          className={cn("relative min-w-0 flex-1 overflow-hidden rounded-md px-1.5 py-1 text-start leading-tight", sel === l.key && "ring-2 ring-primary", l.p !== p && "opacity-70")}>
                          <span className="block truncate text-xs font-semibold">{kind === "class" ? l.subject : l.class}</span>
                          <span className="block truncate text-2xs text-muted-foreground">{kind === "class" ? l.teacher : l.subject}</span>
                          <span className="block truncate text-2xs text-muted-foreground">{[l.grp ? L(`G${l.grp}`, `ف${l.grp}`, `G${l.grp}`) : "", kind === "place" ? l.teacher : l.place].filter(Boolean).join(" · ")}</span>
                          {l.lock && <Lock className="absolute end-1 top-1 h-3 w-3" />}
                        </button>))}
                      {!here.length && t && !closed && (
                        <button type="button" className="h-full w-full rounded-md text-2xs font-semibold text-emerald-900 dark:text-emerald-200" aria-label={`${L(...DAYS[d - 1])} ${cfg.grid.periods[p].s} : ${t.ok ? L("libre", "شاغر", "free") : tip}`}>{t.ok ? L("Ici", "هنا", "Here") : ""}</button>)}
                    </div>
                  </td>);
              })}
            </tr>))}</tbody>
        </table>
      </div>
    );
  }
}

function Problem({ level, text, onFix }: { level: "error" | "warning"; text: string; onFix: () => void }) {
  const { L } = useT();
  return (
    <div className={cn("flex items-center gap-2 rounded-md px-3 py-1.5 text-sm", level === "error" ? "bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200" : "bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200")}>
      <AlertTriangle className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1">{text}</span>
      <button type="button" className="shrink-0 text-xs font-semibold underline" onClick={onFix}>{L("Corriger", "تصحيح", "Fix")}</button>
    </div>
  );
}

/** Toute l'école sur un seul tableau : une ligne par classe */
function Overview({ lessons, cfg, classes, onPick }: { lessons: ReturnType<typeof toLessons>; cfg: Config; classes: TimetableData["classes"]; onPick: (l: ReturnType<typeof toLessons>[number]) => void }) {
  const { L } = useT();
  const { days, periods } = cfg.grid;
  const by = useMemo(() => { const m = new Map<string, typeof lessons>(); for (const l of lessons) for (let k = 0; k < l.len; k++) { const key = `${l.class_id}:${l.day}:${l.p + k}`; m.set(key, [...(m.get(key) || []), l]); } return m; }, [lessons]);
  return (
    <div className="max-h-[70vh] overflow-auto rounded-md border">
      <table className="border-collapse text-2xs">
        <thead className="sticky top-0 z-20 bg-card"><tr><th className="sticky start-0 z-10 bg-card" />{days.map((d) => <th key={d} colSpan={periods.length} className="border-s-2 px-1 py-1 text-xs">{L(...DAYS[d - 1])}</th>)}</tr>
          <tr><th className="sticky start-0 z-10 bg-card" />{days.map((d) => periods.map((p, i) => <th key={`${d}:${i}`} dir="ltr" className={cn("px-0.5 pb-1 font-normal tabular-nums text-muted-foreground", i === 0 && "border-s-2")}>{p.s}</th>))}</tr></thead>
        <tbody>{classes.map((c) => (
          <tr key={c.id} className="border-t"><th className="sticky start-0 z-10 whitespace-nowrap bg-card px-2 py-1 text-start text-xs">{c.name}</th>
            {days.map((d) => periods.map((_, i) => {
              const here = by.get(`${c.id}:${d}:${i}`) || [];
              return <td key={`${d}:${i}`} className={cn("h-8 w-11 min-w-11 p-px", i === 0 && "border-s-2", cfg.grid.closed.includes(`${d}:${i}`) && "bg-muted")}>
                <div className="flex h-7 gap-px">{here.map((l) => <button key={l.key} type="button" title={`${l.subject} · ${l.teacher}${l.place ? ` · ${l.place}` : ""}`} onClick={() => onPick(l)} style={subjectStyle(l.subject)} className="min-w-0 flex-1 overflow-hidden rounded-sm px-0.5 font-medium">{l.subject.slice(0, here.length > 1 ? 2 : 4)}</button>)}</div></td>;
            }))}</tr>))}</tbody>
      </table>
    </div>
  );
}
