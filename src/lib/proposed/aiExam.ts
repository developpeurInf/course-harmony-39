/**
 * Exams créés avec l'IA (Exams proposés) : le professeur choisit les cours (chapitres), le nombre
 * d'exercices et, pour chacun, le type (QCM, vrai/faux, à rédiger) et le nombre de questions
 * faciles / moyennes / difficiles. La fonction teacher-ai (action « exam ») rédige les exercices ;
 * l'appli calcule le barème et met en page l'énoncé, ou l'énoncé + corrigé, prêt à imprimer en PDF.
 */
import { callTeacherAi } from "@/lib/teacherAi";
import { loadKatex, renderLatexToString, splitMath } from "@/lib/mathRender";
import { scale } from "./examGen";

export type AiExType = "qcm" | "tf" | "open";
export type Difficulty = "easy" | "medium" | "hard";
export type ExamLang = "fr" | "ar";

export interface AiExSpec {
  type: AiExType;
  easy: number;
  medium: number;
  hard: number;
  /** titres des chapitres de cet exercice (vide = tous les chapitres de l'exam) */
  chapters: string[];
  /** points imposés par le professeur (vide = calcul automatique) */
  points?: number | null;
}

export interface AiQuestion { difficulty: Difficulty; text: string; options: string[]; correct: number; solution: string }
export interface AiExercise { type: AiExType; title: string; intro: string; questions: AiQuestion[] }

/** En-tête de l'exam : mémorisé sur l'appareil, pré-rempli avec le prof et le lycée */
export interface ExamHeader {
  academy: string;
  direction: string;
  school: string;
  teacher: string;
  subject: string;
  level: string;
  className: string;
  schoolYear: string;
  semester: string;
  kind: "ds" | "dm" | "cc";
  number: number;
  durationMin: number;
  date: string;
  instructions: string;
  total: number;
  showOfficial: boolean;
  studentBox: boolean;
}

export interface AiExamRequest {
  language: ExamLang;
  level: string;
  subject: string;
  examType: "ds" | "dm";
  chapters: string[];
  exercises: AiExSpec[];
  notes?: string;
  /** PDF (base64) des résumés de cours des chapitres choisis */
  docs?: { name: string; data: string }[];
  only?: number;
}

export async function generateAiExam(r: AiExamRequest): Promise<(AiExercise & { index: number })[]> {
  const res = await callTeacherAi<{ exam: { exercises: (AiExercise & { index: number })[] } }>({
    action: "exam", language: r.language, level: r.level, subject: r.subject, exam_type: r.examType,
    chapters: r.chapters, notes: r.notes || "", docs: r.docs || [], only: r.only,
    exercises: r.exercises.map((e) => ({ type: e.type, easy: e.easy, medium: e.medium, hard: e.hard, chapters: e.chapters })),
  });
  return res.exam?.exercises || [];
}

/** PDF du site (résumés de cours) en base64, pour guider l'IA ; ignoré s'il est trop lourd */
export async function fetchPdfBase64(url: string, maxBytes = 2_000_000): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.length > maxBytes) return null;
    let s = "";
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(s);
  } catch {
    return null;
  }
}

// ---------- barème ----------
const W: Record<AiExType, Record<Difficulty, number>> = {
  qcm: { easy: 0.5, medium: 0.75, hard: 1 },
  tf: { easy: 0.5, medium: 0.75, hard: 1 },
  open: { easy: 1, medium: 1.5, hard: 2 },
};

export interface Scored { exPts: number[]; qPts: number[][] }

/** répartit `total` selon les poids, chaque élément recevant au moins `mins[i]` ; la somme vaut exactement `total` (pas `step`) */
function spread(weights: number[], mins: number[], total: number, step: number) {
  const W = weights.reduce((a, b) => a + b, 0) || 1;
  const minSum = mins.reduce((a, b) => a + b, 0);
  const units = Math.max(0, Math.round((total - minSum) / step)); // parts de `step` à distribuer au-delà des minimums
  const exact = weights.map((w) => (w / W) * units);
  const got = exact.map(Math.floor);
  // méthode du plus fort reste (à égalité, le plus gros poids d'abord)
  const order = exact.map((_, i) => i).sort((i, j) => exact[j] - got[j] - (exact[i] - got[i]) || weights[j] - weights[i]);
  for (let k = 0, left = units - got.reduce((a, b) => a + b, 0); left > 0; k++, left--) got[order[k % order.length]]++;
  return mins.map((m, i) => Math.round((m + got[i] * step) * 100) / 100);
}

