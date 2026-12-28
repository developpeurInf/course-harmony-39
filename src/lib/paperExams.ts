/**
 * Exams sur papier : le professeur note les absents et saisit les points de chaque question ;
 * l'application calcule le total (reporté dans le carnet de notes par la base), les statistiques
 * du devoir et prépare le rapport.
 * Tables : paper_exams, paper_exam_marks (migration 20261228100000_paper_exams.sql).
 */
import { supabase } from "@/integrations/supabase/client";
import { finalScore, fitToSpec, type ExamJob } from "@/lib/proposed/aiExam";

export interface PaperItem {
  /** numéro de l'exercice et de la question (à partir de 1) */
  ex: number;
  q: number;
  pts: number;
  exTitle?: string;
  text?: string;
}
export type MarkStatus = "present" | "absent" | "excused" | "makeup";
export interface PaperMark { status: MarkStatus; points: (number | null)[]; total: number | null }
/** rubriques de l'analyse du devoir après sa correction (durée, barème, énoncés, ordre) */
export const REVIEW_KEYS = ["length", "scale", "wording", "order"] as const;
export type ReviewKey = (typeof REVIEW_KEYS)[number];
export type ReviewValue = "" | "yes" | "partly" | "no";
export interface PaperReport {
  lang: "fr" | "ar";
  summary: string;
  strengths: string[];
  difficulties: { question: string; errors: string; cause?: string; remediation: string }[];
  plan: { period: string; content: string; target: string; activities: string; indicators: string }[];
  recommendations: string[];
  /** remarques sur les résultats ; absentes : remarques calculées par l'application */
  remarks?: string[];
  /** avis du professeur sur son devoir, après la correction */
  review?: Partial<Record<ReviewKey, { ok: ReviewValue; note: string }>>;
  /** questions à modifier ou à supprimer la prochaine fois */
  reviewNote?: string;
  /** soutien après la correction */
  support?: { correction?: string; nature?: "" | "class" | "groups" | "individual"; dates?: string };
  /** remarques du professeur sur les copies, données à l'IA */
  notes?: string;
  /** résultats de la classe au moment où le texte a été écrit (marksBasis) */
  basis?: string;
  /** dernière rédaction ou retouche */
  at?: string;
}
export interface PaperExam {
  id: string;
  room_id: string;
  column_id: string | null;
  exam_job_id: string | null;
  title: string;
  term: "S1" | "S2";
  exam_date: string;
  total: number;
  coef: number;
  items: PaperItem[];
  zero_unjustified: boolean;
  report: PaperReport | null;
  created_at: string;
}

const COLS = "id, room_id, column_id, exam_job_id, title, term, exam_date, total, coef, items, zero_unjustified, report, created_at";
// tables récentes : pas encore dans les types générés de Supabase
const exams = () => (supabase as any).from("paper_exams");
const marksT = () => (supabase as any).from("paper_exam_marks");
const toExam = (d: any): PaperExam => ({ ...d, total: Number(d.total), coef: Number(d.coef), items: Array.isArray(d.items) ? d.items : [] });

export const r2 = (v: number) => Math.round(v * 100) / 100;
export const isPresent = (s: MarkStatus) => s === "present" || s === "makeup";
export const emptyMark = (n: number): PaperMark => ({ status: "present", points: Array(n).fill(null), total: null });

export async function listPaperExams(roomId: string): Promise<PaperExam[]> {
  const { data, error } = await exams().select(COLS).eq("room_id", roomId).order("exam_date", { ascending: false }).order("created_at", { ascending: false });
  if (error) throw error;
  return (data || []).map(toExam);
}

export async function createPaperExam(e: Pick<PaperExam, "room_id" | "title" | "term" | "exam_date" | "total" | "coef" | "items" | "exam_job_id">): Promise<PaperExam> {
  const { data, error } = await exams().insert(e).select(COLS).single();
  if (error) throw error;
  return toExam(data);
}

export async function updatePaperExam(id: string, patch: Partial<PaperExam>): Promise<void> {
  // select : une règle d'accès qui refuse la ligne ne renvoie pas d'erreur, seulement zéro ligne
  const { data, error } = await exams().update(patch).eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("NOT_SAVED");
}

export async function deletePaperExam(id: string): Promise<void> {
  const { data, error } = await exams().delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("NOT_DELETED");
}

