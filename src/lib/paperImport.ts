/**
 * Notes d'un exam sur papier remplies dans un fichier Excel ou CSV : lecture du tableau, repérage
 * des colonnes (code Massar, nom, présence, note totale, points par question) et association de
 * chaque ligne à un élève de la classe. Le fichier est lu dans le navigateur, il n'est envoyé nulle part.
 */
import { normCode } from "@/lib/massarFile";
import { downloadExcelFile } from "@/lib/download";
import { itemLabel, partialSum, r2, sumPoints, type MarkStatus, type PaperExam, type PaperItem, type PaperMark } from "@/lib/paperExams";
import type { RoomStudent } from "@/lib/roomData";

const loadXlsx = async (): Promise<any> => { const m: any = await import("xlsx"); return m.default?.utils ? m.default : m; };

const CODE_RE = /^[A-Z]\d{9}$/;
const MAX_ROWS = 2000;
/** une colonne de points par question : « Ex1 Q2 », « ت1 س2 », « Exercice 1 - Question 2 » */
const EX_Q = /(?:exercice|ex|تمرين|ت)\D{0,3}(\d+)\D{0,12}?(?:question|q|سؤال|س)\D{0,3}(\d+)/i;
const Q_ONLY = /^(?:question|q|سؤال|س)\D{0,3}(\d+)/i;
const TOTAL_RE = /total|note|moyenne|mark|score|نقط|مجموع|معدل/i;
const STATUS_RE = /pr[ée]sen|absen|statut|status|attendance|حضور|غياب|الحالة/i;
const NAME_RE = /nom|name|[ée]l[èe]ve|apprenant|student|[اإ]سم|النسب|التلميذ|المتعلم/i;
const SKIP_COL = /^(?:n\s*[°ºo]?|num(?:[ée]ro)?|ordre|rang|#|ر\.?\s*ت|(?:ال)?رقم.*|(?:ال)?ترتيب)\.?$|naissance|ازدياد|birth|\bdate\b|تاريخ|coef|المعامل/i;
const SUMMARY_ROW = /^(?:total|moyenne|somme|signature|max|min|المجموع|المعدل|التوقيع)\b/i;

/** « ÉL-FASSI  Imane » et « Imane El Fassi » donnent la même clé */
export function nameTokens(raw: string): string[] {
  return raw.normalize("NFKD").replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640\u200e\u200f]/g, "").toLowerCase()
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean);
}
const nameKey = (raw: string) => nameTokens(raw).sort().join(" ");
/** sans espaces : « EL FASSI » = « ELFASSI », « Abd Allah » = « Abdallah » */
const tightKey = (raw: string) => [...nameTokens(raw).join("")].sort().join("");

export interface SheetColumn { index: number; label: string; kind: "code" | "name" | "status" | "number" | "other" }
export interface SheetRow {
  /** numéro de ligne dans Excel */
  row: number;
  code: string;
  name: string;
  cells: string[];
}
export interface MarksSheet {
  fileName: string;
  sheetName: string;
  columns: SheetColumn[];
  statusCol: number;
  /** colonne de la note totale, -1 si aucune */
  totalCol: number;
  /** la note du fichier est sur 20 alors que l'exam est sur un autre total */
  totalOn20: boolean;
  /** colonne de chaque question, -1 si aucune */
  itemCols: number[];
  rows: SheetRow[];
}
export type ImportError = "UNREADABLE" | "NO_STUDENTS" | "NO_MARKS" | "TOO_BIG";

/** « 12,5 », « 12.5 », « 12,5/20 » → 12.5 ; null si la case est vide, undefined si ce n'est pas un nombre */
function num(raw: string): number | null | undefined {
  const s = raw.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace("٫", ".").replace(/[\s\u00a0]/g, "").replace(/\/\d+$/, "").replace(",", ".");
  if (!s || s === "-" || s === "—") return null;
  return /^\d*\.?\d+$|^\d+\.$/.test(s) ? Number(s) : undefined;
}
/** texte de présence : absent, absence justifiée, présent ; null si ce n'en est pas un */
function statusOf(raw: string): MarkStatus | null {
  const s = nameTokens(raw).join(" ");
  if (!s) return null;
  if (/^(?:justifi|absent justifi|absence justifi|abs j|aj$|excus|justified)|غياب مبرر|غاءب مبرر|^مبرر/.test(s)) return "excused";
  if (/^(?:abs|absent|absente|absence|a|غ|غاءب|غايب|غايبه|غياب.*)$/.test(s) || /^(?:absen[ct]e? (?:non|in)|unjustified)/.test(s)) return "absent";
  if (/^(?:rattrap|made up|استدرك)/.test(s)) return "makeup";
  if (/^(?:p|present|presente|حاضر|حاضره)$/.test(s)) return "present";
  return null;
}