const Q_MIN = 0.25; // le plus petit nombre de points pour une question

/** points de chaque exercice (somme = total) et de chaque question.
 *  Chaque question vaut au moins 0,25 point ; les points imposés sont respectés quand c'est possible,
 *  sinon ils sont réduits juste assez pour que la note reste exactement sur `total`. */
export function scoreExam(exercises: AiExercise[], specs: (AiExSpec | undefined)[], total: number): Scored & { adjusted: boolean } {
  const weights = exercises.map((e) => e.questions.reduce((a, q) => a + W[e.type][q.difficulty], 0) || 1);
  // minimum d'un exercice : 0,25 par question, arrondi au demi-point
  const mins = exercises.map((e) => Math.max(0.5, Math.ceil((e.questions.length * Q_MIN) / 0.5) * 0.5));
  const fixed = exercises.map((_, i) => { const p = specs[i]?.points; return p && p > 0 ? Math.max(mins[i], p) : null; });
  const autoIdx = exercises.map((_, i) => i).filter((i) => fixed[i] === null);
  const fixIdx = exercises.map((_, i) => i).filter((i) => fixed[i] !== null);
  const autoMin = autoIdx.reduce((a, i) => a + mins[i], 0);
  let fixedPts = fixIdx.map((i) => fixed[i]!);
  let adjusted = fixIdx.some((i) => fixed[i] !== specs[i]?.points);
  const fixedSum = fixedPts.reduce((a, b) => a + b, 0);
  // points imposés trop élevés (ou, s'ils sont seuls, différents du total) : on les remet à l'échelle
  if (fixIdx.length && (fixedSum > total - autoMin + 1e-9 || (!autoIdx.length && Math.abs(fixedSum - total) > 1e-9))) {
    const room = autoIdx.length ? total - autoMin : total;
    fixedPts = spread(fixedPts.map((x, k) => x - mins[fixIdx[k]] + 1e-6), fixIdx.map((i) => mins[i]), room, 0.5);
    adjusted = true;
  }
  const rest = total - fixedPts.reduce((a, b) => a + b, 0);
  const autoPts = autoIdx.length ? spread(autoIdx.map((i) => weights[i]), autoIdx.map((i) => mins[i]), rest, 0.5) : [];
  const exPts = exercises.map((_, i) => (fixed[i] !== null ? fixedPts[fixIdx.indexOf(i)] : autoPts[autoIdx.indexOf(i)]));
  // pas de 0,5 point par question quand c'est possible (barème plus lisible), sinon 0,25
  const qPts = exercises.map((e, i) => {
    if (!e.questions.length) return [];
    const step = Number.isInteger(exPts[i] * 2) && exPts[i] / e.questions.length >= 0.5 ? 0.5 : Q_MIN;
    return spread(e.questions.map((q) => W[e.type][q.difficulty]), e.questions.map(() => step), exPts[i], step);
  });
  return { exPts, qPts, adjusted };
}

/** barème final : points saisis par le professeur question par question, sinon automatiques */
export function finalScore(exercises: AiExercise[], specs: (AiExSpec | undefined)[], total: number, custom: (number[] | null)[] | null): Scored & { sum: number; adjusted: boolean } {
  const base = scoreExam(exercises, specs, total);
  const qPts = exercises.map((e, i) => {
    const c = custom?.[i];
    return c && c.length === e.questions.length ? c.map((x) => Math.max(0, Number(x) || 0)) : base.qPts[i];
  });
  const exPts = qPts.map((q) => Math.round(q.reduce((a, b) => a + b, 0) * 100) / 100);
  return { exPts, qPts, sum: Math.round(exPts.reduce((a, b) => a + b, 0) * 100) / 100, adjusted: base.adjusted };
}

