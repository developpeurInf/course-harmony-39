"use client";
/**
 * « Créer un exam avec l'IA » (Exams proposés) : le professeur choisit un ou plusieurs cours,
 * le nombre d'exercices, puis pour chaque exercice le type (QCM, vrai ou faux, à rédiger) et le
 * nombre de questions faciles, moyennes et difficiles. L'IA rédige les exercices et leurs corrigés ;
 * l'en-tête (établissement, professeur, classe, durée…) et le barème sont réglés ici.
 */
import { useEffect, useMemo, useState } from "react";
import { CheckSquare, ChevronDown, FileText, Loader2, Minus, Plus, RefreshCw, Sparkles, Square, Trash2, Wand2 } from "lucide-react";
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
  defaultLines, fetchPdfBase64, finalScore, fitToSpec, generateAiExam, openAiExam,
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

  const [open, setOpen] = useState(false);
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
  const [editScale, setEditScale] = useState(false);
  useEffect(() => { save("aiExam:layout", layout); }, [layout]);
  const [startedAt, setStartedAt] = useState<number | null>(null);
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
    : specs.reduce((a, s) => a + (s.points || 0), 0) > header.total ? tr("Les points imposés dépassent le total.", "النقط المحددة تتجاوز المجموع.", "Fixed points exceed the total.")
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

  const generate = async () => {
    if (busy || invalid) return;
    if (!accessStore.guard("ai.exam_generator")) return;
    setStartedAt(Date.now()); setFinishing(false);
    try {
      const res = await generateAiExam(await request());
      const list: AiExercise[] = specs.map((s, i) => fitToSpec(res.find((e) => e.index === i) || { type: s.type, title: "", intro: "", questions: [] }, s));
      setFinishing(true);
      setExercises(list); setCustom([]); setLines([]);
      save(LAST_KEY(level, subject), { chapters: picked, specs, lang, exercises: list, custom: [], lines: [] } satisfies Saved);
      if (list.some((e) => !e.questions.length)) toast.warning(tr("Un exercice est vide : régénérez-le.", "تمرين فارغ: أعد توليده.", "One exercise is empty: regenerate it."));
    } catch (e: any) {
      toast.error(aiErrorMessage(String(e?.message || ""), tr));
    } finally {
      setStartedAt(null);
    }
  };

  const regenerate = async (i: number) => {
    if (busy || redoing !== null || !exercises) return;
    setRedoing(i);
    try {
      const res = await generateAiExam(await request(i));
      const ex = res.find((e) => e.index === i);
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

  // ---------- petits éléments ----------
  const chip = (active: boolean) => active
    ? "inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground"
    : "inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border bg-background px-3 text-sm hover:bg-accent";
  const field = "h-10 rounded-md border bg-background px-3 text-sm text-foreground";
  const labelCls = "flex flex-col gap-1 text-xs font-medium text-muted-foreground";
  const Stepper = ({ value, onChange, max, tone, label }: { value: number; onChange: (n: number) => void; max: number; tone: string; label: string }) => (
    <div className="flex flex-col items-center gap-1">
      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{label}</span>
      <div className="flex items-center rounded-lg border bg-background">
        <button type="button" aria-label="-" onClick={() => onChange(Math.max(0, value - 1))} className="flex h-9 w-8 items-center justify-center hover:bg-accent"><Minus className="h-3.5 w-3.5" /></button>
        <span className="w-7 text-center text-sm font-semibold tabular-nums">{value}</span>
        <button type="button" aria-label="+" onClick={() => onChange(Math.min(max, value + 1))} className="flex h-9 w-8 items-center justify-center hover:bg-accent"><Plus className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  );
  const TYPES: { key: AiExType; label: string }[] = [
    { key: "qcm", label: tr("QCM", "اختيار من متعدد", "Multiple choice") },
    { key: "tf", label: tr("Vrai ou faux", "صحيح أم خطأ", "True or false") },
    { key: "open", label: tr("À rédiger", "تمرين محرر", "Written") },
  ];
  const typeLabel = (t: AiExType) => TYPES.find((x) => x.key === t)!.label;
  const fmtPts = (x: number) => (Number.isInteger(x) ? String(x) : String(x).replace(".", ","));

  return (
    <section className="overflow-hidden rounded-xl border border-violet-200 bg-gradient-to-br from-violet-50 to-card dark:border-violet-900/50 dark:from-violet-950/20">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-3 p-4 text-start">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white"><Wand2 className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">{tr("Créer un exam avec l'IA", "إنشاء امتحان بالذكاء الاصطناعي", "Create an exam with AI")}</span>
          <span className="block text-xs text-muted-foreground">{tr("Choisissez les cours, les exercices, le type et la difficulté des questions : l'IA rédige l'énoncé et le corrigé détaillé.", "اختر الدروس والتمارين ونوع وصعوبة الأسئلة: يحرر الذكاء الاصطناعي الموضوع والتصحيح المفصل.", "Pick lessons, exercises, question types and difficulty: AI writes the paper and detailed solutions.")}</span>
        </span>
        <ChevronDown className={`h-5 w-5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="space-y-5 border-t border-violet-200/70 p-4 dark:border-violet-900/40">
          {/* 1. Cours */}
          <div className="space-y-2">
            <p className="text-sm font-semibold">1. {tr("Cours de l'exam", "دروس الامتحان", "Lessons")} <span className="font-normal text-muted-foreground">({picked.length})</span></p>
            <ul className="grid max-h-72 gap-1.5 overflow-y-auto pe-1 sm:grid-cols-2">
              {chapters.map((c) => {
                const on = picked.includes(c.id);
                return (
                  <li key={c.id}>
                    <button type="button" onClick={() => toggleChapter(c.id)} aria-pressed={on} className={`flex min-h-[40px] w-full items-center gap-2 rounded-lg border px-3 text-start text-sm ${on ? "border-violet-500 bg-violet-500/10" : "bg-background hover:bg-accent"}`}>
                      {on ? <CheckSquare className="h-4 w-4 shrink-0 text-violet-600" /> : <Square className="h-4 w-4 shrink-0 text-muted-foreground" />}
                      <span className="min-w-0 flex-1">{tr(`Ch. ${c.num} · `, `د ${c.num} · `, `Ch. ${c.num} · `)}{c.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* 2. Exercices */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">2. {tr("Exercices", "التمارين", "Exercises")} <span className="font-normal text-muted-foreground">· {totalQuestions} {tr("questions", "سؤالا", "questions")}</span></p>
              <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">{tr("Nombre d'exercices", "عدد التمارين", "Number of exercises")}
                <span className="flex items-center rounded-lg border bg-background">
                  <button type="button" aria-label="-" onClick={() => setCount(specs.length - 1)} className="flex h-9 w-8 items-center justify-center hover:bg-accent"><Minus className="h-3.5 w-3.5" /></button>
                  <span className="w-7 text-center text-sm font-semibold text-foreground">{specs.length}</span>
                  <button type="button" aria-label="+" onClick={() => setCount(specs.length + 1)} className="flex h-9 w-8 items-center justify-center hover:bg-accent"><Plus className="h-3.5 w-3.5" /></button>
                </span>
              </label>
            </div>
            <ol className="space-y-2">
              {specs.map((s, i) => {
                const n = s.easy + s.medium + s.hard;
                return (
                  <li key={i} className="space-y-3 rounded-lg border bg-background p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="me-1 text-sm font-semibold">{tr("Exercice", "التمرين", "Exercise")} {i + 1}</span>
                      {TYPES.map((t) => (
                        <button key={t.key} type="button" className={chip(s.type === t.key)} aria-pressed={s.type === t.key} onClick={() => setSpec(i, { type: t.key })}>{t.label}</button>
                      ))}
                      {specs.length > 1 && (
                        <button type="button" onClick={() => setSpecs((x) => x.filter((_, j) => j !== i))} aria-label={tr("Supprimer", "حذف", "Remove")} className="ms-auto inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-end gap-4">
                      <Stepper label={tr("Faciles", "سهلة", "Easy")} tone="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300" value={s.easy} max={MAX_Q} onChange={(v) => setSpec(i, { easy: v })} />
                      <Stepper label={tr("Moyennes", "متوسطة", "Medium")} tone="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300" value={s.medium} max={MAX_Q} onChange={(v) => setSpec(i, { medium: v })} />
                      <Stepper label={tr("Difficiles", "صعبة", "Hard")} tone="bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300" value={s.hard} max={MAX_Q} onChange={(v) => setSpec(i, { hard: v })} />
                      <span className={`pb-2 text-xs ${n > MAX_Q || n < 1 ? "font-semibold text-destructive" : "text-muted-foreground"}`}>= {n} {tr("questions", "سؤالا", "questions")}</span>
                      <label className={`${labelCls} ms-auto w-24`}>{tr("Points", "النقط", "Points")}
                        <input type="number" min={0.5} step={0.5} value={s.points ?? ""} placeholder={tr("auto", "تلقائي", "auto")} onChange={(e) => setSpec(i, { points: e.target.value ? Math.max(0, Number(e.target.value)) : null })} className={field} />
                      </label>
                    </div>
                    {pickedChapters.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-muted-foreground">{tr("Cours de cet exercice :", "دروس هذا التمرين:", "Lessons for this exercise:")}</span>
                        <button type="button" className={chip(!s.chapters.length)} onClick={() => setSpec(i, { chapters: [] })}>{tr("Tous", "الكل", "All")}</button>
                        {pickedChapters.map((c) => {
                          const on = s.chapters.includes(c.title);
                          return <button key={c.id} type="button" className={chip(on)} aria-pressed={on} onClick={() => setSpec(i, { chapters: on ? s.chapters.filter((x) => x !== c.title) : [...s.chapters, c.title] })}>{tr(`Ch. ${c.num}`, `د ${c.num}`, `Ch. ${c.num}`)}</button>;
                        })}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>

          {/* 3. En-tête et mise en page */}
          <div className="space-y-3">
            <p className="text-sm font-semibold">3. {tr("En-tête et mise en page", "رأس الورقة والتنسيق", "Header and layout")}</p>
            <div className="flex flex-wrap gap-2">
              {(["ds", "dm", "cc"] as const).map((k) => (
                <button key={k} type="button" className={chip(header.kind === k)} aria-pressed={header.kind === k} onClick={() => setH("kind", k)}>
                  {k === "ds" ? tr("Devoir surveillé", "فرض محروس", "In-class test") : k === "dm" ? tr("Devoir maison", "فرض منزلي", "Homework") : tr("Contrôle continu", "مراقبة مستمرة", "Continuous assessment")}
                </button>
              ))}
              <span className="mx-1 w-px self-stretch bg-border" />
              <button type="button" className={chip(lang === "fr")} aria-pressed={lang === "fr"} onClick={() => setLang("fr")}>Français</button>
              <button type="button" className={chip(lang === "ar")} aria-pressed={lang === "ar"} onClick={() => setLang("ar")}>العربية</button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className={labelCls}>{tr("Établissement", "المؤسسة", "School")}<input value={header.school} onChange={(e) => setH("school", e.target.value)} className={field} /></label>
              <label className={labelCls}>{tr("Professeur", "الأستاذ(ة)", "Teacher")}<input value={header.teacher} onChange={(e) => setH("teacher", e.target.value)} className={field} /></label>
              <label className={labelCls}>{tr("Classe", "القسم", "Class")}<input value={header.className} onChange={(e) => setH("className", e.target.value)} className={field} /></label>
              <label className={labelCls}>{tr("Année scolaire", "السنة الدراسية", "School year")}<input value={header.schoolYear} onChange={(e) => setH("schoolYear", e.target.value)} className={field} /></label>
              <label className={labelCls}>{tr("Académie régionale", "الأكاديمية الجهوية", "Regional academy")}<input value={header.academy} placeholder={tr("ex. Casablanca-Settat", "مثال: الدار البيضاء سطات", "e.g. Casablanca-Settat")} onChange={(e) => setH("academy", e.target.value)} className={field} /></label>
              <label className={labelCls}>{tr("Direction provinciale", "المديرية الإقليمية", "Provincial directorate")}<input value={header.direction} onChange={(e) => setH("direction", e.target.value)} className={field} /></label>
              <label className={labelCls}>{tr("Matière", "المادة", "Subject")}<input value={header.subject} onChange={(e) => setH("subject", e.target.value)} className={field} /></label>
              <label className={labelCls}>{tr("Niveau", "المستوى", "Level")}<input value={header.level} onChange={(e) => setH("level", e.target.value)} className={field} /></label>
              <label className={labelCls}>{tr("N° du devoir", "رقم الفرض", "Number")}<input type="number" min={1} max={9} value={header.number} onChange={(e) => setH("number", Math.max(1, Number(e.target.value) || 1))} className={field} /></label>
              <label className={labelCls}>{tr("Semestre", "الدورة", "Semester")}
                <select value={header.semester} onChange={(e) => setH("semester", e.target.value)} className={field}><option value="1">1</option><option value="2">2</option><option value="">—</option></select>
              </label>
              {header.kind !== "dm" && (
                <label className={labelCls}>{tr("Durée (min)", "المدة (دقيقة)", "Duration (min)")}<input type="number" min={15} step={15} value={header.durationMin} onChange={(e) => setH("durationMin", Number(e.target.value) || 0)} className={field} /></label>
              )}
              <label className={labelCls}>{header.kind === "dm" ? tr("À rendre le", "يسلم يوم", "Due on") : tr("Date", "التاريخ", "Date")}<input type="date" value={header.date} onChange={(e) => setH("date", e.target.value)} className={field} /></label>
              <label className={labelCls}>{tr("Note sur", "النقطة على", "Marked out of")}
                <select value={header.total} onChange={(e) => setH("total", Number(e.target.value))} className={field}><option value={20}>20</option><option value={10}>10</option><option value={40}>40</option></select>
              </label>
              <label className={`${labelCls} sm:col-span-2 lg:col-span-3`}>{tr("Consignes (sous le barème)", "تعليمات (تحت سلم التنقيط)", "Instructions (under the marking scheme)")}
                <input value={header.instructions} placeholder={tr("ex. La calculatrice non programmable est autorisée.", "مثال: يسمح باستعمال الآلة الحاسبة غير القابلة للبرمجة.", "e.g. Non-programmable calculators allowed.")} onChange={(e) => setH("instructions", e.target.value)} className={field} />
              </label>
            </div>
            <div className="flex flex-wrap items-end gap-4">
              <label className={`${labelCls} w-48`}>{tr("Nombre de pages de l'énoncé", "عدد صفحات الموضوع", "Pages of the paper")}
                <select value={layout.pages} onChange={(e) => setLayout((l) => ({ ...l, pages: Number(e.target.value) }))} className={field}>
                  <option value={0}>{tr("Libre", "حر", "Free")}</option>
                  {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} {n > 1 ? tr("pages", "صفحات", "pages") : tr("page", "صفحة", "page")}</option>)}
                </select>
              </label>
              <label className="flex min-h-[40px] items-center gap-2 text-sm"><input type="checkbox" checked={layout.answerLines} onChange={(e) => setLayout((l) => ({ ...l, answerLines: e.target.checked }))} className="h-4 w-4" />{tr("Lignes pointillées sous les questions à rédiger", "أسطر منقطة تحت الأسئلة المحررة", "Dotted answer lines under written questions")}</label>
            </div>
            {layout.pages > 0 && <p className="text-[11px] text-muted-foreground">{tr("L'énoncé est ajusté à ce nombre de pages : lignes de réponse ajoutées ou retirées, puis taille du texte réduite si nécessaire.", "يضبط الموضوع على هذا العدد من الصفحات: تضاف أو تحذف أسطر الإجابة، ثم يصغر حجم النص عند الحاجة.", "The paper is fitted to this page count.")}</p>}
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={header.showOfficial} onChange={(e) => setH("showOfficial", e.target.checked)} className="h-4 w-4" />{tr("En-tête officiel (Royaume du Maroc, ministère, académie)", "الرأسية الرسمية (المملكة المغربية، الوزارة، الأكاديمية)", "Official header (Kingdom of Morocco, ministry)")}</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={header.studentBox} onChange={(e) => setH("studentBox", e.target.checked)} className="h-4 w-4" />{tr("Cadre élève (nom, n°, note)", "إطار التلميذ (الاسم، الرقم، النقطة)", "Student box (name, number, mark)")}</label>
            </div>
            <label className={labelCls}>{tr("Consignes pour l'IA (facultatif)", "تعليمات للذكاء الاصطناعي (اختياري)", "Instructions for the AI (optional)")}
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={1000} placeholder={tr("ex. Insister sur les limites en l'infini ; pas de calculatrice.", "مثال: التركيز على النهايات عند اللانهاية.", "e.g. Focus on limits at infinity.")} className="rounded-md border bg-background px-3 py-2 text-sm text-foreground" />
            </label>
          </div>

          {invalid && <p className="text-xs text-muted-foreground">{invalid}</p>}
          <button type="button" onClick={generate} disabled={busy || !!invalid || redoing !== null} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{exercises ? tr("Générer un nouvel exam", "إنشاء امتحان جديد", "Generate a new exam") : tr("Générer l'exam", "إنشاء الامتحان", "Generate the exam")}
          </button>

          {busy && (
            <AiProgress className="py-4" elapsed={elapsed} finishing={finishing} expected={45 + 6 * specs.length}
              title={tr("Rédaction de l'exam…", "تحرير الامتحان…", "Writing the exam…")}
              lateLabel={tr("encore un instant", "لحظة من فضلك", "almost there")}
              stages={[
                { at: 0, label: tr("Lecture des cours choisis", "قراءة الدروس المختارة", "Reading the lessons") },
                { at: 20, label: tr(`Rédaction des ${specs.length} exercices`, `تحرير ${specs.length} تمارين`, `Writing ${specs.length} exercises`) },
                { at: 65, label: tr("Corrigés détaillés", "التصحيح المفصل", "Detailed solutions") },
                { at: 88, label: tr("Barème et mise en page", "سلم التنقيط والتنسيق", "Marking scheme and layout") },
              ]} />
          )}

          {exercises && score && !busy && (
            <div className="space-y-3 rounded-lg border bg-background p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">{tr("Exam prêt", "الامتحان جاهز", "Exam ready")} · {tr(`sur ${fmtPts(score.sum)}`, `على ${fmtPts(score.sum)}`, `out of ${fmtPts(score.sum)}`)}</p>
                <span className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => print(false)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 text-sm hover:bg-accent"><FileText className="h-4 w-4" />{tr("Énoncé", "الموضوع", "Paper")}</button>
                  <button type="button" onClick={() => print(true)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground"><FileText className="h-4 w-4" />{tr("Énoncé + corrigé", "الموضوع + التصحيح", "Paper + solutions")}</button>
                </span>
              </div>
              <ol className="divide-y rounded-lg border">
                {exercises.map((e, i) => (
                  <li key={i} className="space-y-1.5 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <b className="text-sm">{tr("Exercice", "التمرين", "Exercise")} {i + 1}</b>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{typeLabel(e.type)}</span>
                      <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{e.title}</span>
                      <span className="text-xs font-semibold">{fmtPts(score.exPts[i])} pts</span>
                      <button type="button" onClick={() => regenerate(i)} disabled={redoing !== null} className="inline-flex min-h-[32px] items-center gap-1 rounded-md border px-2 text-xs hover:bg-accent disabled:opacity-50">
                        {redoing === i ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}{tr("Régénérer", "إعادة التوليد", "Regenerate")}
                      </button>
                    </div>
                    {e.questions.length ? (
                      <ol className="list-decimal space-y-0.5 ps-5 text-xs text-muted-foreground">
                        {e.questions.slice(0, 3).map((q, j) => (
                          <li key={j}><MathText text={q.text.length > 160 ? `${q.text.slice(0, 160)}…` : q.text} /> <span className={q.difficulty === "hard" ? "text-rose-600" : q.difficulty === "medium" ? "text-amber-600" : "text-emerald-600"}>· {q.difficulty === "hard" ? tr("difficile", "صعب", "hard") : q.difficulty === "medium" ? tr("moyen", "متوسط", "medium") : tr("facile", "سهل", "easy")}</span></li>
                        ))}
                        {e.questions.length > 3 && <li className="list-none">+ {e.questions.length - 3} {tr("autres questions", "أسئلة أخرى", "more")}</li>}
                      </ol>
                    ) : (
                      <p className="text-xs text-destructive">{tr("Exercice vide : régénérez-le.", "تمرين فارغ: أعد توليده.", "Empty: regenerate it.")}</p>
                    )}
                  </li>
                ))}
              </ol>
              <div className="rounded-lg border">
                <button type="button" onClick={() => setEditScale((o) => !o)} aria-expanded={editScale} className="flex w-full items-center gap-2 p-3 text-start text-sm font-semibold">
                  <span className="flex-1">{tr("Barème et lignes de réponse", "سلم التنقيط وأسطر الإجابة", "Marking scheme and answer lines")}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs ${score.sum === header.total ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300" : "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300"}`}>{tr("Total", "المجموع", "Total")} {fmtPts(score.sum)} / {header.total}</span>
                  <ChevronDown className={`h-4 w-4 transition-transform ${editScale ? "rotate-180" : ""}`} />
                </button>
                {editScale && (
                  <div className="space-y-3 border-t p-3">
                    {score.sum !== header.total && <p className="text-xs text-rose-600">{tr(`La somme des points fait ${fmtPts(score.sum)} au lieu de ${header.total}. L'énoncé affichera ${fmtPts(score.sum)}.`, `مجموع النقط ${fmtPts(score.sum)} بدل ${header.total}.`, `Points add up to ${fmtPts(score.sum)} instead of ${header.total}.`)}</p>}
                    {exercises.map((e, i) => (
                      <div key={i} className="space-y-1">
                        <p className="text-xs font-semibold">{tr("Exercice", "التمرين", "Exercise")} {i + 1} · {typeLabel(e.type)} · {fmtPts(score.exPts[i])} pts</p>
                        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                          {e.questions.map((q, j) => (
                            <div key={j} className="flex items-center gap-2 rounded-md border px-2 py-1 text-xs">
                              <span className="w-6 font-semibold">{j + 1}.</span>
                              <span className={`flex-1 ${q.difficulty === "hard" ? "text-rose-600" : q.difficulty === "medium" ? "text-amber-600" : "text-emerald-600"}`}>{q.difficulty === "hard" ? tr("difficile", "صعب", "hard") : q.difficulty === "medium" ? tr("moyen", "متوسط", "medium") : tr("facile", "سهل", "easy")}</span>
                              <label className="flex items-center gap-1">{tr("pts", "ن", "pts")}
                                <input type="number" min={0} step={0.25} value={score.qPts[i][j]} onChange={(ev) => setQPoints(i, j, Math.max(0, Number(ev.target.value) || 0))} className="h-8 w-16 rounded border bg-background px-1 text-center" />
                              </label>
                              {e.type === "open" && layout.answerLines && (
                                <label className="flex items-center gap-1">{tr("lignes", "أسطر", "lines")}
                                  <input type="number" min={0} max={30} value={linesFor(i)[j]} onChange={(ev) => setQLines(i, j, Math.min(30, Math.max(0, Number(ev.target.value) || 0)))} className="h-8 w-12 rounded border bg-background px-1 text-center" />
                                </label>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                    <button type="button" onClick={resetScale} className="inline-flex min-h-[32px] items-center gap-1 rounded-md border px-2 text-xs hover:bg-accent"><RefreshCw className="h-3.5 w-3.5" />{tr("Barème automatique", "سلم تلقائي", "Automatic scheme")}</button>
                  </div>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">
                {tr("Rédigé par l'IA : relisez l'énoncé et le corrigé avant de le donner aux élèves. Les réglages de l'en-tête s'appliquent sans régénérer. Le sujet s'ouvre dans un nouvel onglet : choisissez « Enregistrer en PDF ».",
                  "محرر بالذكاء الاصطناعي: راجع الموضوع والتصحيح قبل توزيعه. يفتح الموضوع في نافذة جديدة: اختر « حفظ بصيغة PDF ».",
                  "Written by AI: review it before giving it to students. Opens in a new tab: choose “Save as PDF”.")}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