async function readGrid(file: File): Promise<{ name: string; grid: string[][] }[]> {
  const XLSX = await loadXlsx();
  const buf = await file.arrayBuffer();
  let wb: any;
  try {
    if (/\.(csv|txt)$/i.test(file.name)) {
      let text: string;
      // Excel en français enregistre souvent le CSV sans UTF-8 ; en arabe, en windows-1256
      try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch {
        const latin = new TextDecoder("windows-1252").decode(buf);
        const arabic = new TextDecoder("windows-1256").decode(buf);
        text = (arabic.match(/[\u0621-\u064a]{3,}/g) || []).length > 3 ? arabic : latin;
      }
      wb = XLSX.read(text, { type: "string", raw: true });
    } else {
      wb = XLSX.read(buf, { type: "array" });
    }
  } catch { throw new Error("UNREADABLE"); }
  return wb.SheetNames.map((name: string) => {
    const rows: unknown[][] = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: "", raw: true, blankrows: true });
    if (rows.length > MAX_ROWS) rows.length = MAX_ROWS;
    const off = XLSX.utils.decode_range(wb.Sheets[name]["!ref"] || "A1").s.r;
    const grid = rows.map((r) => Array.from(r, (c) => (c === null || c === undefined ? "" : typeof c === "number" ? String(r2(c)) : String(c).trim())));
    return { name, grid: Array.from({ length: off }, () => [] as string[]).concat(grid) };
  });
}