export async function loadPaperMarks(examId: string, n: number): Promise<Map<string, PaperMark>> {
  const { data, error } = await marksT().select("student_id, status, points, total").eq("exam_id", examId);
  if (error) throw error;
  const m = new Map<string, PaperMark>();
  (data || []).forEach((r: any) => {
    const p: (number | null)[] = Array.isArray(r.points) ? r.points : [];
    m.set(r.student_id, { status: r.status, points: Array.from({ length: n }, (_, i) => (p[i] === null || p[i] === undefined ? null : Number(p[i]))), total: r.total === null ? null : Number(r.total) });
  });
  return m;
}

export async function savePaperMarks(examId: string, rows: { studentId: string; mark: PaperMark }[]): Promise<void> {
  if (!rows.length) return;
  const { error } = await marksT().upsert(
    rows.map(({ studentId, mark }) => ({ exam_id: examId, student_id: studentId, status: mark.status, points: mark.points, total: mark.total, updated_at: new Date().toISOString() })),
    { onConflict: "exam_id,student_id" },
  );
  if (error) throw error;
}

/** des points ont été saisis question par question */
export const hasPoints = (m: PaperMark) => m.points.some((p) => p !== null);
/** note totale donnée directement, sans le détail des questions */
export const isDirect = (m: PaperMark) => m.total !== null && !hasPoints(m);

/** note : somme des points quand toutes les questions sont corrigées, sinon null */
export function sumPoints(points: (number | null)[]): number | null {
  return points.length && points.every((p) => p !== null) ? r2(points.reduce<number>((a, p) => a + (p as number), 0)) : null;
}
export const partialSum = (points: (number | null)[]) => r2(points.reduce<number>((a, p) => a + (p ?? 0), 0));

/** « 1,5 » → 1.5 ; vide → null ; undefined si la saisie n'est pas un nombre entre 0 et max */
export function parsePoints(raw: string, max: number): number | null | undefined {
  const s = raw.trim().replace(/\s/g, "").replace(",", ".");
  if (!s) return null;
  if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return undefined;
  const v = Number(s);
  return v >= 0 && v <= max + 1e-9 ? r2(v) : undefined;
}

/** semestre d'une date : février à août = S2 */
export const termOf = (day: string): "S1" | "S2" => { const m = Number(day.slice(5, 7)); return m >= 2 && m <= 8 ? "S2" : "S1"; };

/** note sur 20 à reporter (Massar, listes) ; null = case vide */
export function mark20(exam: Pick<PaperExam, "total" | "zero_unjustified">, m: PaperMark | undefined): number | null {
  if (!m) return null;
  if (m.status === "absent") return exam.zero_unjustified ? 0 : null;
  if (m.status === "excused" || m.total === null) return null;
  return r2((m.total / exam.total) * 20);
}

/** « 1 ; 1,5 ; 2 » (ou espaces, tirets) → points de chaque question */
export function parseScale(raw: string): number[] | null {
  const parts = raw.trim().split(/[;\s/+|-]+/).filter(Boolean);
  const v = parts.map((p) => Number(p.replace(",", ".")));
  return v.length && v.every((x) => Number.isFinite(x) && x > 0 && x <= 100) ? v.map(r2) : null;
}

/** barème d'un sujet créé avec l'IA (points choisis ou retouchés par le professeur) */
export function itemsFromJob(job: ExamJob, total = 20): PaperItem[] {
  const specs = job.setup?.specs || [];
  if (!specs.length) return [];
  // même lecture que l'écran « Exams proposés » : un exercice par réglage, dans l'ordre
  const list = specs.map((sp, i) => fitToSpec(job.exercises?.[i] || { type: sp.type, title: "", intro: "", questions: [] }, sp));
  const score = finalScore(list, specs, total, job.setup?.custom ?? null);
  let ex = 0;
  return list.flatMap((e, i) => {
    if (!e.questions.length) return [];
    ex += 1;
    const n = ex;
    return e.questions.map((q, j) => ({ ex: n, q: j + 1, pts: score.qPts[i][j], exTitle: e.title, text: (q.text || "").slice(0, 600) }));
  }).filter((it) => it.pts > 0);
}

export const itemLabel = (it: PaperItem, lang: "fr" | "ar" | "en" = "fr") => (lang === "ar" ? `ت${it.ex} · س${it.q}` : `Ex${it.ex} · Q${it.q}`);