/** remet un barème saisi à la main sur exactement `total` points, en gardant les proportions (0,25 au moins par question) */
export function rescalePoints(qPts: number[][], total: number): number[][] {
  const flat = qPts.flat();
  const out = spread(flat.map((x) => Math.max(0.01, x)), flat.map(() => Q_MIN), total, Q_MIN);
  let k = 0;
  return qPts.map((q) => q.map(() => out[k++]));
}

/** plus petite note possible pour ces exercices (0,25 par question, arrondi au demi-point par exercice) */
export function minTotal(counts: number[]) {
  return counts.reduce((a, n) => a + Math.max(0.5, Math.ceil((n * Q_MIN) / 0.5) * 0.5), 0);
}

/** nombre de lignes de réponse proposé pour une question à rédiger (selon la difficulté et la longueur du corrigé) */
export function defaultLines(q: AiQuestion) {
  const bySol = Math.round((q.solution || "").length / 110) + 1;
  const byDiff = q.difficulty === "hard" ? 5 : q.difficulty === "medium" ? 4 : 3;
  return Math.min(12, Math.max(2, Math.round((bySol + byDiff) / 2)));
}

/** remet les questions dans l'ordre demandé : n questions, difficulté selon la position (faciles, moyennes, difficiles) */
export function fitToSpec(e: AiExercise, spec?: AiExSpec): AiExercise {
  if (!spec) return e;
  const n = spec.easy + spec.medium + spec.hard;
  const order = { easy: 0, medium: 1, hard: 2 } as const;
  const qs = [...e.questions].sort((a, b) => order[a.difficulty] - order[b.difficulty]).slice(0, n);
  return { ...e, questions: qs.map((q, j) => ({ ...q, difficulty: j < spec.easy ? "easy" : j < spec.easy + spec.medium ? "medium" : "hard" })) };
}

export interface PrintOptions {
  /** lignes pointillées sous chaque question à rédiger (énoncé seulement) ; null = aucune */
  lines?: (number[] | null)[] | null;
  /** nombre de pages voulu pour l'énoncé (0 = libre) */
  pages?: number;
}

// ---------- mise en page ----------
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** texte de l'IA → HTML sûr : texte échappé, formules rendues par KaTeX, retours à la ligne */
function rich(katex: any, text: string): string {
  return splitMath(text || "")
    .map((p) => (p.t === "math" ? (katex ? renderLatexToString(katex, p.v, !!p.display) : esc(p.display ? `$$${p.v}$$` : `$${p.v}$`)) : esc(p.v).replace(/\r?\n/g, "<br>")))
    .join("");
}

