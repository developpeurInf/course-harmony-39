"use client";
/**
 * « Créer un exam avec l'IA » (Exams proposés) : le professeur choisit un ou plusieurs cours,
 * le nombre d'exercices, puis pour chaque exercice le type (QCM, vrai ou faux, à rédiger) et le
 * nombre de questions faciles, moyennes et difficiles. L'IA rédige les exercices et leurs corrigés ;
 * l'en-tête (établissement, professeur, classe, durée…) et le barème sont réglés ici.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronDown, FileText, Loader2, Minus, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Field, Section, Segmented, Tag, btn, inputCls, textareaCls } from "@/components/page/PageKit";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";
import { accessStore } from "@/contexts/AccessContext";
import { MathText } from "@/components/math/MathContent";
import { AiProgress, useElapsed } from "@/components/ai/AiProgress";
import { aiErrorMessage } from "@/lib/teacherAi";
import { currentSchoolYear } from "@/lib/proposed/examGen";
import { LEVELS, SUBJECTS, type LevelKey, type SubjectKey } from "@/lib/proposed/catalog";
import type { NumberedChapter } from "@/lib/proposed/order";
import {
  defaultLines, fetchPdfBase64, finalScore, fitToSpec, generateAiExam, minTotal, openAiExam, rescalePoints,
  type AiExSpec, type AiExType, type AiExercise, type ExamHeader, type ExamLang,
} from "@/lib/proposed/aiExam";

interface Props {
  level: LevelKey | "";
  subject: SubjectKey | "";
  chapters: NumberedChapter[];
  teacher?: string | null;
  school?: string | null;
  roomName?: string;
}

const HEADER_KEY = "aiExam:header";
const LAST_KEY = (l: string, s: string) => `aiExam:last:${l}:${s}`;
const MAX_EX = 8;
const MAX_Q = 15;

const DEFAULT_SPECS: AiExSpec[] = [
  { type: "qcm", easy: 2, medium: 2, hard: 0, chapters: [] },
  { type: "tf", easy: 2, medium: 1, hard: 1, chapters: [] },
  { type: "open", easy: 1, medium: 2, hard: 1, chapters: [] },
];

interface Saved { chapters: string[]; specs: AiExSpec[]; lang: ExamLang; exercises: AiExercise[]; custom?: (number[] | null)[]; lines?: (number[] | null)[] }
type Layout = { pages: number; answerLines: boolean };

function load<T>(k: string): T | null { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } }
function save(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage plein */ } }