/** Ouvre le fichier et choisit la feuille où l'on reconnaît le plus d'élèves */
export async function readMarksFile(file: File, students: RoomStudent[], exam: Pick<PaperExam, "items" | "total">): Promise<MarksSheet> {
  if (file.size > 15 * 1024 * 1024) throw new Error("TOO_BIG");
  const codes = new Set(students.map((s) => normCode(s.username)).filter(Boolean));
  const keys = new Set(students.map((s) => nameKey(s.name || "")).filter(Boolean));
  let best: { score: number; name: string; grid: string[][]; codeCol: number; nameCols: number[] } | null = null;

  for (const { name, grid } of await readGrid(file)) {
    const width = Math.min(200, Math.max(0, ...grid.map((r) => r.length)));
    const at = (r: string[], c: number) => r[c] || "";
    let codeCol = -1, codeScore = 0;
    for (let c = 0; c < width; c++) {
      const s = grid.reduce((a, r) => { const v = normCode(at(r, c)); return a + (!v ? 0 : codes.has(v) ? 2 : CODE_RE.test(v) ? 1 : 0); }, 0);
      if (s > codeScore) { codeScore = s; codeCol = c; }
    }
    // le nom peut être dans une colonne ou dans deux (nom, prénom)
    let nameCols: number[] = [], nameScore = 0;
    for (let c = 0; c < width; c++) for (const pair of [[c], [c, c + 1]]) {
      const s = grid.reduce((a, r) => a + (keys.has(nameKey(pair.map((k) => at(r, k)).join(" "))) ? 1 : 0), 0);
      if (s > nameScore) { nameScore = s; nameCols = pair; }
    }
    if (!nameScore) {
      // aucun nom reconnu : on se fie aux titres
      for (const r of grid.slice(0, 40)) {
        const c = r.findIndex((v, k) => k !== codeCol && NAME_RE.test(v) && v.length < 40);
        if (c < 0) continue;
        nameCols = /^(?:nom|last name|surname|النسب)$/i.test(at(r, c)) && /pr[ée]nom|first|الاسم/i.test(at(r, c + 1)) ? [c, c + 1] : [c];
        nameScore = 0.5;
        break;
      }
    }
    const score = codeScore + nameScore * 2;
    if (score > 0 && (!best || score > best.score)) best = { score, name, grid, codeCol, nameCols };
  }
  if (!best) throw new Error("NO_STUDENTS");

  const { grid, codeCol, nameCols } = best;
  const cell = (r: number, c: number) => grid[r]?.[c] || "";
  const nameAt = (r: number) => nameCols.map((c) => cell(r, c)).join(" ").trim();
  const known = (r: number) => (codeCol >= 0 && (codes.has(normCode(cell(r, codeCol))) || CODE_RE.test(normCode(cell(r, codeCol))))) || (nameCols.length > 0 && keys.has(nameKey(nameAt(r))));
  // titres : la ligne la plus basse, au-dessus des élèves reconnus, qui annonce le nom ou le code
  let firstKnown = grid.findIndex((_, r) => known(r));
  if (firstKnown < 0) firstKnown = grid.length;
  let header = -1;
  for (let r = Math.min(firstKnown, grid.length) - 1; r >= 0 && header < 0; r--) {
    const line = [...nameCols, ...(codeCol >= 0 ? [codeCol] : [])].map((c) => cell(r, c));
    if (line.some((v) => v.length < 40 && (NAME_RE.test(v) || /massar|code|cne|مسار|رمز|رقم/i.test(v)))) header = r;
  }
  const start = header >= 0 ? header + 1 : Math.min(firstKnown, grid.length);
  const rows: SheetRow[] = [];
  let lastHead = header;
  for (let r = start; r < grid.length; r++) {
    const name = nameAt(r);
    const code = codeCol >= 0 ? normCode(cell(r, codeCol)) : "";
    if (!known(r)) {
      // deuxième ligne de titres (« Note » fusionnée au-dessus de « /20 »)
      if (!rows.length && !name && !code) { if (grid[r].some(Boolean)) lastHead = r; continue; }
      if (!/\p{L}{2,}/u.test(name) || SUMMARY_ROW.test(nameTokens(name).join(" ")) || SUMMARY_ROW.test(name)) continue;
    }
    rows.push({ row: r + 1, code, name, cells: grid[r] });
  }
  if (!rows.length) throw new Error("NO_STUDENTS");

  const width = Math.max(...rows.map((r) => r.cells.length), grid[header]?.length || 0);
  const title = (c: number) => {
    const t: string[] = [];
    for (let r = Math.max(0, header); header >= 0 && r <= lastHead; r++) if (cell(r, c) && !t.includes(cell(r, c))) t.push(cell(r, c));
    return t.join(" ").replace(/\s+/g, " ").slice(0, 60);
  };
  const columns: SheetColumn[] = [];
  for (let c = 0; c < width; c++) {
    const label = title(c);
    const values = rows.map((r) => r.cells[c] || "").filter(Boolean);
    let kind: SheetColumn["kind"] = "other";
    const nums = values.filter((v) => typeof num(v) === "number").length;
    const sts = values.filter((v) => num(v) === undefined && statusOf(v)).length;
    // colonne de rangs : 1, 2, 3… sans titre de note
    const ranks = values.length > 2 && values.every((v, i) => Number(v) === i + 1) && !TOTAL_RE.test(label);
    if (c === codeCol) kind = "code";
    else if (nameCols.includes(c)) kind = "name";
    else if (STATUS_RE.test(label) && !nums) kind = "status";
    else if (SKIP_COL.test(label) || ranks) kind = "other";
    else if (nums && nums + sts >= values.length * 0.6 && values.every((v) => (num(v) || 0) <= 200)) kind = "number";
    else if (!values.length && (TOTAL_RE.test(label) || EX_Q.test(label) || Q_ONLY.test(label))) kind = "number";
    else if (sts && sts === values.length) kind = "status";
    if (!label && !values.length) continue;
    columns.push({ index: c, label, kind });
  }
  const numbers = columns.filter((c) => c.kind === "number");
  const itemCols = matchItems(numbers, exam.items);
  const free = numbers.filter((c) => !itemCols.includes(c.index) && !EX_Q.test(c.label));
  const filled = (c: SheetColumn) => rows.some((r) => r.cells[c.index]);
  const total = free.find((c) => TOTAL_RE.test(c.label) && filled(c)) || free.find(filled) || free.find((c) => TOTAL_RE.test(c.label));
  if (!numbers.length) throw new Error("NO_MARKS");
  return {
    fileName: file.name, sheetName: best.name, columns, rows, itemCols,
    statusCol: columns.find((c) => c.kind === "status")?.index ?? -1,
    totalCol: total?.index ?? -1,
    totalOn20: exam.total !== 20 && /\/\s*20(?!\d)|sur 20|على 20/.test(total?.label || ""),
  };
}

function matchItems(cols: SheetColumn[], items: PaperItem[]): number[] {
  const out = items.map(() => -1);
  cols.forEach((c) => {
    const m = EX_Q.exec(c.label);
    if (!m) return;
    const i = items.findIndex((it) => it.ex === Number(m[1]) && it.q === Number(m[2]));
    if (i >= 0 && out[i] < 0) out[i] = c.index;
  });
  if (out.some((x) => x >= 0)) return out;
  // « Q1, Q2, … » numérotées d'un bout à l'autre du sujet, sans numéro d'exercice
  const qs = cols.map((c) => ({ c, m: Q_ONLY.exec(c.label) })).filter((x) => x.m);
  if (qs.length === items.length && qs.every((x, i) => Number(x.m![1]) === i + 1)) return qs.map((x) => x.c.index);
  return out;
}