const T = {
  fr: {
    kingdom: "Royaume du Maroc", ministry: "Ministère de l'Éducation nationale, du Préscolaire et des Sports",
    academy: "Académie régionale", direction: "Direction provinciale", school: "Établissement", teacher: "Professeur",
    year: "Année scolaire", semester: "Semestre", subject: "Matière", level: "Niveau", className: "Classe", duration: "Durée", date: "Date", due: "À rendre le",
    ds: "Devoir surveillé", dm: "Devoir maison", cc: "Contrôle continu", n: "n°",
    name: "Nom et prénom", num: "N°", mark: "Note", obs: "Observations",
    scale: "Barème", totalLbl: "Total", ex: "Exercice", pts: (x: string, v: number) => `${x} pt${v > 1 ? "s" : ""}`,
    qcm: "QCM", tf: "Vrai ou faux", open: "Exercice à rédiger",
    qcmHint: "Pour chaque question, cocher la seule bonne réponse.",
    tfHint: "Pour chaque affirmation, cocher V (vrai) ou F (faux).",
    statement: "Affirmation", t: "V", f: "F", sol: "Corrigé", answer: "Réponse", isTrue: "Vrai", isFalse: "Faux",
    diff: { easy: "facile", medium: "moyen", hard: "difficile" }, withSol: "Énoncé et corrigé", good: "Bon courage", page: "Page",
    chapters: "Programme",
  },
  ar: {
    kingdom: "المملكة المغربية", ministry: "وزارة التربية الوطنية والتعليم الأولي والرياضة",
    academy: "الأكاديمية الجهوية", direction: "المديرية الإقليمية", school: "المؤسسة", teacher: "الأستاذ(ة)",
    year: "السنة الدراسية", semester: "الدورة", subject: "المادة", level: "المستوى", className: "القسم", duration: "المدة", date: "التاريخ", due: "يسلم يوم",
    ds: "فرض محروس", dm: "فرض منزلي", cc: "مراقبة مستمرة", n: "رقم ",
    name: "الاسم الكامل", num: "الرقم", mark: "النقطة", obs: "ملاحظات",
    scale: "سلم التنقيط", totalLbl: "المجموع", ex: "التمرين", pts: (x: string) => `${x} ن`,
    qcm: "اختيار من متعدد", tf: "صحيح أم خطأ", open: "تمرين محرر",
    qcmHint: "لكل سؤال، ضع علامة على الجواب الصحيح الوحيد.",
    tfHint: "لكل عبارة، ضع علامة على ص (صحيح) أو خ (خطأ).",
    statement: "العبارة", t: "ص", f: "خ", sol: "التصحيح", answer: "الجواب", isTrue: "صحيح", isFalse: "خطأ",
    diff: { easy: "سهل", medium: "متوسط", hard: "صعب" }, withSol: "الموضوع والتصحيح", good: "بالتوفيق", page: "الصفحة",
    chapters: "الدروس",
  },
};

const fmt = (x: number, lang: ExamLang) => (Number.isInteger(x) ? String(x) : lang === "fr" ? String(x).replace(".", ",") : String(x));
const frDate = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split("-").reverse().join("/") : d);
const LETTERS = ["a", "b", "c", "d", "e"];
const AR_LETTERS = ["أ", "ب", "ج", "د", "هـ"];

export function examTitle(h: ExamHeader, lang: ExamLang) {
  const t = T[lang];
  return `${t[h.kind]} ${t.n}${h.number}`;
}

