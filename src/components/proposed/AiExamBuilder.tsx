"use client";
/**
 * « Créer un exam avec l'IA » (Exams proposés) : le professeur choisit un ou plusieurs cours,
 * le nombre d'exercices, puis pour chaque exercice le type (QCM, vrai ou faux, à rédiger) et le
 * nombre de questions faciles, moyennes et difficiles. L'IA rédige les exercices et leurs corrigés ;
 * l'en-tête (établissement, professeur, classe, durée…) et le barème sont réglés ici.
 * Exam modèle (facultatif) : un exam existant (PDF ou photos) est analysé pour pré-remplir les
 * exercices ; l'IA rédige alors des exercices semblables (mêmes questions, valeurs changées).
 * La génération tourne sur le serveur (table ai_exam_jobs) : l'avancement reste visible après un
 * rafraîchissement, dans un autre onglet ou sur un autre appareil, et chaque sujet généré est gardé
 * dans l'historique de la classe.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, FilePenLine, FileText, FolderOpen, History, ImageIcon, Loader2, Minus, Plus, RefreshCw, ScanSearch, Sparkles, Trash2, Upload, X } from "lucide-react";
import { Link } from "@/lib/router";
import { cn } from "@/lib/utils";
import { Field, Section, Segmented, Tag, btn, inputCls, textareaCls } from "@/components/page/PageKit";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";
import { accessStore, useAccess } from "@/contexts/AccessContext";
import { MathText } from "@/components/math/MathContent";
import { AiProgress, useElapsed } from "@/components/ai/AiProgress";
import { aiErrorMessage } from "@/lib/teacherAi";
import { deleteAiJob, fetchAiJobPayload, useAiJob, waitMessage, type AiJob } from "@/lib/aiJobs";
import { currentSchoolYear } from "@/lib/proposed/examGen";
import { LEVELS, SUBJECTS, type LevelKey, type SubjectKey } from "@/lib/proposed/catalog";
import type { NumberedChapter } from "@/lib/proposed/order";
import {
  cleanModelInfo, defaultLines, examModelStep, deleteExamJob, fetchExamJob, fetchPdfBase64, finalScore, fitToSpec, generateAiExam, listExamJobs, minTotal, openAiExam,
  readModelFile, rescalePoints, resumeExamJob, saveExamJob, startExamJob,
  type AiExSpec, type AiExType, type AiExercise, type ExamHeader, type ExamJob, type ExamJobSetup, type ExamLang, type ExamModelInfo, type ModelFile,
} from "@/lib/proposed/aiExam";

interface Props {
  level: LevelKey | "";
  subject: SubjectKey | "";
  chapters: NumberedChapter[];
  teacher?: string | null;
  school?: string | null;
  roomName?: string;
  /** classe : l'historique des sujets générés lui est rattaché */
  roomId?: string;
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

interface Saved { chapters: string[]; specs: AiExSpec[]; lang: ExamLang; exercises: AiExercise[]; custom?: (number[] | null)[]; lines?: (number[] | null)[]; jobId?: string; savedAt?: number }
type Layout = { pages: number; answerLines: boolean };

function load<T>(k: string): T | null { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } }
function save(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage plein */ } }