// ---------- association aux élèves ----------
export type MatchHow = "code" | "name" | "manual";
export interface RowMatch {
  row: SheetRow;
  student: RoomStudent | null;
  how: MatchHow | null;
  /** élève au nom presque identique, à confirmer par le professeur */
  close: RoomStudent | null;
  /** le code correspond mais le nom écrit est tout autre */
  nameDiffers: boolean;
  /** deux lignes du fichier pour le même élève */
  duplicate: boolean;
  /** élève reconnu, mais le professeur a choisi de ne pas importer la ligne */
  skipped: boolean;
}

function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
const isArabic = (s: string) => /[\u0621-\u064a]/.test(s);

/** manual : numéro de ligne → id de l'élève, ou « » pour ne pas importer la ligne */
export function matchRows(rows: SheetRow[], students: RoomStudent[], manual: Record<number, string>): RowMatch[] {
  const byCode = new Map(students.filter((s) => s.username).map((s) => [normCode(s.username), s]));
  const byName = new Map<string, RoomStudent | null>();
  // deux élèves du même nom : jamais associés par le nom
  students.forEach((s) => { const k = nameKey(s.name || ""); if (k) byName.set(k, byName.has(k) ? null : s); });
  const out: RowMatch[] = rows.map((row) => {
    const base = { row, close: null, nameDiffers: false, duplicate: false, skipped: false };
    if (row.row in manual) { const s = students.find((x) => x.id === manual[row.row]) || null; return { ...base, student: s, how: s ? "manual" : null, skipped: !s && !!((row.code && byCode.get(row.code)) || byName.get(nameKey(row.name))) }; }
    const c = row.code ? byCode.get(row.code) : undefined;
    if (c) {
      const a = nameTokens(row.name), b = nameTokens(c.name || "");
      const differs = a.length > 0 && b.length > 0 && isArabic(row.name) === isArabic(c.name || "") && !a.some((x) => b.some((y) => distance(x, y, 1) <= 1));
      return { ...base, student: c, how: "code", nameDiffers: differs };
    }
    const n = byName.get(nameKey(row.name));
    // un code Massar différent dans la fiche de l'élève : même nom, autre personne possible
    const otherCode = n && row.code && CODE_RE.test(row.code) && CODE_RE.test(normCode(n.username));
    if (n && !otherCode) return { ...base, student: n, how: "name" };
    return { ...base, student: null, how: null, close: n || null };
  });
  const taken = new Set(out.map((m) => m.student?.id).filter(Boolean));
  const free = students.filter((s) => !taken.has(s.id));
  out.forEach((m) => {
    if (m.student || m.row.row in manual) return;
    if (m.close) { if (taken.has(m.close.id)) m.close = null; return; }
    const a = nameTokens(m.row.name), at = tightKey(m.row.name);
    const near = free.filter((s) => {
      const b = nameTokens(s.name || "");
      const [short, long] = a.length <= b.length ? [a, b] : [b, a];
      const inside = short.length >= 2 && short.every((x) => long.includes(x));
      const typo = a.length > 0 && distance([...a].sort().join(" "), [...b].sort().join(" "), 2) <= 2;
      return at !== "" && (at === tightKey(s.name || "") || inside || typo);
    });
    if (near.length === 1) m.close = near[0];
  });
  const count = new Map<string, number>();
  out.forEach((m) => m.student && count.set(m.student.id, (count.get(m.student.id) || 0) + 1));
  out.forEach((m) => { m.duplicate = !!m.student && count.get(m.student.id)! > 1; });
  return out;
}

// ---------- lecture des notes ----------
export interface ImportChoice { mode: "total" | "items"; totalCol: number; totalOn20: boolean; statusCol: number; itemCols: number[] }
export interface RowValue {
  /** null : rien à importer sur cette ligne */
  mark: PaperMark | null;
  /** cases refusées : « Ex1 · Q2 : 7 » */
  invalid: string[];
}