export function aiExamHtml(h: ExamHeader, lang: ExamLang, chapters: string[], exercises: AiExercise[], score: Scored, withSolution: boolean, katex: any, opts: PrintOptions = {}): string {
  const t = T[lang];
  const total = Math.round(score.exPts.reduce((a, b) => a + b, 0) * 100) / 100;
  const lineCount = (i: number, j: number) => (withSolution || !opts.lines ? 0 : Math.max(0, Math.round(opts.lines[i]?.[j] ?? 0)));
  const P = (v: number) => t.pts(fmt(v, lang), v);
  const title = examTitle(h, lang);
  const hU = lang === "ar" ? "س" : "h", mU = lang === "ar" ? "د" : "min";
  const dur = h.durationMin ? `${Math.floor(h.durationMin / 60) ? `${Math.floor(h.durationMin / 60)} ${hU}` : ""}${h.durationMin % 60 ? ` ${h.durationMin % 60} ${mU}` : ""}`.trim() : "";
  const dots = "……………";
  const official = h.showOfficial ? `
<table class="off"><tr>
<td class="k">${esc(t.kingdom)}<br>${esc(t.ministry)}${h.academy ? `<br>${esc(t.academy)} : ${esc(h.academy)}` : ""}${h.direction ? `<br>${esc(t.direction)} : ${esc(h.direction)}` : ""}</td>
<td class="e">${esc(t.school)}<br><b>${esc(h.school || dots)}</b></td>
<td class="e2">${esc(t.year)} : <b>${esc(h.schoolYear)}</b>${h.semester ? `<br>${esc(t.semester)} : <b>${esc(h.semester)}</b>` : ""}</td>
</tr></table>` : "";
  const head = `${official}
<table class="hd"><tr>
<td class="l"><b>${esc(t.teacher)} :</b> ${esc(h.teacher || dots)}${!h.showOfficial ? `<br><b>${esc(t.school)} :</b> ${esc(h.school || dots)}<br><b>${esc(t.year)} :</b> ${esc(h.schoolYear)}` : ""}<br><b>${esc(t.subject)} :</b> ${esc(h.subject)}</td>
<td class="c"><div class="t">${esc(title)}</div>${!h.showOfficial && h.semester ? `<div class="m">${esc(t.semester)} ${esc(h.semester)}</div>` : ""}${withSolution ? `<div class="cor">${esc(t.withSol)}</div>` : ""}</td>
<td class="r"><b>${esc(t.level)} :</b> ${esc(h.level)}<br><b>${esc(t.className)} :</b> ${esc(h.className || dots)}<br>${h.kind === "dm" ? `<b>${esc(t.due)} :</b> ${esc(frDate(h.date) || dots)}` : `<b>${esc(t.duration)} :</b> ${esc(dur || dots)}${h.date ? `<br><b>${esc(t.date)} :</b> ${esc(frDate(h.date))}` : ""}`}</td>
</tr></table>
${h.studentBox && !withSolution ? `<table class="id"><tr><td class="nm">${esc(t.name)} : </td><td class="nb">${esc(t.num)} : </td><td class="nt">${esc(t.mark)} : <b>……… / ${fmt(total, lang)}</b></td></tr><tr><td colspan="3" class="ob">${esc(t.obs)} :</td></tr></table>` : ""}
${chapters.length ? `<div class="ch"><b>${esc(t.chapters)} :</b> ${chapters.map(esc).join(" — ")}</div>` : ""}
<div class="bar"><b>${esc(t.scale)} :</b> ${exercises.map((_, i) => `${esc(t.ex)} ${i + 1} : ${P(score.exPts[i])}`).join(" · ")} · <b>${esc(t.totalLbl)} : ${P(total)}</b>${h.instructions ? `<div class="ins">${esc(h.instructions)}</div>` : ""}</div>`;

  const diffTag = (d: Difficulty) => (withSolution ? ` <span class="dg ${d}">${esc(t.diff[d])}</span>` : "");
  const letters = lang === "ar" ? AR_LETTERS : LETTERS;
  const body = exercises.map((e, i) => {
    const qp = score.qPts[i] || [];
    const kindLabel = t[e.type];
    let inner = "";
    if (e.type === "qcm") {
      inner = `<p class="hint">${esc(t.qcmHint)}</p><ol class="qs">${e.questions.map((q, j) => `
<li><div class="q">${rich(katex, q.text)} <span class="p">(${P(qp[j])})</span>${diffTag(q.difficulty)}</div>
<div class="opts">${q.options.map((o, k) => `<span class="opt${withSolution && k === q.correct ? " ok" : ""}"><span class="box">${withSolution && k === q.correct ? "✔" : ""}</span><b>${letters[k]})</b> ${rich(katex, o)}</span>`).join("")}</div>
${withSolution ? `<div class="s"><b>${esc(t.answer)} : ${letters[q.correct]})</b> ${rich(katex, q.solution)}</div>` : ""}</li>`).join("")}</ol>`;
    } else if (e.type === "tf") {
      inner = `<p class="hint">${esc(t.tfHint)}</p><table class="tf"><thead><tr><th class="n">${esc(t.num)}</th><th>${esc(t.statement)}</th><th class="v">${esc(t.t)}</th><th class="v">${esc(t.f)}</th><th class="pp"></th></tr></thead><tbody>${e.questions.map((q, j) => `
<tr><td class="n">${j + 1}</td><td>${rich(katex, q.text)}${diffTag(q.difficulty)}</td><td class="v">${withSolution && q.correct === 0 ? "✔" : "☐"}</td><td class="v">${withSolution && q.correct === 1 ? "✔" : "☐"}</td><td class="pp">${P(qp[j])}</td></tr>
${withSolution ? `<tr class="sr"><td></td><td colspan="4"><div class="s"><b>${esc(q.correct === 0 ? t.isTrue : t.isFalse)}.</b> ${rich(katex, q.solution)}</div></td></tr>` : ""}`).join("")}</tbody></table>`;
    } else {
      inner = `<ol class="qs">${e.questions.map((q, j) => `
<li><div class="q">${rich(katex, q.text)} <span class="p">(${P(qp[j])})</span>${diffTag(q.difficulty)}</div>
${withSolution ? `<div class="s"><b>${esc(t.sol)}.</b> ${rich(katex, q.solution)}</div>` : lineCount(i, j) ? `<div class="ln" data-base="${lineCount(i, j)}">${'<div class="dl"></div>'.repeat(lineCount(i, j))}</div>` : ""}</li>`).join("")}</ol>`;
    }
    return `<section class="ex"><h2>${esc(t.ex)} ${i + 1} <span>· ${esc(kindLabel)}${e.title ? ` · ${esc(e.title)}` : ""}</span><b class="ep">${P(score.exPts[i])}</b></h2>
${e.intro ? `<div class="intro">${rich(katex, e.intro)}</div>` : ""}${inner}</section>`;
  }).join("");

  const dir = lang === "ar" ? "rtl" : "ltr";
  return `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><title>${esc(title)}${h.className ? ` - ${esc(h.className)}` : ""}${withSolution ? ` - ${esc(t.sol)}` : ""}</title>
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/katex.min.css">
<style>
@page{size:A4;margin:12mm 13mm 15mm;@bottom-center{content:"${t.page} " counter(page) " / " counter(pages);font-size:8.5pt;color:#6b7385}}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact;box-sizing:border-box}
body{font-family:${lang === "ar" ? '"Amiri","Traditional Arabic","Segoe UI","DejaVu Sans",sans-serif' : '"Cambria","DejaVu Serif","Times New Roman",serif'};font-size:11pt;line-height:1.5;color:#1b2030;margin:0}
@media screen{
 html{background:#e9ecf1}
 body{margin:0;padding:72px 16px 40px}
 .sheet{background:#fff;width:210mm;max-width:100%;margin:0 auto;padding:12mm 13mm 15mm;box-shadow:0 1px 3px rgba(16,24,40,.12),0 8px 24px rgba(16,24,40,.08);border-radius:2px}
 #bar{position:fixed;inset:0 0 auto 0;z-index:10;display:flex;align-items:center;gap:8px;height:56px;padding:0 16px;background:#fff;border-bottom:1px solid #dde1e8;font:14px "Segoe UI",system-ui,Arial,sans-serif;color:#1b2030}
 #bar .tt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
 #bar .tt small{font-weight:400;color:#6b7385;margin-inline-start:8px}
 #bar button{font:inherit;font-size:13px;height:34px;padding:0 14px;border-radius:6px;border:1px solid #d0d5dd;background:#fff;color:#1b2030;cursor:pointer;white-space:nowrap}
 #bar button:hover{background:#f4f6f9}
 #bar button.pr{background:#2950c4;border-color:#2950c4;color:#fff} #bar button.pr:hover{background:#2346ad}
 #hint{position:fixed;top:64px;inset-inline-end:16px;z-index:11;max-width:340px;background:#1b2030;color:#fff;border-radius:6px;padding:10px 12px;font:13px/1.45 "Segoe UI",system-ui,Arial,sans-serif;display:none}
 body #fitnote{top:64px;inset-inline-start:16px;inset-inline-end:auto}
}
@media print{#bar,#hint{display:none!important}.sheet{padding:0;box-shadow:none;width:auto}}
table{border-collapse:collapse}
.off{width:100%;font-size:8.6pt;margin-bottom:4px}
.off td{vertical-align:top;padding:2px 4px;width:33%} .off .k{text-align:start;line-height:1.35} .off .e{text-align:center;font-size:10pt} .off .e2{text-align:end}
.hd{width:100%;border:1.6px solid #1b2030}
.hd td{border:1px solid #1b2030;padding:5px 8px;vertical-align:middle;font-size:9.8pt;font-family:"Segoe UI","DejaVu Sans",Arial,sans-serif}
.hd td.c{text-align:center;width:38%;background:#f2f5fb} .t{font-size:15pt;font-weight:700;color:#1e3a8a;letter-spacing:.2px} .m{margin-top:2px}
.cor{margin-top:3px;color:#166534;font-weight:700}
.id{width:100%;margin-top:6px;font-size:9.6pt;font-family:"Segoe UI","DejaVu Sans",Arial,sans-serif}
.id td{border:1px solid #8a93a8;padding:5px 8px} .id .nm{width:55%} .id .ob{height:26px;color:#55607a}
.ch{margin-top:6px;font-size:9.4pt}
.bar{margin:4px 0 10px;font-size:9.2pt;color:#30394d;border-bottom:2px solid #1e3a8a;padding-bottom:6px}
.ins{margin-top:3px;font-style:italic}
.ex{margin-top:12px}
h2{display:flex;align-items:baseline;gap:6px;font-size:12pt;margin:0 0 5px;padding:4px 10px;border-radius:4px;background:#1e3a8a;color:#fff;break-after:avoid;font-family:"Segoe UI","DejaVu Sans",Arial,sans-serif}
h2 span{font-weight:400;font-size:10pt;opacity:.92;flex:1} h2 .ep{font-size:10pt;background:#fff;color:#1e3a8a;border-radius:10px;padding:0 8px}
.intro{margin:4px 2px 6px;break-before:avoid} .ex>h2+.intro,.ex>h2+.hint{break-before:avoid} .ex{break-inside:auto}
.hint{margin:2px 0 4px;font-size:9.4pt;color:#55607a;font-style:italic}
ol.qs{margin:2px 0;padding-inline-start:24px} ol.qs>li{margin:6px 0;break-inside:avoid}
.p{color:#55607a;font-size:8.8pt;white-space:nowrap}
.opts{display:grid;grid-template-columns:1fr 1fr;gap:2px 16px;margin:3px 0 2px}
.opt{display:flex;align-items:baseline;gap:6px} .opt.ok{color:#166534;font-weight:600}
.box{display:inline-flex;align-items:center;justify-content:center;width:11px;height:11px;border:1.2px solid #1b2030;font-size:9px;flex:none;transform:translateY(1px)}
table.tf{width:100%;margin:2px 0} table.tf th,table.tf td{border:1px solid #9aa3b5;padding:4px 6px;vertical-align:middle}
table.tf th{background:#eef2fa;font-size:9.4pt} table.tf .n{width:26px;text-align:center} table.tf .v{width:26px;text-align:center;font-size:12pt} table.tf .pp{width:52px;text-align:center;font-size:8.6pt;color:#55607a}
table.tf tr{break-inside:avoid} table.tf tr.sr td{border-top:none}
.s{border-inline-start:3px solid #16a34a;background:#f0fbf3;padding:5px 10px;margin:4px 0 6px;break-inside:avoid}
.dg{font-size:7.8pt;border-radius:8px;padding:0 6px;font-family:"Segoe UI",Arial,sans-serif;vertical-align:1px}
.dg.easy{background:#dcfce7;color:#166534} .dg.medium{background:#fef3c7;color:#92400e} .dg.hard{background:#fee2e2;color:#991b1b}
.katex{font-size:1.05em;direction:ltr;unicode-bidi:isolate} .katex-display{direction:ltr} .katex-display{margin:.35em 0}
.end{text-align:center;margin-top:16px;font-size:10pt;color:#30394d;font-style:italic}
.ln{margin:2px 0 8px} .dl{height:7.5mm;border-bottom:1px dotted #7d879c}
#fitnote{position:fixed;top:6px;inset-inline-end:8px;background:#fff7d6;border:1px solid #e0c060;border-radius:6px;padding:3px 8px;font:12px "Segoe UI",Arial,sans-serif;color:#6b5200}
@media print{#fitnote{display:none}}
</style></head><body><div class="sheet"><main id="exam" data-pages="${withSolution ? 0 : opts.pages || 0}">${head}${body}<div class="end">${esc(t.good)}</div></main></div></body></html>`;
}