export function AiExamBuilder({ level, subject, chapters, teacher, school, roomName }: Props) {
  const { language } = useLanguage();
  const L = (v: [string, string, string]) => (language === "ar" ? v[1] : language === "en" ? v[2] : v[0]);
  const tr = (fr: string, ar: string, en: string) => L([fr, ar, en]);

  const [lang, setLang] = useState<ExamLang>(language === "ar" && subject !== "math" ? "ar" : "fr");
  const levelOf = (lg: ExamLang) => { const l = LEVELS.find((x) => x.key === level)?.label; return l ? (lg === "ar" ? l[1] : l[0]) : ""; };
  const subjectOf = (lg: ExamLang) => { const s = SUBJECTS.find((x) => x.key === subject)?.label; return s ? (lg === "ar" ? s[1] : s[0]) : ""; };

  const [picked, setPicked] = useState<string[]>([]);
  const [specs, setSpecs] = useState<AiExSpec[]>(DEFAULT_SPECS);
  const [notes, setNotes] = useState("");
  const [header, setHeader] = useState<ExamHeader>(() => {
    const saved = load<Partial<ExamHeader>>(HEADER_KEY) || {};
    return {
      academy: "", direction: "", instructions: "", semester: "1", kind: "ds", number: 1, durationMin: 120, date: "", total: 20,
      showOfficial: true, studentBox: true, ...saved,
      school: school || saved.school || "", teacher: teacher || saved.teacher || "",
      subject: subjectOf("fr"), level: levelOf("fr"), className: roomName || "", schoolYear: currentSchoolYear(),
    };
  });
  const [exercises, setExercises] = useState<AiExercise[] | null>(null);
  /** barème saisi question par question (null = automatique) et lignes de réponse par question */
  const [custom, setCustom] = useState<(number[] | null)[]>([]);
  const [lines, setLines] = useState<(number[] | null)[]>([]);
  const [layout, setLayout] = useState<Layout>(() => ({ pages: 0, answerLines: true, ...(load<Partial<Layout>>("aiExam:layout") || {}) }));
  const [editScale, setEditScale] = useState(true);
  useEffect(() => { save("aiExam:layout", layout); }, [layout]);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [waitNote, setWaitNote] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [redoing, setRedoing] = useState<number | null>(null);
  const elapsed = useElapsed(startedAt);

  // établissement et professeur arrivent après le premier rendu
  useEffect(() => { if (school) setHeader((h) => ({ ...h, school: h.school || school })); }, [school]);
  useEffect(() => { if (teacher) setHeader((h) => ({ ...h, teacher: h.teacher || teacher })); }, [teacher]);
  useEffect(() => { setHeader((h) => ({ ...h, className: roomName || h.className })); }, [roomName]);
  useEffect(() => { setHeader((h) => ({ ...h, subject: subjectOf(lang), level: levelOf(lang) })); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [lang, level, subject]);
  useEffect(() => {
    const { academy, direction, school: sc, teacher: te, instructions, showOfficial, studentBox, total, durationMin, semester } = header;
    save(HEADER_KEY, { academy, direction, school: sc, teacher: te, instructions, showOfficial, studentBox, total, durationMin, semester });
  }, [header]);

  // dernier exam généré pour ce niveau / cette matière
  useEffect(() => {
    const s = load<Saved>(LAST_KEY(level, subject));
    if (s?.exercises?.length) { setPicked(s.chapters); setSpecs(s.specs); setLang(s.lang); setExercises(s.exercises); setCustom(s.custom || []); setLines(s.lines || []); }
    else { setPicked([]); setSpecs(DEFAULT_SPECS); setExercises(null); setCustom([]); setLines([]); }
  }, [level, subject]);

  const pickedChapters = useMemo(() => chapters.filter((c) => picked.includes(c.id)), [chapters, picked]);
  const chapterTitles = pickedChapters.map((c) => c.title);
  const examChapters = pickedChapters.map((c) => (lang === "ar" ? `الدرس ${c.num} : ${c.title}` : `Ch. ${c.num} · ${c.title}`));
  const totalQuestions = specs.reduce((a, s) => a + s.easy + s.medium + s.hard, 0);
  const score = useMemo(() => (exercises ? finalScore(exercises, specs, header.total, custom) : null), [exercises, specs, header.total, custom]);
  const linesFor = (i: number) => (exercises && exercises[i]?.type === "open" ? (lines[i] && lines[i]!.length === exercises[i].questions.length ? lines[i]! : exercises[i].questions.map(defaultLines)) : []);
  const persist = (next: Partial<Saved>) => save(LAST_KEY(level, subject), { chapters: picked, specs, lang, exercises: exercises || [], custom, lines, ...next } satisfies Saved);
  const setQPoints = (i: number, j: number, v: number) => {
    if (!score) return;
    const next = score.qPts.map((q, k) => (k === i ? q.map((x, m) => (m === j ? v : x)) : custom[k] || null));
    setCustom(next); persist({ custom: next });
  };
  const setQLines = (i: number, j: number, v: number) => {
    const next = (exercises || []).map((_, k) => (k === i ? linesFor(i).map((x, m) => (m === j ? v : x)) : lines[k] || null));
    setLines(next); persist({ lines: next });
  };
  const resetScale = () => { setCustom([]); persist({ custom: [] }); };
  /** remet le barème saisi à la main sur la note maximale, en gardant les proportions */
  const fitScale = () => {
    if (!score) return;
    const next = rescalePoints(score.qPts, header.total);
    setCustom(next); persist({ custom: next });
  };
  const busy = startedAt !== null;

  const setH = <K extends keyof ExamHeader>(k: K, v: ExamHeader[K]) => setHeader((h) => ({ ...h, [k]: v }));
  const setSpec = (i: number, patch: Partial<AiExSpec>) => setSpecs((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setCount = (n: number) => setSpecs((s) => {
    const k = Math.min(MAX_EX, Math.max(1, n));
    if (k <= s.length) return s.slice(0, k);
    return [...s, ...Array.from({ length: k - s.length }, () => ({ type: "open" as AiExType, easy: 1, medium: 2, hard: 1, chapters: [] }))];
  });
  const toggleChapter = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const invalid = !picked.length ? tr("Choisissez au moins un cours.", "اختر درسا واحدا على الأقل.", "Pick at least one lesson.")
    : specs.some((s) => s.easy + s.medium + s.hard < 1) ? tr("Chaque exercice doit avoir au moins une question.", "كل تمرين يجب أن يحتوي على سؤال واحد على الأقل.", "Each exercise needs at least one question.")
    : specs.some((s) => s.easy + s.medium + s.hard > MAX_Q) ? tr(`${MAX_Q} questions au plus par exercice.`, `${MAX_Q} سؤالا على الأكثر لكل تمرين.`, `At most ${MAX_Q} questions per exercise.`)
    : minTotal(specs.map((s) => s.easy + s.medium + s.hard)) > header.total ? tr(`Trop de questions pour une note sur ${header.total} (0,25 point au moins par question).`, `عدد الأسئلة كبير بالنسبة لنقطة على ${header.total}.`, `Too many questions for a mark out of ${header.total}.`)
    : "";

  /** résumés de cours des chapitres choisis (PDF du site), pour que l'IA reste dans le programme */
  const courseDocs = async () => {
    const files = pickedChapters
      .map((c) => c.docs?.find((d) => d.kind === "course" && d.variant === "summary")?.file || c.docs?.find((d) => d.kind === "course")?.file)
      .filter((f): f is string => !!f)
      .slice(0, 4);
    const out = await Promise.all(files.map(async (f) => ({ name: f.split("/").pop() || "cours.pdf", data: await fetchPdfBase64(f) })));
    return out.filter((d): d is { name: string; data: string } => !!d.data);
  };

  const request = async (only?: number) => ({
    language: lang, level: levelOf(lang), subject: subjectOf(lang), examType: header.kind === "dm" ? "dm" as const : "ds" as const,
    chapters: chapterTitles, exercises: specs.map((s) => ({ ...s, chapters: s.chapters.filter((c) => chapterTitles.includes(c)) })),
    notes, docs: await courseDocs(), only,
  });

  /** attente avant une reprise, avec compte à rebours affiché sous la progression */
  const waitFor = async (ms: number, ready: number) => {
    for (let left = Math.ceil(ms / 1000); left > 0; left--) {
      setWaitNote(tr(
        `Limite de demandes à l'IA atteinte (offre gratuite). Reprise automatique dans ${left} s : ${ready} exercice(s) sur ${specs.length} déjà prêts.`,
        `تم بلوغ حد الطلبات. استئناف تلقائي بعد ${left} ث : ${ready} من ${specs.length} تمارين جاهزة.`,
        `AI request limit reached. Resuming in ${left} s: ${ready} of ${specs.length} exercises ready.`,
      ));
      await new Promise((r) => setTimeout(r, 1000));
    }
    setWaitNote(null);
  };

  const generate = async () => {
    if (busy || invalid) return;
    if (!accessStore.guard("ai.exam_generator")) return;
    setStartedAt(Date.now()); setFinishing(false); setWaitNote(null);
    // Un appel par exercice côté serveur. Les exercices réussis sont gardés ; ceux qui ont échoué
    // (limite de 5 demandes par minute de l'offre gratuite, délai dépassé) sont repris après le délai demandé.
    const got = new Map<number, AiExercise>();
    let todo = specs.map((_, i) => i);
    let lastError = "";
    try {
      const req = await request();
      for (let round = 0; round < 4 && todo.length; round++) {
        let wait = 0;
        try {
          const res = await generateAiExam(round ? { ...req, indexes: todo, resume: true } : req);
          res.exercises.forEach((e) => got.set(e.index, e));
          todo = todo.filter((i) => !got.has(i));
          if (!todo.length) break;
          const retry = res.failed.filter((f) => f.error === "AI_BUSY" || f.error === "AI_TIMEOUT");
          lastError = res.failed[0]?.error || "AI_ERROR";
          if (!retry.length) break;
          wait = Math.max(0, ...retry.map((f) => f.retry_after_ms || 0));
        } catch (e: any) {
          lastError = String(e?.message || "");
          if (lastError !== "AI_BUSY" && lastError !== "AI_TIMEOUT") break;
          wait = Number(e?.retryAfterMs) || 0;
        }
        if (round === 3) break;
        await waitFor(Math.min(65000, Math.max(wait, 12000)), got.size);
      }
      if (!got.size) {
        toast.error(aiErrorMessage(lastError, tr));
        return;
      }
      const list: AiExercise[] = specs.map((s, i) => fitToSpec(got.get(i) || { type: s.type, title: "", intro: "", questions: [] }, s));
      setFinishing(true);
      setExercises(list); setCustom([]); setLines([]);
      save(LAST_KEY(level, subject), { chapters: picked, specs, lang, exercises: list, custom: [], lines: [] } satisfies Saved);
      const empty = list.filter((e) => !e.questions.length).length;
      if (empty) toast.warning(tr(
        `${empty} exercice(s) n'ont pas pu être créés (${aiErrorMessage(lastError, tr)}) Les autres sont gardés : utilisez « Régénérer » sur la ligne vide.`,
        `تعذر إنشاء ${empty} تمرين. الباقي محفوظ: استعمل «إعادة التوليد» على السطر الفارغ.`,
        `${empty} exercise(s) could not be created. The others are kept: use Regenerate on the empty row.`,
      ), { duration: 10000 });
    } catch (e: any) {
      toast.error(aiErrorMessage(String(e?.message || ""), tr));
    } finally {
      setStartedAt(null); setWaitNote(null);
    }
  };

  const regenerate = async (i: number) => {
    if (busy || redoing !== null || !exercises) return;
    setRedoing(i);
    try {
      const res = await generateAiExam(await request(i));
      const ex = res.exercises.find((e) => e.index === i);
      if (!ex && res.failed[0]) toast.error(aiErrorMessage(res.failed[0].error, tr));
      if (ex) {
        const next = exercises.map((x, j) => (j === i ? fitToSpec(ex, specs[i]) : x));
        const c = exercises.map((_, j) => (j === i ? null : custom[j] || null));
        const l = exercises.map((_, j) => (j === i ? null : lines[j] || null));
        setExercises(next); setCustom(c); setLines(l);
        persist({ exercises: next, custom: c, lines: l });
      }
    } catch (e: any) {
      toast.error(aiErrorMessage(String(e?.message || ""), tr));
    } finally {
      setRedoing(null);
    }
  };

  const print = (withSolution: boolean) => {
    if (!exercises || !score) return;
    const opts = {
      pages: layout.pages,
      lines: layout.answerLines ? exercises.map((e, i) => (e.type === "open" ? linesFor(i) : null)) : null,
    };
    openAiExam(header, lang, examChapters, exercises, score, withSolution, opts).then((ok) => {
      if (!ok) toast.error(tr("Autorisez les fenêtres pop-up pour ouvrir l'exam.", "اسمح بالنوافذ المنبثقة لفتح الامتحان.", "Allow pop-ups to open the exam."));
    });
  };

  // ---------- libellés ----------
  const TYPES: { value: AiExType; label: string }[] = [
    { value: "qcm", label: tr("QCM", "اختيار من متعدد", "Multiple choice") },
    { value: "tf", label: tr("Vrai / faux", "صحيح / خطأ", "True / false") },
    { value: "open", label: tr("À rédiger", "تمرين محرر", "Written") },
  ];
  const typeLabel = (t: AiExType) => TYPES.find((x) => x.value === t)!.label;
  const fmtPts = (x: number) => (Number.isInteger(x) ? String(x) : String(x).replace(".", ","));
  const diffLabel = (d: "easy" | "medium" | "hard") => (d === "hard" ? tr("Difficile", "صعب", "Hard") : d === "medium" ? tr("Moyen", "متوسط", "Medium") : tr("Facile", "سهل", "Easy"));
  const kindLabel = (k: ExamHeader["kind"]) => (k === "ds" ? tr("Devoir surveillé", "فرض محروس", "In-class test") : k === "dm" ? tr("Devoir maison", "فرض منزلي", "Homework") : tr("Contrôle continu", "مراقبة مستمرة", "Continuous assessment"));

  /** chapitres regroupés par partie du programme, dans l'ordre du professeur */
  const groups = useMemo(() => {
    const out: { part: string; items: NumberedChapter[] }[] = [];
    chapters.forEach((c) => {
      const g = out.find((x) => x.part === c.part);
      if (g) g.items.push(c); else out.push({ part: c.part, items: [c] });
    });
    return out;
  }, [chapters]);
  const counts = specs.reduce((a, s) => ({ easy: a.easy + s.easy, medium: a.medium + s.medium, hard: a.hard + s.hard }), { easy: 0, medium: 0, hard: 0 });

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_288px]">
        <div className="min-w-0 space-y-4">
          {/* 1. Cours */}
          <Section index={1} title={tr("Cours évalués", "الدروس المعنية", "Lessons covered")}
            description={tr("Un ou plusieurs chapitres. L'IA s'appuie sur le résumé de cours de chaque chapitre.", "درس أو أكثر. يعتمد الذكاء الاصطناعي على ملخص كل درس.", "One or more chapters.")}
            actions={picked.length > 0 && <button type="button" onClick={() => setPicked([])} className={btn.ghost}>{tr("Tout désélectionner", "إلغاء التحديد", "Clear")}</button>}
            bodyClassName="p-0">
            <div className="max-h-80 overflow-y-auto">
              {groups.map((g) => (
                <div key={g.part}>
                  <p className="sticky top-0 z-[1] border-b bg-muted/70 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground backdrop-blur">{g.part}</p>
                  <ul className="divide-y">
                    {g.items.map((c) => {
                      const on = picked.includes(c.id);
                      return (
                        <li key={c.id}>
                          <label className={cn("flex cursor-pointer items-center gap-3 px-4 py-2 text-sm transition-colors", on ? "bg-primary/5" : "hover:bg-muted/50")}>
                            <input type="checkbox" checked={on} onChange={() => toggleChapter(c.id)} className="h-4 w-4 shrink-0 accent-primary" />
                            <span className="w-7 shrink-0 text-xs tabular-nums text-muted-foreground">{c.num}</span>
                            <span className={cn("min-w-0 flex-1", on && "font-medium")}>{c.title}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </Section>

          {/* 2. Exercices */}
          <Section index={2} title={tr("Exercices", "التمارين", "Exercises")}
            description={tr("Pour chaque exercice : le type et le nombre de questions par niveau de difficulté.", "لكل تمرين: النوع وعدد الأسئلة حسب الصعوبة.", "Type and number of questions per difficulty.")}
            actions={<Counter value={specs.length} min={1} max={MAX_EX} onChange={setCount} label={tr("Nombre d'exercices", "عدد التمارين", "Number of exercises")} />}
            bodyClassName="p-0">
            <div className="hidden grid-cols-[72px_minmax(250px,1fr)_repeat(3,96px)_80px_36px] items-center gap-3 border-b bg-muted/40 px-4 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground xl:grid">
              <span>{tr("N°", "رقم", "No.")}</span><span>{tr("Type", "النوع", "Type")}</span>
              <span className="text-center">{tr("Faciles", "سهلة", "Easy")}</span><span className="text-center">{tr("Moyennes", "متوسطة", "Medium")}</span><span className="text-center">{tr("Difficiles", "صعبة", "Hard")}</span>
              <span className="text-center">{tr("Points", "النقط", "Points")}</span><span />
            </div>
            <ol className="divide-y">
              {specs.map((s, i) => {
                const n = s.easy + s.medium + s.hard;
                return (
                  <li key={i} className="space-y-3 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-3 xl:grid xl:grid-cols-[72px_minmax(250px,1fr)_repeat(3,96px)_80px_36px]">
                      <span className="order-1 me-auto text-sm font-semibold xl:order-none xl:me-0">{tr("Ex.", "ت", "Ex.")} {i + 1}<span className={cn("block text-[11px] font-normal", n < 1 || n > MAX_Q ? "text-destructive" : "text-muted-foreground")}>{n} {tr("questions", "أسئلة", "questions")}</span></span>
                      <Segmented size="sm" value={s.type} options={TYPES} onChange={(v) => setSpec(i, { type: v })} ariaLabel={tr("Type", "النوع", "Type")} className="order-3 w-full sm:w-auto xl:order-none [&>button]:flex-1 sm:[&>button]:flex-none" />
                      <div className="order-4 grid w-full grid-cols-3 gap-3 xl:contents">
                        <Counter value={s.easy} min={0} max={MAX_Q} onChange={(v) => setSpec(i, { easy: v })} label={tr("Faciles", "سهلة", "Easy")} tone="easy" />
                        <Counter value={s.medium} min={0} max={MAX_Q} onChange={(v) => setSpec(i, { medium: v })} label={tr("Moyennes", "متوسطة", "Medium")} tone="medium" />
                        <Counter value={s.hard} min={0} max={MAX_Q} onChange={(v) => setSpec(i, { hard: v })} label={tr("Difficiles", "صعبة", "Hard")} tone="hard" />
                      </div>
                      <label className="order-5 flex items-center gap-2 text-xs text-muted-foreground xl:order-none xl:block">
                      <span className="xl:sr-only">{tr("Points", "النقط", "Points")}</span>
                      <input type="number" min={0.5} step={0.5} value={s.points ?? ""} placeholder={tr("auto", "تلقائي", "auto")} aria-label={tr("Points de l'exercice", "نقط التمرين", "Exercise points")}
                        onChange={(e) => setSpec(i, { points: e.target.value ? Math.max(0, Number(e.target.value)) : null })} className={cn(inputCls, "w-20 text-center xl:w-full")} />
                      </label>
                      <button type="button" disabled={specs.length <= 1} onClick={() => setSpecs((x) => x.filter((_, j) => j !== i))} aria-label={tr("Supprimer l'exercice", "حذف التمرين", "Remove exercise")} className={cn(btn.icon, "order-2 justify-self-end hover:text-destructive xl:order-none")}><Trash2 className="h-4 w-4" /></button>
                    </div>
                    {pickedChapters.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5 xl:ps-[84px]">
                        <span className="me-1 text-xs text-muted-foreground">{tr("Chapitres :", "الدروس:", "Chapters:")}</span>
                        <ScopeChip on={!s.chapters.length} onClick={() => setSpec(i, { chapters: [] })}>{tr("Tous", "الكل", "All")}</ScopeChip>
                        {pickedChapters.map((c) => {
                          const on = s.chapters.includes(c.title);
                          return <ScopeChip key={c.id} on={on} title={c.title} onClick={() => setSpec(i, { chapters: on ? s.chapters.filter((x) => x !== c.title) : [...s.chapters, c.title] })}>{tr("Ch.", "د", "Ch.")} {c.num}</ScopeChip>;
                        })}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </Section>

          {/* 3. En-tête */}
          <Section index={3} title={tr("En-tête du sujet", "رأس الموضوع", "Paper header")}
            description={tr("Ces informations sont mémorisées pour vos prochains sujets.", "تحفظ هذه المعلومات لمواضيعك القادمة.", "Saved for your next papers.")}>
            <div className="space-y-5">
              <fieldset className="space-y-3">
                <legend className="mb-2 text-xs font-semibold text-muted-foreground">{tr("Établissement", "المؤسسة", "School")}</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={tr("Académie régionale", "الأكاديمية الجهوية", "Regional academy")}><input value={header.academy} placeholder="Casablanca-Settat" onChange={(e) => setH("academy", e.target.value)} className={inputCls} /></Field>
                  <Field label={tr("Direction provinciale", "المديرية الإقليمية", "Provincial directorate")}><input value={header.direction} onChange={(e) => setH("direction", e.target.value)} className={inputCls} /></Field>
                  <Field label={tr("Établissement", "المؤسسة", "School")}><input value={header.school} onChange={(e) => setH("school", e.target.value)} className={inputCls} /></Field>
                  <Field label={tr("Professeur", "الأستاذ(ة)", "Teacher")}><input value={header.teacher} onChange={(e) => setH("teacher", e.target.value)} className={inputCls} /></Field>
                </div>
              </fieldset>
              <fieldset className="space-y-3 border-t pt-4">
                <legend className="sr-only">{tr("Devoir", "الفرض", "Test")}</legend>
                <p className="text-xs font-semibold text-muted-foreground">{tr("Devoir", "الفرض", "Test")}</p>
                <Segmented value={header.kind} onChange={(v) => setH("kind", v)} ariaLabel={tr("Type de devoir", "نوع الفرض", "Test type")}
                  options={(["ds", "dm", "cc"] as const).map((k) => ({ value: k, label: kindLabel(k) }))} />
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label={tr("N° du devoir", "رقم الفرض", "Number")}><input type="number" min={1} max={9} value={header.number} onChange={(e) => setH("number", Math.max(1, Number(e.target.value) || 1))} className={inputCls} /></Field>
                  <Field label={tr("Semestre", "الدورة", "Semester")}>
                    <select value={header.semester} onChange={(e) => setH("semester", e.target.value)} className={inputCls}><option value="1">1</option><option value="2">2</option><option value="">—</option></select>
                  </Field>
                  {header.kind !== "dm" ? (
                    <Field label={tr("Durée (min)", "المدة (دقيقة)", "Duration (min)")}><input type="number" min={15} step={15} value={header.durationMin} onChange={(e) => setH("durationMin", Number(e.target.value) || 0)} className={inputCls} /></Field>
                  ) : <span className="hidden lg:block" />}
                  <Field label={header.kind === "dm" ? tr("À rendre le", "يسلم يوم", "Due on") : tr("Date", "التاريخ", "Date")}><input type="date" value={header.date} onChange={(e) => setH("date", e.target.value)} className={inputCls} /></Field>
                  <Field label={tr("Classe", "القسم", "Class")}><input value={header.className} onChange={(e) => setH("className", e.target.value)} className={inputCls} /></Field>
                  <Field label={tr("Année scolaire", "السنة الدراسية", "School year")}><input value={header.schoolYear} onChange={(e) => setH("schoolYear", e.target.value)} className={inputCls} /></Field>
                  <Field label={tr("Matière", "المادة", "Subject")}><input value={header.subject} onChange={(e) => setH("subject", e.target.value)} className={inputCls} /></Field>
                  <Field label={tr("Niveau", "المستوى", "Level")}><input value={header.level} onChange={(e) => setH("level", e.target.value)} className={inputCls} /></Field>
                </div>
              </fieldset>
            </div>
          </Section>

          {/* 4. Mise en page */}
          <Section index={4} title={tr("Mise en page", "التنسيق", "Layout")}>
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label={tr("Langue du sujet", "لغة الموضوع", "Paper language")}>
                  <Segmented<ExamLang> value={lang} onChange={setLang} options={[{ value: "fr" as ExamLang, label: "Français" }, { value: "ar" as ExamLang, label: "العربية" }]} />
                </Field>
                <Field label={tr("Pages de l'énoncé", "صفحات الموضوع", "Paper pages")} hint={layout.pages > 0 ? tr("Lignes et taille du texte ajustées.", "تضبط الأسطر وحجم النص.", "Lines and text size adjusted.") : undefined}>
                  <select value={layout.pages} onChange={(e) => setLayout((l) => ({ ...l, pages: Number(e.target.value) }))} className={inputCls}>
                    <option value={0}>{tr("Libre", "حر", "Free")}</option>
                    {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} {n > 1 ? tr("pages", "صفحات", "pages") : tr("page", "صفحة", "page")}</option>)}
                  </select>
                </Field>
                <Field label={tr("Note sur", "النقطة على", "Marked out of")}>
                  <select value={header.total} onChange={(e) => setH("total", Number(e.target.value))} className={inputCls}><option value={20}>20</option><option value={10}>10</option><option value={40}>40</option></select>
                </Field>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <Check checked={layout.answerLines} onChange={(v) => setLayout((l) => ({ ...l, answerLines: v }))} label={tr("Lignes de réponse", "أسطر الإجابة", "Answer lines")} hint={tr("Sous les questions à rédiger", "تحت الأسئلة المحررة", "Under written questions")} />
                <Check checked={header.showOfficial} onChange={(v) => setH("showOfficial", v)} label={tr("En-tête officiel", "الرأسية الرسمية", "Official header")} hint={tr("Royaume du Maroc, ministère, académie", "المملكة المغربية، الوزارة، الأكاديمية", "Kingdom of Morocco, ministry")} />
                <Check checked={header.studentBox} onChange={(v) => setH("studentBox", v)} label={tr("Cadre élève", "إطار التلميذ", "Student box")} hint={tr("Nom, numéro, note", "الاسم، الرقم، النقطة", "Name, number, mark")} />
              </div>
              <Field label={tr("Consignes imprimées sous le barème", "تعليمات تحت سلم التنقيط", "Instructions under the marking scheme")}>
                <input value={header.instructions} placeholder={tr("La calculatrice non programmable est autorisée.", "يسمح باستعمال الآلة الحاسبة غير القابلة للبرمجة.", "Non-programmable calculators allowed.")} onChange={(e) => setH("instructions", e.target.value)} className={inputCls} />
              </Field>
              <Field label={tr("Consignes pour l'IA (facultatif)", "تعليمات للذكاء الاصطناعي (اختياري)", "Instructions for the AI (optional)")}>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={1000} placeholder={tr("Ex. : insister sur les limites en l'infini.", "مثال: التركيز على النهايات عند اللانهاية.", "e.g. focus on limits at infinity.")} className={textareaCls} />
              </Field>
            </div>
          </Section>
        </div>

        {/* Récapitulatif */}
        <aside className="space-y-3 lg:sticky lg:top-20">
          <div className="rounded-lg border bg-card">
            <div className="border-b px-4 py-3"><h2 className="text-sm font-semibold">{tr("Récapitulatif", "ملخص", "Summary")}</h2></div>
            <dl className="space-y-2.5 px-4 py-3 text-sm">
              <Row label={tr("Devoir", "الفرض", "Test")} value={`${kindLabel(header.kind)} ${tr("n°", "رقم ", "No. ")}${header.number}`} />
              <Row label={tr("Cours", "الدروس", "Lessons")} value={picked.length ? String(picked.length) : "—"} />
              <Row label={tr("Exercices", "التمارين", "Exercises")} value={String(specs.length)} />
              <Row label={tr("Questions", "الأسئلة", "Questions")} value={String(totalQuestions)} />
              {totalQuestions > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex h-1.5 overflow-hidden rounded-full bg-muted">
                    <span className="bg-emerald-500" style={{ width: `${(100 * counts.easy) / totalQuestions}%` }} />
                    <span className="bg-amber-500" style={{ width: `${(100 * counts.medium) / totalQuestions}%` }} />
                    <span className="bg-rose-500" style={{ width: `${(100 * counts.hard) / totalQuestions}%` }} />
                  </div>
                  <div className="flex justify-between text-[11px] text-muted-foreground">
                    <span><Dot className="bg-emerald-500" />{counts.easy} {tr("faciles", "سهلة", "easy")}</span>
                    <span><Dot className="bg-amber-500" />{counts.medium} {tr("moyennes", "متوسطة", "medium")}</span>
                    <span><Dot className="bg-rose-500" />{counts.hard} {tr("difficiles", "صعبة", "hard")}</span>
                  </div>
                </div>
              )}
              <Row label={tr("Pages", "الصفحات", "Pages")} value={layout.pages ? String(layout.pages) : tr("Libre", "حر", "Free")} />
              <Row label={tr("Note", "النقطة", "Mark")} value={`/ ${header.total}`} />
            </dl>
            <div className="space-y-2 border-t px-4 py-3">
              {invalid && <p className="text-xs text-muted-foreground">{invalid}</p>}
              <button type="button" onClick={generate} disabled={busy || !!invalid || redoing !== null} className={cn(btn.primary, "w-full")}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {exercises ? tr("Générer un nouveau sujet", "إنشاء موضوع جديد", "Generate a new paper") : tr("Générer le sujet", "إنشاء الموضوع", "Generate the paper")}
              </button>
              <p className="text-[11px] text-muted-foreground">{tr("Environ une minute. Relisez le sujet avant de le distribuer.", "حوالي دقيقة. راجع الموضوع قبل توزيعه.", "About a minute. Review before use.")}</p>
            </div>
          </div>
        </aside>
      </div>

      {busy && (
        <div className="rounded-lg border bg-card px-4">
          <AiProgress className="py-6" elapsed={elapsed} finishing={finishing} expected={45 + 6 * specs.length}
            title={tr("Rédaction du sujet", "تحرير الموضوع", "Writing the paper")}
            lateLabel={tr("encore un instant", "لحظة من فضلك", "almost there")}
            stages={[
              { at: 0, label: tr("Lecture des cours choisis", "قراءة الدروس المختارة", "Reading the lessons") },
              { at: 20, label: tr(`Rédaction des ${specs.length} exercices`, `تحرير ${specs.length} تمارين`, `Writing ${specs.length} exercises`) },
              { at: 65, label: tr("Corrigés détaillés", "التصحيح المفصل", "Detailed solutions") },
              { at: 88, label: tr("Barème et mise en page", "سلم التنقيط والتنسيق", "Marking scheme and layout") },
            ]} />
          {waitNote && <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status">{waitNote}</p>}
        </div>
      )}

      {exercises && score && !busy && (
        <Section title={tr("Sujet généré", "الموضوع المنجز", "Generated paper")}
          description={tr("Modifiez le barème et les lignes ci-dessous, puis ouvrez l'énoncé ou le corrigé pour l'enregistrer en PDF.", "عدل سلم التنقيط والأسطر ثم افتح الموضوع أو التصحيح لحفظه PDF.", "Adjust, then open the paper or the solutions and save as PDF.")}
          actions={<>
            <button type="button" onClick={() => print(false)} className={btn.secondary}><FileText className="h-4 w-4" />{tr("Énoncé", "الموضوع", "Paper")}</button>
            <button type="button" onClick={() => print(true)} className={btn.primary}><FileText className="h-4 w-4" />{tr("Énoncé + corrigé", "الموضوع + التصحيح", "Paper + solutions")}</button>
          </>}
          bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 text-start font-medium">{tr("Exercice", "التمرين", "Exercise")}</th>
                  <th className="px-3 py-2 text-start font-medium">{tr("Type", "النوع", "Type")}</th>
                  <th className="px-3 py-2 text-start font-medium">{tr("Sujet", "الموضوع", "Topic")}</th>
                  <th className="px-3 py-2 text-center font-medium">{tr("Questions", "الأسئلة", "Questions")}</th>
                  <th className="px-3 py-2 text-end font-medium">{tr("Points", "النقط", "Points")}</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {exercises.map((e, i) => (
                  <tr key={i} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 font-medium">{tr("Exercice", "التمرين", "Exercise")} {i + 1}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{typeLabel(e.type)}</td>
                    <td className="min-w-[220px] px-3 py-3">
                      {e.questions.length ? (
                        <>
                          <p className="font-medium">{e.title || "—"}</p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground"><MathText text={(e.intro || e.questions[0].text).slice(0, 220)} /></p>
                        </>
                      ) : <span className="text-xs text-destructive">{tr("Exercice vide : régénérez-le.", "تمرين فارغ: أعد توليده.", "Empty: regenerate it.")}</span>}
                    </td>
                    <td className="px-3 py-3 text-center tabular-nums">{e.questions.length}</td>
                    <td className="px-3 py-3 text-end font-medium tabular-nums">{fmtPts(score.exPts[i])}</td>
                    <td className="px-4 py-2.5 text-end">
                      <button type="button" onClick={() => regenerate(i)} disabled={redoing !== null} className={btn.ghost}>
                        {redoing === i ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}{tr("Régénérer", "إعادة", "Regenerate")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t bg-muted/30">
                <tr>
                  <td colSpan={4} className="px-4 py-2 text-xs text-muted-foreground">{tr("Total", "المجموع", "Total")}</td>
                  <td className={cn("whitespace-nowrap px-3 py-2 text-end font-semibold tabular-nums", score.sum !== header.total && "text-destructive")}>{fmtPts(score.sum)} / {header.total}</td>
                  <td className="px-3 py-2 text-end">
                    {score.sum !== header.total && (
                      <button type="button" onClick={fitScale} className={cn(btn.ghost, "h-8 whitespace-nowrap text-xs")}>{tr(`Ramener à ${header.total}`, `إرجاع إلى ${header.total}`, `Scale to ${header.total}`)}</button>
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="border-t">
            <button type="button" onClick={() => setEditScale((o) => !o)} aria-expanded={editScale} className="flex w-full items-center gap-2 px-4 py-3 text-start text-sm font-medium hover:bg-muted/40">
              <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", editScale && "rotate-180")} />
              <span className="flex-1">{tr("Barème détaillé et lignes de réponse", "سلم التنقيط المفصل وأسطر الإجابة", "Detailed marking scheme and answer lines")}</span>
              {custom.some(Boolean) && <Tag tone="primary">{tr("Modifié", "معدل", "Edited")}</Tag>}
            </button>
            {editScale && (
              <div className="space-y-4 px-4 pb-4">
                {score.sum !== header.total && (
                  <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                    {tr(`La somme des points fait ${fmtPts(score.sum)} au lieu de ${header.total}.`, `مجموع النقط ${fmtPts(score.sum)} بدل ${header.total}.`, `Points add up to ${fmtPts(score.sum)} instead of ${header.total}.`)}{" "}
                    <button type="button" onClick={fitScale} className="font-medium underline underline-offset-2">
                      {tr(`Ramener à ${header.total}`, `إرجاع إلى ${header.total}`, `Scale to ${header.total}`)}
                    </button>
                  </p>
                )}
                {score.adjusted && score.sum === header.total && (
                  <p className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                    {tr(`Les points imposés ont été ajustés pour que la note soit sur ${header.total} (0,25 point au moins par question).`, `تم تعديل النقط المحددة لتكون النقطة على ${header.total}.`, `Fixed points were adjusted so the mark is out of ${header.total}.`)}
                  </p>
                )}
                {exercises.map((e, i) => (
                  <div key={i} className="overflow-hidden rounded-md border">
                    <div className="flex items-center justify-between border-b bg-muted/40 px-3 py-1.5 text-xs">
                      <span className="font-medium">{tr("Exercice", "التمرين", "Exercise")} {i + 1} · {typeLabel(e.type)}</span>
                      <span className="tabular-nums text-muted-foreground">{fmtPts(score.exPts[i])} pts</span>
                    </div>
                    <table className="w-full text-xs">
                      <tbody className="divide-y">
                        {e.questions.map((q, j) => (
                          <tr key={j}>
                            <td className="w-10 px-3 py-1.5 tabular-nums text-muted-foreground">{j + 1}.</td>
                            <td className="px-2 py-1.5"><Tag tone={q.difficulty === "hard" ? "danger" : q.difficulty === "medium" ? "warning" : "success"}>{diffLabel(q.difficulty)}</Tag></td>
                            <td className="w-28 px-2 py-1">
                              <span className="flex items-center gap-1.5">
                                <input type="number" min={0} step={0.25} value={score.qPts[i][j]} aria-label={tr("Points", "النقط", "Points")} onChange={(ev) => setQPoints(i, j, Math.max(0, Number(ev.target.value) || 0))} className={cn(inputCls, "h-8 w-16 px-2 text-center")} />
                                <span className="text-muted-foreground">pts</span>
                              </span>
                            </td>
                            <td className="w-32 px-2 py-1">
                              {e.type === "open" && layout.answerLines && (
                                <span className="flex items-center gap-1.5">
                                  <input type="number" min={0} max={30} value={linesFor(i)[j]} aria-label={tr("Lignes", "أسطر", "Lines")} onChange={(ev) => setQLines(i, j, Math.min(30, Math.max(0, Number(ev.target.value) || 0)))} className={cn(inputCls, "h-8 w-14 px-2 text-center")} />
                                  <span className="text-muted-foreground">{tr("lignes", "أسطر", "lines")}</span>
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
                {custom.some(Boolean) && (
                  <button type="button" onClick={resetScale} className={btn.secondary}><RefreshCw className="h-4 w-4" />{tr("Revenir au barème automatique", "الرجوع إلى السلم التلقائي", "Back to automatic scheme")}</button>
                )}
              </div>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}

// ---------- éléments internes (hors du composant pour garder le focus des champs) ----------
function Counter({ value, min, max, onChange, label, tone }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string; tone?: "easy" | "medium" | "hard" }) {
  const dot = tone === "easy" ? "bg-emerald-500" : tone === "medium" ? "bg-amber-500" : tone === "hard" ? "bg-rose-500" : "";
  return (
    <div className="flex min-w-0 flex-col items-stretch gap-1 xl:items-center">
      <span className={cn("flex items-center gap-1.5 text-[11px] text-muted-foreground", tone && "xl:sr-only")}>{tone && <span className={cn("h-1.5 w-1.5 rounded-full", dot)} />}{label}</span>
      <div className="inline-flex h-8 items-stretch overflow-hidden rounded-md border border-input bg-background shadow-sm">
        <button type="button" aria-label={`${label} −`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} className="flex w-8 items-center justify-center text-muted-foreground hover:bg-muted disabled:opacity-40"><Minus className="h-3.5 w-3.5" /></button>
        <span className="flex min-w-[2rem] flex-1 items-center justify-center border-x text-sm font-medium tabular-nums">{value}</span>
        <button type="button" aria-label={`${label} +`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} className="flex w-8 items-center justify-center text-muted-foreground hover:bg-muted disabled:opacity-40"><Plus className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  );
}

function ScopeChip({ on, onClick, children, title }: { on: boolean; onClick: () => void; children: ReactNode; title?: string }) {
  return (
    <button type="button" title={title} aria-pressed={on} onClick={onClick}
      className={cn("h-7 rounded border px-2 text-xs transition-colors", on ? "border-primary bg-primary/10 font-medium text-primary" : "border-input bg-background text-muted-foreground hover:text-foreground")}>
      {children}
    </button>
  );
}

function Check({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2.5 transition-colors", checked ? "border-primary/40 bg-primary/5" : "hover:bg-muted/50")}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
      <span className="min-w-0">
        <span className="block text-sm font-medium leading-5">{label}</span>
        {hint && <span className="block text-[11px] text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-end font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function Dot({ className }: { className: string }) {
  return <span className={cn("me-1 inline-block h-1.5 w-1.5 rounded-full align-middle", className)} />;
}