export function readRow(row: SheetRow, ch: ImportChoice, exam: Pick<PaperExam, "items" | "total">): RowValue {
  const n = exam.items.length;
  const invalid: string[] = [];
  const blank = Array<number | null>(n).fill(null);
  let status = ch.statusCol >= 0 ? statusOf(row.cells[ch.statusCol] || "") : null;
  const read = (c: number, max: number, label: string): number | null => {
    const raw = c >= 0 ? row.cells[c] || "" : "";
    const v = num(raw);
    if (v === null) return null;
    if (v === undefined) {
      const s = statusOf(raw);
      if (s) { if (!status || status === "present") status = s; } else invalid.push(label ? `${label} : ${raw}` : raw);
      return null;
    }
    if (v > max + 1e-9) { invalid.push(label ? `${label} : ${raw}` : raw); return null; }
    return r2(v);
  };
  let points = blank, total: number | null = null;
  if (ch.mode === "items") points = exam.items.map((it, i) => read(ch.itemCols[i], it.pts, itemLabel(it)));
  const any = points.some((p) => p !== null);
  if (any) total = sumPoints(points);
  else if (ch.totalCol >= 0 && !invalid.length) {
    const v = read(ch.totalCol, ch.totalOn20 ? 20 : exam.total, "");
    total = v === null ? null : ch.totalOn20 ? r2((v * exam.total) / 20) : v;
  }
  // une note refusée n'est jamais importée à moitié
  if (invalid.length) return { mark: null, invalid };
  // « absent » avec une copie notée : le fichier se contredit
  if ((status === "absent" || status === "excused") && (any || (total !== null && total > 0))) return { mark: null, invalid: [`${(ch.statusCol >= 0 && row.cells[ch.statusCol]) || "abs"} + ${total ?? partialSum(points)}`] };
  if (status === "absent" || status === "excused") return { mark: { status, points: blank, total: null }, invalid };
  if (!any && total === null) return { mark: null, invalid };
  return { mark: { status: status === "makeup" ? "makeup" : "present", points, total }, invalid };
}

export const markIsEmpty = (m: PaperMark | undefined) => !m || (m.status === "present" && m.total === null && m.points.every((p) => p === null));
export const sameMark = (a: PaperMark, b: PaperMark) =>
  a.status === b.status && (a.total ?? null) === (b.total ?? null) && a.points.every((p, i) => (p ?? null) === (b.points[i] ?? null));

// ---------- fichier à remplir ----------
export async function downloadMarksTemplate(exam: PaperExam, students: RoomStudent[], marks: Map<string, PaperMark>, lang: "fr" | "ar" | "en"): Promise<void> {
  const XLSX = await loadXlsx();
  const t = (fr: string, ar: string, en: string) => (lang === "ar" ? ar : lang === "en" ? en : fr);
  const n = exam.items.length;
  const pts = (v: number) => (lang === "en" ? String(v) : String(v).replace(".", ","));
  const head = [
    t("Code Massar", "رمز مسار", "Massar code"), t("Nom et prénom", "الاسم والنسب", "Full name"), t("Présence", "الحضور", "Attendance"),
    ...exam.items.map((it) => `${itemLabel(it, lang).replace(" · ", " ")} (/${pts(it.pts)})`),
    t(`Note totale (/${pts(exam.total)})`, `النقطة الإجمالية (/${pts(exam.total)})`, `Total mark (/${pts(exam.total)})`),
  ];
  const word: Record<MarkStatus, string> = {
    present: "", absent: t("Absent", "غائب", "Absent"), excused: t("Justifié", "غياب مبرر", "Justified"), makeup: t("Rattrapé", "استدرك", "Made up"),
  };
  const body = students.map((s) => {
    const m = marks.get(s.id);
    return [s.username || "", s.name || "", m ? word[m.status] : "", ...exam.items.map((_, i) => m?.points[i] ?? ""), m?.total ?? ""];
  });
  const ws = XLSX.utils.aoa_to_sheet([head, ...body]);
  if (n) {
    // total calculé par Excel ; il peut aussi être remplacé par une note tapée directement
    const last = XLSX.utils.encode_col(2 + n);
    students.forEach((s, i) => {
      const m = marks.get(s.id);
      if (m && m.total !== null && m.points.every((p) => p === null)) return;
      const r = i + 2;
      const range = `D${r}:${last}${r}`;
      ws[`${XLSX.utils.encode_col(3 + n)}${r}`] = { t: m?.total != null ? "n" : "s", v: m?.total ?? "", f: `IF(COUNT(${range})=0,"",SUM(${range}))` };
    });
  }
  ws["!cols"] = [{ wch: 14 }, { wch: 30 }, { wch: 12 }, ...exam.items.map(() => ({ wch: 13 })), { wch: 18 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, t("Notes", "النقط", "Marks"));
  if (lang === "ar") wb.Workbook = { Views: [{ RTL: true }] };
  await downloadExcelFile(wb, `${t("notes", "نقط", "marks")}_${exam.title}`.replace(/[\\/:*?"<>|]+/g, " ").trim() + ".xlsx");
}