/**
 * Ajuste l'énoncé au nombre de pages demandé, dans le navigateur, avant l'impression :
 * trop long : moins de lignes de réponse puis réduction de la taille (zoom, 55 % au plus) ;
 * trop court : plus de lignes de réponse pour remplir les pages.
 */
export const FIT_SCRIPT = `(function(){
var ex=document.getElementById('exam');var N=+(ex&&ex.getAttribute('data-pages'))||0;
var PAGE=(297-12-15)*96/25.4;
var lns=[].slice.call(document.querySelectorAll('.ln'));
function setLines(f){lns.forEach(function(el){var b=+el.getAttribute('data-base');var k=Math.max(1,Math.round(b*f));el.innerHTML=new Array(k+1).join('<div class="dl"></div>');});}
function setZoom(z){ex.style.zoom=z;}
function hgt(){return ex.getBoundingClientRect().height;}
function fit(){
 if(!N){return;}
 var H=N*PAGE*0.94;setZoom(1);setLines(1);
 if(hgt()>H){
  if(lns.length){var lo=0.35,hi=1;for(var i=0;i<8;i++){var m=(lo+hi)/2;setLines(m);if(hgt()>H)hi=m;else lo=m;}setLines(lo);}
  if(hgt()>H){var zl=0.55,zh=1;for(var k=0;k<10;k++){var zm=(zl+zh)/2;setZoom(zm);if(hgt()>H)zh=zm;else zl=zm;}setZoom(zl);
   var n=document.createElement('div');n.id='fitnote';n.textContent=(document.documentElement.lang==='ar'?'حجم الخط: ':'Taille réduite à ')+Math.round(zl*100)+' %';document.body.appendChild(n);}
 }else if(lns.length){var a=1,b=4;for(var j=0;j<8;j++){var mm=(a+b)/2;setLines(mm);if(hgt()>H)b=mm;else a=mm;}setLines(a);}
}
window.__fitExam=fit;
})();`;

