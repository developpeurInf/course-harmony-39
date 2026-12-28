/**
 * Remplit le fichier Excel exporté de Massar : chaque note est écrite sur la ligne qui porte le
 * code Massar de l'élève. Seules les cellules de notes sont modifiées, directement dans le XML du
 * classeur : la mise en forme, les identifiants cachés, la protection et le nom du fichier restent
 * ceux de Massar, pour que l'importation soit acceptée.
 * Le fichier est traité dans le navigateur, il n'est envoyé nulle part.
 */
import type JSZip from "jszip";

/** jszip n'est chargé qu'à la lecture d'un fichier Massar */
const loadZip = async () => (await import("jszip")).default;

export interface MassarColumn { col: string; header: string; filled: number; suggested: boolean }
export interface MassarRow { row: number; code: string; name: string }
export interface MassarSheet {
  fileName: string;
  sheetName: string;
  sheetPath: string;
  rows: MassarRow[];
  columns: MassarColumn[];
  /** texte affiché de chaque cellule, par référence (« G18 ») */
  cells: Map<string, string>;
  zip: JSZip;
  xml: string;
}
export type MassarError = "NOT_XLSX" | "NO_CODES";

const CODE_RE = /^[A-Z]\d{9}$/;
export const normCode = (s: string | null | undefined) => (s || "").replace(/[\s\u200e\u200f]/g, "").toUpperCase();

export const colToNum = (c: string) => [...c].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);
export const numToCol = (n: number) => {
  let s = "";
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
const splitRef = (r: string) => { const m = /^([A-Z]+)(\d+)$/.exec(r); return m ? { col: m[1], row: Number(m[2]) } : null; };

const parse = (xml: string) => new DOMParser().parseFromString(xml, "application/xml");
const tags = (n: Document | Element, name: string) => Array.from(n.getElementsByTagNameNS("*", name));
/** texte d'une chaîne partagée ou en ligne, sans les annotations phonétiques */
const textOf = (n: Element) => tags(n, "t").filter((t) => (t.parentNode as Element)?.localName !== "rPh").map((t) => t.textContent || "").join("");

/** Ouvre le fichier et repère la feuille, les codes des élèves et les colonnes de notes possibles */
export async function readMassarFile(file: File, classCodes: string[]): Promise<MassarSheet> {
  let zip: JSZip;
  try { zip = await (await loadZip()).loadAsync(await file.arrayBuffer()); } catch { throw new Error("NOT_XLSX"); }
  const read = async (p: string) => (zip.file(p) ? zip.file(p)!.async("string") : null);
  const wb = await read("xl/workbook.xml");
  const rels = await read("xl/_rels/workbook.xml.rels");
  if (!wb || !rels) throw new Error("NOT_XLSX");
  const sst = await read("xl/sharedStrings.xml");
  const shared = sst ? tags(parse(sst), "si").map(textOf) : [];
  const target = new Map(tags(parse(rels), "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target") || ""]));
  const known = new Set(classCodes.map(normCode).filter(Boolean));

  let best: MassarSheet | null = null;
  let bestScore = 0;
  for (const s of tags(parse(wb), "sheet")) {
    const rid = s.getAttribute("r:id") || s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    const t = target.get(rid) || "";
    const path = t.startsWith("/") ? t.slice(1) : `xl/${t}`;
    const xml = await read(path);
    if (!xml) continue;
    const cells = new Map<string, string>();
    for (const c of tags(parse(xml), "c")) {
      const ref = c.getAttribute("r");
      if (!ref) continue;
      const v = tags(c, "v")[0]?.textContent ?? "";
      const type = c.getAttribute("t");
      const text = type === "s" ? shared[Number(v)] ?? "" : type === "inlineStr" ? textOf(c) : v;
      if (text.trim()) cells.set(ref, text.trim());
    }
    // colonne des codes : celle qui contient le plus de codes (ceux de la classe comptent double)
    const byCol = new Map<string, { score: number; rows: { row: number; code: string }[] }>();
    cells.forEach((text, ref) => {
      const code = normCode(text);
      const inClass = known.has(code);
      if (!inClass && !CODE_RE.test(code)) return;
      const p = splitRef(ref)!;
      const e = byCol.get(p.col) || { score: 0, rows: [] };
      e.score += inClass ? 2 : 1;
      e.rows.push({ row: p.row, code });
      byCol.set(p.col, e);
    });
    const [codeCol, info] = [...byCol.entries()].sort((a, b) => b[1].score - a[1].score)[0] || [];
    if (!codeCol || !info || info.score <= bestScore) continue;
    bestScore = info.score;
    const rows = info.rows.sort((a, b) => a.row - b.row);
    best = { fileName: file.name, sheetName: s.getAttribute("name") || "", sheetPath: path, zip, xml, cells, ...describe(cells, codeCol, rows, tags(parse(xml), "mergeCell").map((m) => m.getAttribute("ref") || "")) };
  }
  if (!best) throw new Error("NO_CODES");
  return best;
}

const isNum = (t: string) => /^\d{1,3}([.,]\d+)?$/.test(t);