export function AiExamBuilder({ level, subject, chapters, teacher, school, roomName, roomId }: Props) {
  const canGrade = useAccess().can("gradebook.manage");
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
  const [finishing, setFinishing] = useState(false);
  const [redoing, setRedoing] = useState<number | null>(null);
  // Exam modèle (non mémorisé : fichiers trop lourds pour le stockage du navigateur)
  const [modelFiles, setModelFiles] = useState<ModelFile[]>([]);
  const [modelInfo, setModelInfo] = useState<ExamModelInfo | null>(null);
  const elapsed = useElapsed(startedAt);
  // génération suivie sur le serveur, sujet affiché (pour enregistrer les retouches) et historique de la classe
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<ExamJob | null>(null);
  const [active, setActive] = useState<{ id: string; setup: ExamJobSetup } | null>(null);
  const [history, setHistory] = useState<ExamJob[]>([]);
  const [showAll, setShowAll] = useState(false);
  const scope = `${level}:${subject}`;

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
    setActive(null); setJobId(null); setJob(null); setStartedAt(null);
    setModelFiles([]); setModelInfo(null);
    if (!level || !subject) { setHistory([]); return; }
    // côté serveur : une génération en cours (lancée ici ou sur un autre appareil) ou un sujet plus récent
    let gone = false;
    listExamJobs({ roomId, scope }).then((list) => {
      if (gone) return;
      setHistory(list);
      const last = list[0];
      if (!last || Date.now() - Date.parse(last.created_at) > 6 * 3600 * 1000) {
        if (s?.jobId) { const j = list.find((x) => x.id === s.jobId); if (j?.setup) setActive({ id: j.id, setup: j.setup }); }
        return;
      }
      if (last.status === "running" || last.status === "waiting") attachJob(last);
      else if (last.status === "done" && (last.id === s?.jobId || Date.parse(last.finished_at || last.updated_at) > (s?.savedAt || 0))) applyJob(last, false);
      else if (s?.jobId) { const j = list.find((x) => x.id === s.jobId); if (j?.setup) setActive({ id: j.id, setup: j.setup }); }
    }).catch(() => undefined);
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, subject, roomId]);

  const pickedChapters = useMemo(() => chapters.filter((c) => picked.includes(c.id)), [chapters, picked]);
  const chapterTitles = pickedChapters.map((c) => c.title);
  const examChapters = pickedChapters.length ? pickedChapters.map((c) => (lang === "ar" ? `الدرس ${c.num} : ${c.title}` : `Ch. ${c.num} · ${c.title}`)) : modelInfo?.chapters || [];
  const totalQuestions = specs.reduce((a, s) => a + s.easy + s.medium + s.hard, 0);
  const score = useMemo(() => (exercises ? finalScore(exercises, specs, header.total, custom) : null), [exercises, specs, header.total, custom]);
  const linesFor = (i: number) => (exercises && exercises[i]?.type === "open" ? (lines[i] && lines[i]!.length === exercises[i].questions.length ? lines[i]! : exercises[i].questions.map(defaultLines)) : []);
  const persist = (next: Partial<Saved>) => {
    const v = { chapters: picked, specs, lang, exercises: exercises || [], custom, lines, ...next, jobId: active?.id, savedAt: Date.now() } satisfies Saved;
    save(LAST_KEY(level, subject), v);
    // retouches (barème, lignes, exercice régénéré) gardées avec le sujet dans l'historique
    if (active) {
      const setup = { ...active.setup, custom: v.custom || [], lines: v.lines || [] };
      setActive({ id: active.id, setup });
      void saveExamJob(active.id, { setup, exercises: v.exercises }).catch(() => undefined);
    }
  };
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

  // ---------- génération suivie sur le serveur ----------
  const refreshHistory = () => { if (level && subject) void listExamJobs({ roomId, scope }).then(setHistory).catch(() => undefined); };
  const attachJob = (j: ExamJob) => {
    setJob(j); setJobId(j.id); setFinishing(false);
    setStartedAt(Math.min(Date.now(), Date.parse(j.created_at) || Date.now()));
  };
  /** affiche un sujet généré (fin de génération, autre appareil ou historique) avec ses réglages */
  const applyJob = (j: ExamJob, announce: boolean) => {
    const st = j.setup;
    if (!st?.specs?.length) return;
    const list: AiExercise[] = st.specs.map((sp, i) => fitToSpec(j.exercises?.[i] || { type: sp.type, title: "", intro: "", questions: [] }, sp));
    const c = st.custom || [];
    const l = st.lines || [];
    setPicked(st.chapters || []); setSpecs(st.specs); setLang(st.lang); setNotes(st.notes || "");
    if (st.kind === "ds" || st.kind === "dm" || st.kind === "cc") setHeader((h) => ({ ...h, kind: st.kind as ExamHeader["kind"], number: st.number || h.number }));
    setExercises(list); setCustom(c); setLines(l); setActive({ id: j.id, setup: st });
    save(LAST_KEY(level, subject), { chapters: st.chapters || [], specs: st.specs, lang: st.lang, exercises: list, custom: c, lines: l, jobId: j.id, savedAt: Date.now() } satisfies Saved);
    const empty = list.filter((e) => !e.questions.length).length;
    if (announce && empty) toast.warning(tr(
      `${empty} exercice(s) n'ont pas pu être créés (${aiErrorMessage(j.error || "AI_ERROR", tr)}) Les autres sont gardés : utilisez « Régénérer » sur la ligne vide.`,
      `تعذر إنشاء ${empty} تمرين. الباقي محفوظ: استعمل «إعادة التوليد» على السطر الفارغ.`,
      `${empty} exercise(s) could not be created. The others are kept: use Regenerate on the empty row.`,
    ), { duration: 10000 });
  };
  const finishJob = (j: ExamJob) => {
    setFinishing(true);
    if (j.exercises?.some(Boolean)) applyJob(j, true);
    else toast.error(aiErrorMessage(j.error || "AI_ERROR", tr));
    setJobId(null); setJob(null); setStartedAt(null);
    refreshHistory();
  };
  // Lecture de l'avancement toutes les 2 s ; après la limite par minute de l'IA, la reprise est
  // demandée au serveur (une seule reprise est faite, même si plusieurs onglets la demandent).
  useEffect(() => {
    if (!jobId) return;
    let stop = false;
    let resuming = false;
    const tick = async () => {
      if (stop) return;
      const j = await fetchExamJob(jobId).catch(() => null);
      if (stop || !j) return;
      if (j.status === "done" || j.status === "failed") { stop = true; finishJob(j); return; }
      setJob(j);
      const due = j.status === "waiting" && (!j.retry_at || Date.parse(j.retry_at) <= Date.now());
      const stale = j.status === "running" && Date.now() - Date.parse(j.updated_at) > 175_000;
      if ((due || stale) && !resuming) {
        resuming = true;
        void resumeExamJob(j.id).catch(() => undefined).finally(() => { resuming = false; });
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 2000);
    return () => { stop = true; window.clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  const openFromHistory = (j: ExamJob) => {
    if (busy) return;
    applyJob(j, false);
    toast.success(tr("Sujet rouvert : il est affiché plus bas.", "تم فتح الموضوع أسفله.", "Paper reopened below."));
    window.setTimeout(() => document.getElementById("ai-exam-result")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  const removeFromHistory = async (j: ExamJob) => {
    if (!window.confirm(tr("Supprimer ce sujet de l'historique ?", "حذف هذا الموضوع من السجل؟", "Delete this paper from the history?"))) return;
    if (!(await deleteExamJob(j.id))) { toast.error(tr("Suppression impossible.", "تعذر الحذف.", "Could not delete.")); return; }
    setHistory((h) => h.filter((x) => x.id !== j.id));
    if (active?.id === j.id) setActive(null);
  };

  const setH = <K extends keyof ExamHeader>(k: K, v: ExamHeader[K]) => setHeader((h) => ({ ...h, [k]: v }));
  const setSpec = (i: number, patch: Partial<AiExSpec>) => setSpecs((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setCount = (n: number) => setSpecs((s) => {
    const k = Math.min(MAX_EX, Math.max(1, n));
    if (k <= s.length) return s.slice(0, k);
    return [...s, ...Array.from({ length: k - s.length }, () => ({ type: "open" as AiExType, easy: 1, medium: 2, hard: 1, chapters: [], model: null }))];
  });
  const addExercise = (type: AiExType) => setSpecs((s) => (s.length >= MAX_EX ? s : [...s, type === "open" ? { type, easy: 1, medium: 2, hard: 1, chapters: [], model: null } : { type, easy: 2, medium: 2, hard: 0, chapters: [], model: null }]));
  const toggleChapter = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const hasModel = modelFiles.length > 0;
  const invalid = !picked.length && !hasModel ? tr("Choisissez au moins un cours, ou donnez un exam modèle.", "اختر درسا واحدا على الأقل أو أضف امتحانا نموذجيا.", "Pick at least one lesson, or give a model exam.")
    : hasModel && !modelInfo ? tr("Analysez l'exam modèle avant de générer.", "حلل الامتحان النموذجي قبل التوليد.", "Analyse the model exam first.")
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
    // avec un modèle, les résumés de cours ne sont pas envoyés (le modèle suffit et la requête reste légère)
    notes, docs: hasModel ? [] : await courseDocs(), only, model: hasModel ? modelFiles : undefined,
  });

  // ---------- exam modèle ----------
  /**
   * Chaque exercice reprend un exercice du modèle de même type (QCM ↔ QCM, à rédiger ↔ à rédiger).
   * Un choix encore valable est gardé ; sinon on prend le premier exercice de ce type pas encore
   * repris (puis on recommence la liste) ; s'il n'y en a aucun, c'est un nouvel exercice.
   */
  useEffect(() => {
    if (!modelInfo) return;
    const used = new Map<number, number>();
    const fixed = specs.map((s) => {
      const ok = s.model != null && modelInfo.exercises[s.model]?.type === s.type;
      const same = modelInfo.exercises.map((e, k) => (e.type === s.type ? k : -1)).filter((k) => k >= 0);
      let m: number | null = ok ? s.model! : null;
      if (!ok && same.length) m = [...same].sort((a, b) => (used.get(a) || 0) - (used.get(b) || 0) || a - b)[0];
      if (m !== null) used.set(m, (used.get(m) || 0) + 1);
      return m === (s.model ?? null) ? s : { ...s, model: m };
    });
    if (fixed.some((x, i) => x !== specs[i])) setSpecs(fixed);
  }, [specs, modelInfo]);

  const addModelFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    const room = 4 - modelFiles.length;
    if (room <= 0) { toast.error(tr("4 fichiers au plus.", "4 ملفات على الأكثر.", "4 files at most.")); return; }
    const out: ModelFile[] = [];
    for (const f of Array.from(list).slice(0, room)) {
      try { out.push(await readModelFile(f)); }
      catch (e: any) {
        toast.error(String(e?.message) === "MODEL_TOO_LARGE"
          ? tr(`« ${f.name} » dépasse 4 Mo. Envoyez des photos des pages à la place.`, `« ${f.name} » يتجاوز 4 م.ب. أرسل صور الصفحات بدلا منه.`, `"${f.name}" is over 4 MB. Send photos of the pages instead.`)
          : tr(`« ${f.name} » n'est ni un PDF ni une photo.`, `« ${f.name} » ليس PDF ولا صورة.`, `"${f.name}" is not a PDF or a photo.`));
      }
    }
    const pdf = [...modelFiles, ...out].find((m) => m.mime === "application/pdf");
    const next = pdf ? [pdf] : [...modelFiles, ...out];
    if (pdf && modelFiles.length + out.length > 1) toast.info(tr("Un PDF ou des photos : seul le PDF est gardé.", "PDF أو صور: تم الاحتفاظ بملف PDF فقط.", "A PDF or photos: only the PDF is kept."));
    if (next.reduce((a, m) => a + m.data.length, 0) > 9_000_000) { toast.error(tr("Fichiers trop lourds (6 Mo au plus en tout).", "الملفات ثقيلة جدا.", "Files too large (6 MB max in total).")); return; }
    setModelFiles(next); setModelInfo(null); forgetModel();
  };
  const removeModel = (k?: number) => {
    const next = k === undefined ? [] : modelFiles.filter((_, j) => j !== k);
    setModelFiles(next); setModelInfo(null); forgetModel();
    if (!next.length) setSpecs((s) => s.map((x) => ({ ...x, model: null })));
  };
  // Analyse du modèle : tâche suivie sur le serveur (même avancement après un changement de page,
  // un rafraîchissement ou sur un autre appareil). Le fichier est gardé avec la tâche, si bien que
  // le modèle analysé est retrouvé tel quel au retour sur la page.
  const applyModel = async (j: AiJob<{ model: ExamModelInfo }, { names: string[] }>, restored: boolean) => {
    const r = j.results?.[0];
    if (!r?.ok) { if (!restored) toast.error(aiErrorMessage(r?.error || j.error || "AI_ERROR", tr)); return; }
    const info = cleanModelInfo(r.data?.model);
    if (!info.exercises.length) {
      if (!restored) toast.error(tr("Aucun exercice trouvé dans ce fichier. Vérifiez qu'il s'agit bien d'un exam lisible.", "لم يتم العثور على أي تمرين في هذا الملف.", "No exercise found in this file."));
      return;
    }
    const payload = await fetchAiJobPayload(j.id).catch(() => null);
    const files: ModelFile[] = (payload?.steps?.[0]?.model || []).map((m: { mime: string; data: string }, k: number) => ({ name: j.meta?.names?.[k] || `page-${k + 1}`, mime: m.mime, data: m.data }));
    if (files.length) setModelFiles(files);
    setModelInfo(info);
    modelJobId.current = j.id;
    if (restored) return;
    // le tableau des exercices reprend le modèle ; le professeur peut ensuite tout modifier
    setSpecs(info.exercises.map((e, i) => ({ type: e.type, easy: e.easy, medium: e.medium, hard: e.hard, chapters: [], points: null, model: i })));
    toast.success(tr(`${info.exercises.length} exercice(s) repris du modèle. Ajustez le nombre de questions ou le type si besoin.`, `تم استخراج ${info.exercises.length} تمرين من النموذج.`, `${info.exercises.length} exercise(s) taken from the model.`));
  };
  const modelJob = useAiJob<{ model: ExamModelInfo }, { names: string[] }>("exam_model", level && subject ? scope : "", {
    onFinish: (j, restored) => void applyModel(j, restored), restoreDone: "always", maxAgeMs: 24 * 3600 * 1000,
  });
  const modelJobId = useRef<string | null>(null);
  const modelBusy = modelJob.busy;
  const modelElapsed = useElapsed(modelJob.startedAt);
  /** un nouveau modèle remplace l'ancien : l'ancienne analyse n'est plus proposée au retour */
  const forgetModel = () => { if (modelJobId.current) { void deleteAiJob(modelJobId.current).catch(() => undefined); modelJobId.current = null; } };
  const analyzeModel = async () => {
    if (!hasModel || modelBusy || busy) return;
    if (!accessStore.guard("ai.exam_generator")) return;
    forgetModel();
    try {
      await modelJob.start([examModelStep(modelFiles, lang, levelOf(lang), subjectOf(lang))], { meta: { names: modelFiles.map((m) => m.name) }, keepPayload: true });
    } catch (e: any) {
      toast.error(aiErrorMessage(String(e?.message || ""), tr));
    }
  };

  const generate = async () => {
    if (busy || invalid) return;
    if (!accessStore.guard("ai.exam_generator")) return;
    setStartedAt(Date.now()); setFinishing(false); setJob(null);
    try {
      const req = await request();
      const setup: ExamJobSetup = {
        chapters: picked, chapterTitles: examChapters, specs, lang, notes, kind: header.kind, number: header.number,
        modelTitle: modelInfo ? modelInfo.title || tr("Exam modèle", "الامتحان النموذجي", "Model exam") : null, modelChapters: modelInfo?.chapters || [],
      };
      // La génération continue sur le serveur ; l'avancement est lu dans la table (voir l'effet plus haut)
      const id = await startExamJob(req, { scope, roomId, setup });
      setJobId(id);
      refreshHistory();
    } catch (e: any) {
      toast.error(aiErrorMessage(String(e?.message || ""), tr));
      setStartedAt(null);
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
  /** types d'exercices demandés dans les consignes pour l'IA mais absents du tableau */
  const notesMissing = (() => {
    const n = notes.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const asked: AiExType[] = [];
    if (/vrai\s*(ou|\/|-)?\s*faux|true\s*(or|\/)\s*false|صحيح\s*(أو|ام|أم|\/)?\s*خطأ/.test(n)) asked.push("tf");
    if (/\bqcm\b|choix multiples?|multiple choice|اختيار من متعدد/.test(n)) asked.push("qcm");
    return asked.filter((t) => !specs.some((x) => x.type === t));
  })();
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
  // avancement réel : exercices déjà rédigés par le serveur (rédigés en parallèle, 4 à la fois)
  const jobTotal = job?.total || specs.length;
  const jobReady = job ? (job.exercises || []).filter(Boolean).length : 0;
  const jobPct = (() => {
    const time = 95 * (1 - Math.exp((-2.3 * elapsed) / (45 + 6 * jobTotal)));
    const inFlight = Math.min(4, jobTotal - jobReady);
    return Math.max((95 * jobReady) / jobTotal, Math.min(time, (95 * (jobReady + 0.85 * inFlight)) / jobTotal));
  })();
  const jobWait = job?.status === "waiting" && job.retry_at ? Math.max(0, Math.ceil((Date.parse(job.retry_at) - Date.now()) / 1000)) : null;
  const jobNote = jobWait === null ? null : jobWait > 0
    ? tr(`Limite de demandes automatiques atteinte (offre gratuite). Reprise automatique dans ${jobWait} s : ${jobReady} exercice(s) sur ${jobTotal} déjà prêts.`,
      `تم بلوغ حد الطلبات. استئناف تلقائي بعد ${jobWait} ث : ${jobReady} من ${jobTotal} تمارين جاهزة.`,
      `Automatic request limit reached. Resuming in ${jobWait} s: ${jobReady} of ${jobTotal} exercises ready.`)
    : tr("Reprise en cours…", "جار الاستئناف…", "Resuming…");
  const statusOf = (j: ExamJob) => {
    const got = (j.exercises || []).filter(Boolean).length;
    if (j.status === "running" || j.status === "waiting") return { label: tr("En cours", "جار", "In progress"), cls: "bg-violet-100 text-violet-800" };
    if (j.status === "failed" || !got) return { label: tr("Échec", "فشل", "Failed"), cls: "bg-rose-100 text-rose-800" };
    if (got < j.total) return { label: tr(`${got} sur ${j.total} exercices`, `${got} من ${j.total}`, `${got} of ${j.total} exercises`), cls: "bg-amber-100 text-amber-900" };
    return { label: tr("Terminé", "منجز", "Done"), cls: "bg-emerald-100 text-emerald-800" };
  };
  const fmtDate = (iso: string) => new Date(iso).toLocaleString(language === "ar" ? "ar-MA" : language === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const counts = specs.reduce((a, s) => ({ easy: a.easy + s.easy, medium: a.medium + s.medium, hard: a.hard + s.hard }), { easy: 0, medium: 0, hard: 0 });

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_288px]">
        <div className="min-w-0 space-y-4">
          {/* 1. Exam modèle */}
          <Section index={1} title={tr("Exam modèle (facultatif)", "امتحان نموذجي (اختياري)", "Model exam (optional)")}
            description={tr("Donnez un exam existant, en PDF ou en photos. Le système reprend ses exercices et ses questions, mais change les fonctions, les valeurs et les paramètres. Vous pouvez ensuite changer le nombre d'exercices, de questions et leur type.",
              "أضف امتحانا موجودا (PDF أو صور). يعيد النظام نفس التمارين والأسئلة مع تغيير الدوال والقيم والمعاملات.",
              "Give an existing exam (PDF or photos). The system keeps its exercises and questions but changes the functions, values and parameters.")}
            actions={hasModel && <button type="button" onClick={() => removeModel()} className={btn.ghost} disabled={modelBusy}>{tr("Retirer", "إزالة", "Remove")}</button>}>
            <div className="space-y-3">
              {modelFiles.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {modelFiles.map((m, k) => (
                    <li key={k} className="inline-flex max-w-full items-center gap-2 rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs">
                      {m.mime === "application/pdf" ? <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /> : <ImageIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                      <span className="max-w-[14rem] truncate">{m.name}</span>
                      <button type="button" onClick={() => removeModel(k)} disabled={modelBusy} aria-label={tr("Retirer le fichier", "إزالة الملف", "Remove file")} className="text-muted-foreground hover:text-destructive"><X className="h-3.5 w-3.5" /></button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {(modelFiles.length === 0 || (modelFiles.length < 4 && modelFiles[0].mime !== "application/pdf")) && (
                  <label className={cn(btn.secondary, "cursor-pointer gap-1.5", modelBusy && "pointer-events-none opacity-50")}>
                    <Upload className="h-4 w-4" />
                    {modelFiles.length ? tr("Ajouter une page", "إضافة صفحة", "Add a page") : tr("Choisir un PDF ou des photos", "اختيار PDF أو صور", "Choose a PDF or photos")}
                    <input type="file" accept="application/pdf,image/*" multiple className="sr-only" onChange={(e) => { void addModelFiles(e.target.files); e.target.value = ""; }} />
                  </label>
                )}
                {hasModel && (
                  <button type="button" onClick={() => void analyzeModel()} disabled={modelBusy || busy} className={cn(modelInfo ? btn.secondary : btn.primary, "gap-1.5")}>
                    {modelBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanSearch className="h-4 w-4" />}
                    {modelInfo ? tr("Analyser à nouveau", "تحليل من جديد", "Analyse again") : tr("Analyser le modèle", "تحليل النموذج", "Analyse the model")}
                  </button>
                )}
                {!hasModel && <span className="text-xs text-muted-foreground">{tr("Un PDF (4 Mo au plus) ou jusqu'à 4 photos des pages.", "ملف PDF (4 م.ب على الأكثر) أو حتى 4 صور.", "One PDF (4 MB max) or up to 4 page photos.")}</span>}
              </div>
              {modelBusy && (
                <div className="rounded-md border bg-muted/20 p-3" role="status">
                  <AiProgress compact elapsed={modelElapsed} finishing={false} expected={25}
                    title={tr("Analyse du modèle", "تحليل النموذج", "Analysing the model")}
                    lateLabel={tr("encore un instant", "لحظة من فضلك", "almost there")}
                    stages={[
                      { at: 0, label: tr("Lecture du fichier", "قراءة الملف", "Reading the file") },
                      { at: 30, label: tr("Repérage des exercices", "تحديد التمارين", "Finding the exercises") },
                      { at: 65, label: tr("Types et nombre de questions", "الأنواع وعدد الأسئلة", "Types and number of questions") },
                    ]}
                    note={waitMessage(modelJob.waitLeft, tr) || tr("Vous pouvez changer de page : l'analyse continue et vous la retrouverez ici.", "يمكنك تغيير الصفحة: يستمر التحليل وستجده هنا.", "You can leave the page: the analysis continues and will be here when you come back.")} />
                </div>
              )}
              {modelInfo && (
                <div className="rounded-md border bg-muted/30">
                  <p className="border-b px-3 py-2 text-xs font-medium">
                    {modelInfo.title || tr("Exam modèle", "الامتحان النموذجي", "Model exam")}
                    <span className="font-normal text-muted-foreground"> · {tr(`${modelInfo.exercises.length} exercice(s)`, `${modelInfo.exercises.length} تمارين`, `${modelInfo.exercises.length} exercise(s)`)}{modelInfo.chapters.length ? ` · ${modelInfo.chapters.join(", ")}` : ""}</span>
                  </p>
                  <ol className="divide-y text-xs">
                    {modelInfo.exercises.map((e, k) => (
                      <li key={k} className="flex gap-3 px-3 py-2">
                        <span className="w-12 shrink-0 font-semibold">{tr("Ex.", "ت", "Ex.")} {k + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="font-medium">{e.title}</span>
                          <span className="text-muted-foreground"> · {typeLabel(e.type)} · {e.easy + e.medium + e.hard} {tr("questions", "أسئلة", "questions")}</span>
                          {e.summary && <span className="mt-0.5 block text-muted-foreground">{e.summary}</span>}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </Section>

          {/* 2. Cours */}
          <Section index={2} title={tr("Cours évalués", "الدروس المعنية", "Lessons covered")}
            description={hasModel ? tr("Facultatif avec un exam modèle : les chapitres cochés précisent le programme à respecter.", "اختياري مع امتحان نموذجي.", "Optional with a model exam.") : tr("Un ou plusieurs chapitres. La génération s'appuie sur le résumé de cours de chaque chapitre.", "درس أو أكثر. يعتمد التوليد على ملخص كل درس.", "One or more chapters.")}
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
          <Section index={3} title={tr("Exercices", "التمارين", "Exercises")}
            description={tr("Le sujet contient exactement les exercices de ce tableau : leur nombre, leur type et le nombre de questions par niveau de difficulté. Les consignes précisent le contenu, pas le nombre d'exercices.",
              "يحتوي الموضوع بالضبط على تمارين هذا الجدول: عددها ونوعها وعدد الأسئلة حسب الصعوبة.",
              "The paper contains exactly the exercises in this table: their number, type and questions per difficulty. Your instructions shape the content, not the number of exercises.")}
            actions={<Counter value={specs.length} min={1} max={MAX_EX} onChange={setCount} label={tr("Nombre d'exercices", "عدد التمارين", "Number of exercises")} />}
            bodyClassName="p-0">
            <ol className="divide-y">
              {specs.map((s, i) => {
                const n = s.easy + s.medium + s.hard;
                return (
                  <li key={i} className="space-y-3 px-4 py-4">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <div className="me-auto min-w-[5.5rem]">
                        <p className="text-sm font-semibold">{tr("Exercice", "التمرين", "Exercise")} {i + 1}</p>
                        <p className={cn("text-[11px]", n < 1 || n > MAX_Q ? "text-destructive" : "text-muted-foreground")}>{n} {tr("questions", "أسئلة", "questions")}</p>
                      </div>
                      <Segmented size="sm" value={s.type} options={TYPES} onChange={(v) => setSpec(i, { type: v })} ariaLabel={tr("Type", "النوع", "Type")} className="order-last w-full sm:order-none sm:w-auto [&>button]:flex-1 sm:[&>button]:flex-none" />
                      <button type="button" disabled={specs.length <= 1} onClick={() => setSpecs((x) => x.filter((_, j) => j !== i))} aria-label={tr("Supprimer l'exercice", "حذف التمرين", "Remove exercise")} className={cn(btn.icon, "hover:text-destructive")}><Trash2 className="h-4 w-4" /></button>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Counter value={s.easy} min={0} max={MAX_Q} onChange={(v) => setSpec(i, { easy: v })} label={tr("Faciles", "سهلة", "Easy")} tone="easy" />
                      <Counter value={s.medium} min={0} max={MAX_Q} onChange={(v) => setSpec(i, { medium: v })} label={tr("Moyennes", "متوسطة", "Medium")} tone="medium" />
                      <Counter value={s.hard} min={0} max={MAX_Q} onChange={(v) => setSpec(i, { hard: v })} label={tr("Difficiles", "صعبة", "Hard")} tone="hard" />
                      <label className="flex min-w-0 flex-col gap-1">
                        <span className="text-[11px] text-muted-foreground">{tr("Points", "النقط", "Points")}</span>
                        <input type="number" min={0.5} step={0.5} value={s.points ?? ""} placeholder={tr("auto", "تلقائي", "auto")} aria-label={tr("Points de l'exercice", "نقط التمرين", "Exercise points")}
                          onChange={(e) => setSpec(i, { points: e.target.value ? Math.max(0, Number(e.target.value)) : null })} className={cn(inputCls, "h-8 w-full text-center")} />
                      </label>
                    </div>
                    {modelInfo && (
                      <div className="flex flex-wrap items-center gap-2 border-t border-dashed pt-3 text-xs">
                        <span className="text-muted-foreground">{tr("D'après le modèle :", "حسب النموذج:", "From the model:")}</span>
                        <select value={s.model ?? -1} onChange={(e) => setSpec(i, { model: Number(e.target.value) < 0 ? null : Number(e.target.value) })}
                          className="h-7 rounded border border-input bg-background px-2 text-xs" aria-label={tr("Exercice du modèle repris", "تمرين النموذج", "Model exercise")}>
                          {modelInfo.exercises.map((e, k) => (e.type === s.type ? <option key={k} value={k}>{tr("Ex.", "ت", "Ex.")} {k + 1} · {e.title.slice(0, 40)}</option> : null))}
                          <option value={-1}>{tr("Nouvel exercice (même style)", "تمرين جديد", "New exercise (same style)")}</option>
                        </select>
                        {(() => {
                          const inModel = modelInfo.exercises.filter((e) => e.type === s.type).length;
                          const asked = specs.filter((x) => x.type === s.type).length;
                          if (!inModel) return <span className="text-muted-foreground">{tr(`le modèle n'a pas d'exercice de ce type : un nouveau sera écrit dans le même style`, "لا يوجد تمرين من هذا النوع في النموذج", "no exercise of this type in the model")}</span>;
                          if (asked < inModel) return <span className="text-amber-700">{tr(`le modèle a ${inModel} exercices de ce type : choisissez celui à reprendre`, `في النموذج ${inModel} تمارين من هذا النوع: اختر التمرين`, `the model has ${inModel} exercises of this type: pick one`)}</span>;
                          const m = s.model != null ? modelInfo.exercises[s.model] : null;
                          if (m && s.easy + s.medium + s.hard !== m.easy + m.medium + m.hard) return <span className="text-muted-foreground">{tr(`${m.easy + m.medium + m.hard} questions dans le modèle : le nombre sera ajusté`, "تعديل عدد الأسئلة", "the number of questions will be adjusted")}</span>;
                          return null;
                        })()}
                      </div>
                    )}
                    {pickedChapters.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-dashed pt-3">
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
            <div className="flex flex-wrap items-center gap-2 border-t bg-muted/20 px-4 py-3">
              <span className="me-1 text-xs text-muted-foreground">{tr("Ajouter un exercice :", "إضافة تمرين:", "Add an exercise:")}</span>
              {TYPES.map((t) => (
                <button key={t.value} type="button" onClick={() => addExercise(t.value)} disabled={specs.length >= MAX_EX} className={cn(btn.secondary, "h-8 gap-1 px-2.5 text-xs")}>
                  <Plus className="h-3.5 w-3.5" />{t.label}
                </button>
              ))}
              {specs.length >= MAX_EX && <span className="text-xs text-muted-foreground">{tr(`${MAX_EX} exercices au plus.`, `${MAX_EX} تمارين على الأكثر.`, `${MAX_EX} exercises at most.`)}</span>}
            </div>
          </Section>

          {/* 3. En-tête */}
          <Section index={4} title={tr("En-tête du sujet", "رأس الموضوع", "Paper header")}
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
          <Section index={5} title={tr("Mise en page", "التنسيق", "Layout")}>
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
              <Field label={tr("Consignes pour la génération (facultatif)", "تعليمات للتوليد (اختياري)", "Instructions for the generation (optional)")}>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={1000} placeholder={tr("Ex. : insister sur les limites en l'infini.", "مثال: التركيز على النهايات عند اللانهاية.", "e.g. focus on limits at infinity.")} className={textareaCls} />
              </Field>
              {notesMissing.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status">
                  <span className="min-w-0 flex-1">{tr(
                    `Vos consignes parlent d'un exercice ${notesMissing.map(typeLabel).join(" et ")}, mais le tableau des exercices n'en contient pas : seuls les exercices du tableau sont générés.`,
                    `تعليماتك تذكر تمرين ${notesMissing.map(typeLabel).join(" و ")} غير موجود في جدول التمارين.`,
                    `Your instructions mention a ${notesMissing.map(typeLabel).join(" and ")} exercise, but the exercise table has none: only the exercises in the table are generated.`)}</span>
                  {notesMissing.map((t) => (
                    <button key={t} type="button" onClick={() => addExercise(t)} disabled={specs.length >= MAX_EX} className={cn(btn.secondary, "h-7 gap-1 px-2 text-xs")}><Plus className="h-3.5 w-3.5" />{typeLabel(t)}</button>
                  ))}
                </div>
              )}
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
          <AiProgress className="py-6" elapsed={elapsed} finishing={finishing} expected={45 + 6 * jobTotal} pct={jobPct}
            title={tr("Rédaction du sujet", "تحرير الموضوع", "Writing the paper")}
            lateLabel={tr("encore un instant", "لحظة من فضلك", "almost there")}
            stages={[
              { at: 0, label: tr("Préparation : cours, modèle et consignes", "التحضير: الدروس والنموذج والتعليمات", "Preparing: lessons, model and instructions") },
              { at: 6, label: tr(`Rédaction des exercices et des corrigés : ${jobReady} sur ${jobTotal} prêts`, `تحرير التمارين والتصحيح: ${jobReady} من ${jobTotal} جاهزة`, `Writing exercises and solutions: ${jobReady} of ${jobTotal} ready`) },
              { at: 97, label: tr("Barème et mise en page", "سلم التنقيط والتنسيق", "Marking scheme and layout") },
            ]}
            note={tr("La génération continue sur le serveur : vous pouvez changer d'onglet, rafraîchir la page ou ouvrir l'application sur un autre appareil.", "يستمر التوليد على الخادم: يمكنك تغيير التبويب أو تحديث الصفحة أو فتح التطبيق على جهاز آخر.", "Generation continues on the server: you can switch tabs, refresh or open the app on another device.")} />
          {jobNote && <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status">{jobNote}</p>}
        </div>
      )}

      {exercises && score && !busy && (
        <div id="ai-exam-result" className="scroll-mt-20"><Section title={tr("Sujet généré", "الموضوع المنجز", "Generated paper")}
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
        </Section></div>
      )}

      {history.length > 0 && (
        <Section title={tr("Historique des sujets générés", "سجل المواضيع المنجزة", "Generated papers history")}
          description={roomName ? tr(`Chaque génération pour ${roomName} est gardée, avec sa date, ses cours et ses exercices. Ouvrez un sujet pour le relire, l'imprimer ou le retoucher.`, `يتم حفظ كل موضوع منجز لـ ${roomName} مع تاريخه ودروسه وتمارينه.`, `Every paper generated for ${roomName} is kept with its date, lessons and exercises.`)
            : tr("Chaque génération est gardée, avec sa date, ses cours et ses exercices.", "يتم حفظ كل موضوع منجز مع تاريخه ودروسه وتمارينه.", "Every generated paper is kept with its date, lessons and exercises.")}
          actions={<History className="h-4 w-4 text-muted-foreground" />}
          bodyClassName="p-0">
          <ul className="divide-y">
            {(showAll ? history : history.slice(0, 6)).map((j) => {
              const st = statusOf(j);
              const sp = j.setup?.specs || [];
              const types = (["qcm", "tf", "open"] as AiExType[]).map((t) => ({ t, n: sp.filter((x) => x.type === t).length })).filter((x) => x.n);
              const q = sp.reduce((a, x) => a + x.easy + x.medium + x.hard, 0);
              const topics = j.setup?.chapterTitles?.length ? j.setup.chapterTitles : j.setup?.modelChapters || [];
              const running = j.status === "running" || j.status === "waiting";
              const shown = active?.id === j.id && !!exercises;
              return (
                <li key={j.id} className={cn("flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3", shown && "bg-primary/5")}>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-medium">{fmtDate(j.created_at)}</span>
                      <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", st.cls)}>{st.label}</span>
                      {j.setup?.kind && <span className="text-xs text-muted-foreground">{kindLabel(j.setup.kind as ExamHeader["kind"])}{j.setup.number ? ` ${tr("n°", "رقم ", "No. ")}${j.setup.number}` : ""}</span>}
                      {shown && <span className="text-xs font-medium text-primary">{tr("affiché", "معروض", "shown")}</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {sp.length} {tr("exercice(s)", "تمارين", "exercise(s)")} · {types.map((x) => `${x.n} ${typeLabel(x.t)}`).join(", ")} · {q} {tr("questions", "أسئلة", "questions")}
                      {j.setup?.modelTitle ? ` · ${tr("d'après", "حسب", "based on")} « ${j.setup.modelTitle} »` : ""}
                    </p>
                    {topics.length > 0 && <p className="line-clamp-2 text-xs text-muted-foreground">{topics.join(" · ")}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {!running && (j.exercises || []).some(Boolean) && (
                      <button type="button" onClick={() => openFromHistory(j)} disabled={busy} className={cn(btn.secondary, "h-8 gap-1 px-2.5 text-xs")}><FolderOpen className="h-3.5 w-3.5" />{tr("Ouvrir", "فتح", "Open")}</button>
                    )}
                    {roomId && canGrade && !running && (j.exercises || []).some(Boolean) && (
                      <Link to={`/rooms/${roomId}/paper-exams?from=${j.id}`} className={cn(btn.secondary, "h-8 gap-1 px-2.5 text-xs")}><FilePenLine className="h-3.5 w-3.5" />{tr("Noter les copies", "تنقيط الأوراق", "Mark papers")}</Link>
                    )}
                    {!running && (
                      <button type="button" onClick={() => void removeFromHistory(j)} aria-label={tr("Supprimer de l'historique", "حذف من السجل", "Delete from history")} className={cn(btn.icon, "hover:text-destructive")}><Trash2 className="h-4 w-4" /></button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {history.length > 6 && (
            <div className="border-t px-4 py-2">
              <button type="button" onClick={() => setShowAll((v) => !v)} className={cn(btn.ghost, "h-8 text-xs")}>
                {showAll ? tr("Afficher moins", "عرض أقل", "Show less") : tr(`Afficher les ${history.length} sujets`, `عرض ${history.length} مواضيع`, `Show all ${history.length}`)}
              </button>
            </div>
          )}
        </Section>
      )}
    </div>
  );
}

// ---------- éléments internes (hors du composant pour garder le focus des champs) ----------
function Counter({ value, min, max, onChange, label, tone }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string; tone?: "easy" | "medium" | "hard" }) {
  const dot = tone === "easy" ? "bg-emerald-500" : tone === "medium" ? "bg-amber-500" : tone === "hard" ? "bg-rose-500" : "";
  return (
    <div className="flex min-w-0 flex-col items-stretch gap-1">
      <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">{tone && <span className={cn("h-1.5 w-1.5 rounded-full", dot)} />}{label}</span>
      <div className="flex h-8 items-stretch overflow-hidden rounded-md border border-input bg-background shadow-sm">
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
