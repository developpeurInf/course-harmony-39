/**
 * Générateur d'emploi du temps : réglages de l'établissement et liste des séances à placer.
 * Aucune dépendance à React ni à la base : ces fichiers tournent aussi dans un Web Worker.
 */
export interface Period { s: string; e: string }
export type PlaceKind = "std" | "lab" | "info" | "sport" | "other";
export interface Place { id: string; name: string; kind: PlaceKind }

/** Un créneau s'écrit "jour:heure" : "1:0" = lundi, 1re heure de la grille */
export interface Grid { days: number[]; periods: Period[]; alt: Period[]; closed: string[] }
export interface Load {
  /** séances de la classe entière, en heures : [2, 2, 1] = 5 h par semaine */
  blocks: number[];
  /** séances en demi-groupe : [2] = 2 h pour le groupe 1 et 2 h pour le groupe 2 */
  half: number[];
  kind?: PlaceKind;
  /** salle imposée */
  place?: string;
  /** matière à placer de préférence le matin */
  morning?: boolean;
}
export interface TeacherRule { off?: string[]; avoid?: string[]; maxDay?: number; freeHalf?: number }
export interface ClassRule { off?: string[]; maxDay?: number; place?: string }
/** 0 = ignorer, 1 = si possible, 2 = important, 3 = très important */
export type Level = 0 | 1 | 2 | 3;
export interface Rules { classGaps: Level; teacherGaps: Level; spread: Level; morning: Level; balance: Level; lonely: Level; teacherMaxDay: number; classMaxDay: number }
export interface Config {
  v: 1; grid: Grid; places: Place[];
  loads: Record<string, Load>; teachers: Record<string, TeacherRule>; classes: Record<string, ClassRule>;
  rules: Rules;
}
export interface Room { id: string; subject: string | null; teacher_id: string | null; teacher: string | null }
export interface SchoolClass { id: string; name: string; level?: string | null; branch?: string | null; rooms: Room[] }

/** Une séance placée dans un brouillon */
export interface Placement { a: string; room: string; grp: 0 | 1 | 2; len: number; d: number; p: number; place: string; lock?: boolean }

const seq = (from: string, n: number, len = 60): Period[] => {
  const t0 = toMin(from);
  return Array.from({ length: n }, (_, i) => ({ s: toTime(t0 + i * len), e: toTime(t0 + (i + 1) * len) }));
};
export function toMin(t: string) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)); }
export function toTime(m: number) { return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; }

export const defaultGrid = (): Grid => ({
  days: [1, 2, 3, 4, 5, 6],
  periods: [...seq("08:30", 4), ...seq("14:30", 4)],
  alt: [...seq("09:00", 4, 45), ...seq("12:30", 4, 45)],
  // samedi après-midi libre
  closed: [4, 5, 6, 7].map((p) => `6:${p}`),
});
export const defaultConfig = (): Config => ({
  v: 1, grid: defaultGrid(), places: [], loads: {}, teachers: {}, classes: {},
  rules: { classGaps: 3, teacherGaps: 2, spread: 3, morning: 1, balance: 2, lonely: 2, teacherMaxDay: 6, classMaxDay: 8 },
});

/** Relit des réglages enregistrés, en complétant ce qui manque */
export function readConfig(raw: unknown): Config {
  const d = defaultConfig();
  if (!raw || typeof raw !== "object") return d;
  const c = raw as Partial<Config>;
  const okGrid = c.grid && Array.isArray(c.grid.periods) && c.grid.periods.length > 0 && Array.isArray(c.grid.days) && c.grid.days.length > 0;
  return {
    v: 1,
    grid: okGrid ? { days: c.grid!.days, periods: c.grid!.periods, alt: c.grid!.alt || [], closed: c.grid!.closed || [] } : d.grid,
    places: Array.isArray(c.places) ? c.places : [],
    loads: c.loads || {}, teachers: c.teachers || {}, classes: c.classes || {},
    rules: { ...d.rules, ...(c.rules || {}) },
  };
}

/** Une pause de plus de 30 minutes sépare deux demi-journées ; une récréation non */
export function halfDays(periods: Period[]): number[] {
  let h = 0;
  return periods.map((p, i) => (i > 0 && toMin(p.s) - toMin(periods[i - 1].e) > 30 ? ++h : h));
}

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** Type de salle habituel d'une matière */
export function subjectKind(subject: string | null): PlaceKind {
  const s = fold(subject || "");
  if (/\beps\b|sport|physical ed|education physique|البدنية/.test(s)) return "sport";
  if (/informatique|computer|معلوميات/.test(s)) return "info";
  return "std";
}
export const isScience = (subject: string | null) => /physi|chimi|\bsvt\b|vie et de la terre|life and earth|فيزياء|علوم الحياة/.test(fold(subject || ""));
const isMath = (subject: string | null) => /math|رياضيات/.test(fold(subject || ""));

/** Découpe un nombre d'heures en séances : 5 h → 2 + 2 + 1 */
export function splitHours(h: number, max = 2): number[] {
  const out: number[] = [];
  for (let n = Math.max(0, Math.round(h)); n > 0; n -= max) out.push(Math.min(max, n));
  return out;
}