function describe(cells: Map<string, string>, codeCol: string, codeRows: { row: number; code: string }[], merges: string[]) {
  const first = codeRows[0].row;
  const cc = colToNum(codeCol);
  let maxCol = cc;
  cells.forEach((_, ref) => { const p = splitRef(ref); if (p && p.row >= first - 4) maxCol = Math.max(maxCol, colToNum(p.col)); });
  const values = (col: string) => codeRows.map((r) => cells.get(`${col}${r.row}`) || "").filter(Boolean);
  // nom : première colonne après le code qui contient du texte (pas une date ni un nombre)
  let nameCol = "";
  for (let i = cc + 1; i <= maxCol && !nameCol; i++) {
    const v = values(numToCol(i));
    if (v.length >= codeRows.length / 2 && v.every((x) => /\p{L}{2,}/u.test(x))) nameCol = numToCol(i);
  }
  // une cellule fusionnée porte son texte dans sa première case
  const boxes = merges.map((m) => m.split(":").map(splitRef)).filter((b) => b[0] && b[1]) as { col: string; row: number }[][];
  const mergedText = (i: number, row: number) => {
    const b = boxes.find(([a, z]) => row >= a.row && row <= z.row && i >= colToNum(a.col) && i <= colToNum(z.col));
    return b ? cells.get(`${b[0].col}${b[0].row}`) : undefined;
  };
  const header = (i: number) => {
    // titres sur les trois lignes au-dessus de la liste
    const own: string[] = [];
    for (let r = first - 1; r >= Math.max(1, first - 3); r--) {
      const t = cells.get(`${numToCol(i)}${r}`) || mergedText(i, r);
      if (t && !own.includes(t)) own.unshift(t);
    }
    return own.join(" · ").slice(0, 80);
  };
  const columns: MassarColumn[] = [];
  for (let i = cc + 1; i <= Math.min(maxCol + 1, cc + 40); i++) {
    const col = numToCol(i);
    if (col === nameCol) continue;
    const v = values(col);
    const h = header(i);
    // colonne de notes : vide ou nombres jusqu'à 100 ; les dates et les remarques sont écartées
    if (!v.every((x) => isNum(x) && Number(x.replace(",", ".")) <= 100)) continue;
    if (!h && !v.length) continue;
    const last = h.split(" · ").pop() || "";
    const remark = /ملاحظ|observ|remarqu|تاريخ|ازدياد|naissance/i.test(last);
    if (remark) continue;
    columns.push({ col, header: h, filled: v.length, suggested: /نقط|note|فرض|contr[oô]le|devoir/i.test(h) });
  }
  return { rows: codeRows.map((r) => ({ ...r, name: nameCol ? cells.get(`${nameCol}${r.row}`) || "" : "" })), columns };
}

const escXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** écrit un nombre dans une cellule existante ou nouvelle, sans toucher au reste de la feuille */
export function setNumber(xml: string, ref: string, value: number): string {
  const p = splitRef(ref)!;
  const rowRe = new RegExp(`<((?:\\w+:)?)row\\b(?=[^>]*\\sr="${p.row}")[^>]*?(/>|>[\\s\\S]*?</\\1row>)`);
  const m = rowRe.exec(xml);
  if (!m) throw new Error("ROW_NOT_FOUND");
  const px = m[1];
  let rowXml = m[0];
  if (m[2] === "/>") rowXml = `${rowXml.slice(0, -2)}></${px}row>`;
  const cellRe = new RegExp(`<${px}c\\b(?=[^>]*\\sr="${ref}")([^>]*?)(/>|>[\\s\\S]*?</${px}c>)`);
  const cm = cellRe.exec(rowXml);
  const v = `<${px}v>${value}</${px}v>`;
  if (cm) {
    const attrs = cm[1].replace(/\st="[^"]*"/, "");
    rowXml = rowXml.slice(0, cm.index) + `<${px}c${attrs}>${v}</${px}c>` + rowXml.slice(cm.index + cm[0].length);
  } else {
    // nouvelle cellule, à sa place dans l'ordre des colonnes
    const all = [...rowXml.matchAll(new RegExp(`<${px}c\\b[^>]*?\\sr="([A-Z]+)\\d+"`, "g"))];
    const after = all.find((x) => colToNum(x[1]) > colToNum(p.col));
    const at = after ? after.index! : rowXml.lastIndexOf(`</${px}row>`);
    rowXml = `${rowXml.slice(0, at)}<${px}c r="${escXml(ref)}">${v}</${px}c>${rowXml.slice(at)}`;
  }
  return xml.slice(0, m.index) + rowXml + xml.slice(m.index + m[0].length);
}

/** Classeur rempli : `notes` associe un numéro de ligne à une note */
export async function fillMassarFile(s: MassarSheet, col: string, notes: Map<number, number>): Promise<Blob> {
  let xml = s.xml;
  notes.forEach((v, row) => { xml = setNumber(xml, `${col}${row}`, v); });
  // on repart d'une copie : l'original reste intact si le professeur change de colonne
  const out = await (await loadZip()).loadAsync(await s.zip.generateAsync({ type: "arraybuffer" }));
  out.file(s.sheetPath, xml);
  // les totaux éventuels sont recalculés à l'ouverture
  if (out.file("xl/calcChain.xml") && s.xml.includes("<f") && [...notes.keys()].some((r) => new RegExp(`r="${col}${r}"[^>]*>\\s*<(?:\\w+:)?f`).test(s.xml))) {
    out.remove("xl/calcChain.xml");
    const ct = await out.file("[Content_Types].xml")!.async("string");
    out.file("[Content_Types].xml", ct.replace(/<Override[^>]*calcChain[^>]*\/>/, ""));
    const rp = "xl/_rels/workbook.xml.rels";
    const rl = await out.file(rp)!.async("string");
    out.file(rp, rl.replace(/<Relationship\b[^>]*calcChain[^>]*\/>/, ""));
  }
  return out.generateAsync({ type: "blob", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