export async function openAiExam(h: ExamHeader, lang: ExamLang, chapters: string[], exercises: AiExercise[], score: Scored, withSolution: boolean, opts: PrintOptions = {}) {
  const w = window.open("", "_blank");
  if (!w) return false;
  let katex: any = null;
  try { katex = await loadKatex(); } catch { /* formules laissées en LaTeX */ }
  const html = aiExamHtml(h, lang, chapters, exercises, score, withSolution, katex, opts);
  const ar = lang === "ar";
  const L = ar
    ? { kind: withSolution ? "الموضوع والتصحيح" : "الموضوع", print: "طباعة", pdf: "تحميل PDF", close: "إغلاق",
        hint: "في نافذة الطباعة، اختر «حفظ بتنسيق PDF» (Save as PDF) كطابعة ثم اضغط «حفظ»." }
    : { kind: withSolution ? "Énoncé + corrigé" : "Énoncé", print: "Imprimer", pdf: "Télécharger le PDF", close: "Fermer",
        hint: "Dans la fenêtre qui s'ouvre, choisissez « Enregistrer au format PDF » comme imprimante, puis « Enregistrer »." };
  const bar = `<div id="bar"><div class="tt">${esc(examTitle(h, lang))}<small>${esc(L.kind)}</small></div>
<button type="button" onclick="window.close()">${esc(L.close)}</button>
<button type="button" onclick="window.print()">${esc(L.print)}</button>
<button type="button" class="pr" onclick="var x=document.getElementById('hint');x.style.display='block';setTimeout(function(){window.print();setTimeout(function(){x.style.display='none'},400)},900)">${esc(L.pdf)}</button></div>
<div id="hint">${esc(L.hint)}</div>`;
  w.document.open();
  w.document.write(html
    .replace("<body>", `<body>${bar}`)
    .replace("</body>", `<script>${FIT_SCRIPT}
window.addEventListener('load',function(){(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(function(){setTimeout(function(){try{window.__fitExam()}catch(e){}},200)})})</script></body>`));
  w.document.close();
  return true;
}