/** Volume proposé au départ : indicatif, la direction le corrige selon la note de sa délégation */
export function suggestLoad(subject: string | null, level?: string | null): Load {
  const s = fold(subject || "");
  const lycee = level === "tc" || level === "1bac" || level === "2bac";
  const load = (h: number, extra: Partial<Load> = {}): Load => ({ blocks: splitHours(h), half: [], ...extra });
  if (isMath(subject)) return load(level === "2bac" || level === "1bac" || level === "tc" ? 5 : 4, { morning: true });
  if (/physi|chimi|فيزياء/.test(s)) return lycee ? load(4) : load(2);
  if (isScience(subject)) return lycee ? load(3) : load(2);
  if (/arabe|arabic|اللغة العربية/.test(s)) return lycee ? load(2) : load(4);
  if (/francais|french|فرنسية/.test(s)) return load(4);
  if (/anglais|english|نجليزية/.test(s)) return lycee ? load(3) : load(2);
  return load(2);
}

export const loadHours = (l?: Load) => (l ? l.blocks.reduce((a, b) => a + b, 0) + l.half.reduce((a, b) => a + b, 0) : 0);
/** Heures du professeur : une séance en demi-groupe est donnée deux fois */
export const teacherHours = (l?: Load) => (l ? l.blocks.reduce((a, b) => a + b, 0) + 2 * l.half.reduce((a, b) => a + b, 0) : 0);

export interface Act {
  id: string; room: string; cls: number; tch: number; grp: 0 | 1 | 2; len: number; subject: string;
  /** salles possibles (numéros) ; null = pas de contrainte de salle */
  places: number[] | null;
  morning: boolean;
  /** débuts possibles : créneaux ouverts, professeur et classe disponibles */
  starts: number[];
  /** numéro de l'affectation, pour répartir une matière sur la semaine */
  asg: number;
}
export interface Model {
  days: number[]; D: number; P: number; half: number[]; halves: number;
  acts: Act[]; byId: Map<string, number>;
  classes: { id: string; name: string; off: Uint8Array; maxDay: number; home: number; split: boolean }[];
  teachers: { id: string; name: string; off: Uint8Array; avoid: Uint8Array; maxDay: number; freeHalf: number; openHalves: number }[];
  places: Place[]; closed: Uint8Array; asgCount: number; rules: Rules;
  /** le bloc de `len` heures commençant à p tient-il dans une demi-journée ? */
  fits: (p: number, len: number) => boolean;
}

export function buildModel(cfg: Config, classes: SchoolClass[]): Model {
  const { days, periods } = cfg.grid;
  const D = days.length, P = periods.length, S = D * P;
  const half = halfDays(periods);
  const slots = (list?: string[]) => {
    const out = new Uint8Array(S);
    for (const k of list || []) {
      const [d, p] = k.split(":").map(Number);
      const i = days.indexOf(d);
      if (i >= 0 && p < P) out[i * P + p] = 1;
    }
    return out;
  };
  const closed = slots(cfg.grid.closed);
  const halves = half[P - 1] + 1;
  const fits = (p: number, len: number) => p + len <= P && half[p] === half[p + len - 1];
  const placeIdx = new Map(cfg.places.map((p, i) => [p.id, i]));
  const kinds = new Map<PlaceKind, number[]>();
  cfg.places.forEach((p, i) => kinds.set(p.kind, [...(kinds.get(p.kind) || []), i]));

  const model: Model = {
    days, D, P, half, halves, acts: [], byId: new Map(), classes: [], teachers: [], places: cfg.places, closed, asgCount: 0, rules: cfg.rules, fits,
  };
  const tIdx = new Map<string, number>();
  for (const c of classes) {
    const rule = cfg.classes[c.id] || {};
    const cls = model.classes.length;
    model.classes.push({
      id: c.id, name: c.name, off: slots(rule.off), maxDay: rule.maxDay || cfg.rules.classMaxDay || P,
      home: placeIdx.get(rule.place || "") ?? -1, split: false,
    });
    for (const r of c.rooms) {
      const load = cfg.loads[r.id];
      if (!load || !r.teacher_id) continue;
      let tch = tIdx.get(r.teacher_id);
      if (tch === undefined) {
        const t = cfg.teachers[r.teacher_id] || {};
        const off = slots(t.off);
        tch = model.teachers.length;
        tIdx.set(r.teacher_id, tch);
        let openHalves = 0;
        for (let d = 0; d < D; d++) for (let h = 0; h < halves; h++) if (half.some((x, p) => x === h && !closed[d * P + p] && !off[d * P + p])) openHalves++;
        model.teachers.push({ id: r.teacher_id, name: r.teacher || "", off, avoid: slots(t.avoid), maxDay: t.maxDay || cfg.rules.teacherMaxDay || P, freeHalf: t.freeHalf || 0, openHalves });
      }
      const asg = model.asgCount++;
      const add = (len: number, grp: 0 | 1 | 2, n: number) => {
        if (len < 1) return;
        const kind = load.kind || (grp && isScience(r.subject) && kinds.has("lab") ? "lab" : subjectKind(r.subject));
        const own = placeIdx.get(load.place || "");
        const places = own !== undefined ? [own] : kinds.get(kind) || null;
        const starts: number[] = [];
        const T = model.teachers[tch!], C = model.classes[cls];
        for (let d = 0; d < D; d++) for (let p = 0; p < P; p++) {
          if (!fits(p, len)) continue;
          let ok = true;
          for (let k = 0; k < len; k++) { const s = d * P + p + k; if (closed[s] || T.off[s] || C.off[s]) { ok = false; break; } }
          if (ok) starts.push(d * P + p);
        }
        const id = `${r.id}:${grp}:${n}`;
        model.byId.set(id, model.acts.length);
        model.acts.push({ id, room: r.id, cls, tch: tch!, grp, len, subject: r.subject || "", places, morning: !!load.morning, starts, asg });
      };
      load.blocks.forEach((len, i) => add(len, 0, i));
      load.half.forEach((len, i) => { add(len, 1, i); add(len, 2, i); model.classes[cls].split = true; });
    }
  }
  return model;
}