// ---------- statistiques ----------
export interface PaperStats {
  enrolled: number;
  present: number;
  absent: number;
  excused: number;
  /** copies présentes pas encore entièrement corrigées */
  pending: number;
  /** copies notées (absents exclus) */
  graded: number;
  mean: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  /** part des copies ≥ 10/20 */
  passRate: number | null;
  bands: { from: number; to: number; n: number }[];
  /** réussite par question (points obtenus / points possibles), copies corrigées */
  items: { item: PaperItem; rate: number | null; n: number; zero: number }[];
  exercises: { ex: number; title: string; pts: number; rate: number | null }[];
}
const BANDS = [0, 5, 8, 10, 12, 14, 16, 20];

/** Statistiques sur 20. Les absents ne comptent ni dans la moyenne ni dans la réussite. */
export function paperStats(exam: Pick<PaperExam, "items" | "total">, studentIds: string[], marks: Map<string, PaperMark>): PaperStats {
  const rows = studentIds.map((id) => marks.get(id) || emptyMark(exam.items.length));
  const here = rows.filter((m) => isPresent(m.status));
  const notes = here.filter((m) => m.total !== null).map((m) => ((m.total as number) / exam.total) * 20).sort((a, b) => a - b);
  const n = notes.length;
  const items = exam.items.map((item, i) => {
    const p = here.map((m) => m.points[i]).filter((x): x is number => x !== null && x !== undefined);
    return { item, n: p.length, zero: p.filter((x) => x === 0).length, rate: p.length && item.pts > 0 ? (p.reduce((a, b) => a + b, 0) / (p.length * item.pts)) * 100 : null };
  });
  const exs = [...new Set(exam.items.map((i) => i.ex))].map((ex) => {
    const its = items.filter((x) => x.item.ex === ex);
    const got = its.reduce((a, x) => a + ((x.rate ?? 0) / 100) * x.item.pts * x.n, 0);
    const max = its.reduce((a, x) => a + x.item.pts * x.n, 0);
    return { ex, title: its[0]?.item.exTitle || "", pts: r2(its.reduce((a, x) => a + x.item.pts, 0)), rate: max ? (got / max) * 100 : null };
  });
  return {
    enrolled: studentIds.length, present: here.length,
    absent: rows.filter((m) => m.status === "absent").length, excused: rows.filter((m) => m.status === "excused").length,
    pending: here.length - n, graded: n,
    mean: n ? r2(notes.reduce((a, b) => a + b, 0) / n) : null,
    median: n ? r2(n % 2 ? notes[(n - 1) / 2] : (notes[n / 2 - 1] + notes[n / 2]) / 2) : null,
    min: n ? r2(notes[0]) : null, max: n ? r2(notes[n - 1]) : null,
    passRate: n ? (notes.filter((x) => x >= 10 - 1e-9).length / n) * 100 : null,
    bands: BANDS.slice(0, -1).map((from, i) => ({ from, to: BANDS[i + 1], n: notes.filter((x) => x >= from - 1e-9 && (i === BANDS.length - 2 || x < BANDS[i + 1] - 1e-9)).length })),
    items, exercises: exs,
  };
}

/** demande envoyée à l'IA : statistiques sans aucun nom d'élève */
export function reportStep(o: { exam: PaperExam; stats: PaperStats; lang: "fr" | "ar"; subject: string; level: string; notes: string; classLevel: number }) {
  const { exam, stats: s } = o;
  const round = (v: number | null) => (v === null ? null : Math.round(v));
  return {
    language: o.lang, subject: o.subject, level: o.level, notes: o.notes,
    exam: { title: exam.title, date: exam.exam_date },
    stats: {
      // jugement calculé par l'application : l'IA ne doit pas le contredire
      required_overall_judgement: ["weak", "insufficient", "average", "fairly good", "good"][o.classLevel],
      tone_rule: "Every sentence must agree with required_overall_judgement and with the figures. If it is weak or insufficient, never call the results or the level good, satisfactory or encouraging. Never present a question below 70 % as acquired.",
      enrolled: s.enrolled, graded: s.graded, absent_unjustified: s.absent, absent_justified: s.excused,
      mean_20: s.mean, median_20: s.median, min_20: s.min, max_20: s.max, pass_rate_pct: round(s.passRate),
      distribution: s.bands.map((b) => ({ range: `${b.from}-${b.to}`, students: b.n })),
      exercises: s.exercises.map((e) => ({ exercise: e.ex, title: e.title, points: e.pts, success_pct: round(e.rate) })),
    },
    // notes totales seulement : pas de détail par question à envoyer
    questions: s.items.filter((x) => x.rate !== null).map((x) => ({ label: itemLabel(x.item, o.lang), text: x.item.text || "", points: x.item.pts, success_pct: round(x.rate), zero_count: x.zero })),
  };
}
