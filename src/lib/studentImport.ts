/**
 * Liste d'élèves dans un fichier Excel / CSV ou collée depuis un tableau : repère la colonne du
 * code Massar (ou de l'identifiant), le nom et le prénom, et une éventuelle colonne de classe.
 * Le fichier est lu dans le navigateur, il n'est envoyé nulle part.
 */
import { normCode } from "@/lib/massarFile";

export interface ImportedStudent { name: string; username: string; className: string; password: string }

const CODE_RE = /^[A-Z]\d{9}$/;
const HEAD = {
  username: /code|massar|identifiant|username|login|رمز|مسار|المعرف/i,
  first: /pr[ée]nom|first|الاسم الشخصي/i,
  last: /^nom$|nom de famille|last|النسب|الاسم العائلي/i,
  name: /nom|name|[ée]l[èe]ve|[اإ]سم|التلميذ/i,
  className: /classe|class|القسم/i,
  password: /mot de passe|password|كلمة/i,
};
type Col = keyof typeof HEAD;

const cell = (v: unknown) => String(v ?? "").replace(/[\u200e\u200f\u00a0]/g, " ").replace(/\s+/g, " ").trim();
export const validUsername = (u: string) => /^[A-Za-z0-9._-]{3,60}$/.test(u);

/** Identifiant créé à partir du nom quand la liste n'a pas de code (« imane.elfassi », sinon « eleve4821 ») */
export function makeUsername(name: string, taken: Set<string>): string {
  const words = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, "").split(" ").filter(Boolean);
  const base = words.length ? (words.length > 1 ? `${words[0]}.${words.slice(1).join("")}` : words[0]).slice(0, 30) : "";
  const random = () => String(Math.floor(1000 + Math.random() * 9000));
  let u = base.length >= 3 ? base : `eleve${random()}`;
  while (taken.has(u)) u = `${base.length >= 3 ? base : "eleve"}${random()}`;
  taken.add(u);
  return u;
}

/** Lignes d'un tableau → élèves. Sans ligne de titres : le code est reconnu à sa forme, le reste est le nom. */
export function rowsToStudents(table: unknown[][]): ImportedStudent[] {
  const rows = table.map((r) => (r || []).map(cell));
  let head = -1;
  let cols: Partial<Record<Col, number>> = {};
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    // une ligne de titres : au moins deux cases remplies, dont un nom, et aucun code d'élève
    if (rows[i].filter(Boolean).length < 2 || rows[i].some((c) => CODE_RE.test(normCode(c)))) continue;
    const found: Partial<Record<Col, number>> = {};
    rows[i].forEach((c, j) => {
      if (!c || c.length > 40) return;
      const kind = (["username", "first", "last", "className", "password", "name"] as Col[]).find((k) => HEAD[k].test(c));
      if (kind && found[kind] === undefined) found[kind] = j;
    });
    if (found.name !== undefined || found.last !== undefined || found.first !== undefined) { head = i; cols = found; break; }
  }
  const out: ImportedStudent[] = [];
  for (const r of rows.slice(head + 1)) {
    const at = (k: Col) => (cols[k] === undefined ? "" : r[cols[k]!] || "");
    const code = r.find((c) => CODE_RE.test(normCode(c)));
    let username = code ? normCode(code) : at("username");
    let name = [at("last"), at("first")].filter(Boolean).join(" ") || at("name");
    if (head < 0) {
      const text = r.filter((c) => c && c !== code && /\p{L}{2,}/u.test(c));
      name = text[0] || "";
      if (!code && text[1] && validUsername(text[1])) username = text[1];
    }
    if (!name || !/\p{L}/u.test(name)) continue;
    username = username.replace(/\s/g, "");
    out.push({ name, username: validUsername(username) ? username : "", className: at("className"), password: at("password") });
  }
  return out;
}

export async function readStudentsFile(file: File): Promise<ImportedStudent[]> {
  const m: any = await import("xlsx");
  const XLSX = m.default?.utils ? m.default : m;
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  let best: ImportedStudent[] = [];
  for (const n of wb.SheetNames) {
    const list = rowsToStudents(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: "" }));
    if (list.length > best.length) best = list;
  }
  return best;
}

export const textToStudents = (text: string) => rowsToStudents(text.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(/[;\t]/)));
