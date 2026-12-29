/** Contrôles avant le calcul : dit ce qui rend l'emploi du temps impossible, et où le corriger */
import { loadHours, subjectKind, type Config, type Model, type PlaceKind, type SchoolClass } from "./model";

export type Text = [fr: string, ar: string, en: string];
export type Step = "hours" | "places" | "loads" | "teachers" | "classes";
export interface Issue { level: "error" | "warning"; step: Step; text: Text }

export const KIND_LABEL: Record<PlaceKind, Text> = {
  std: ["Salle ordinaire", "قاعة عادية", "Classroom"], lab: ["Laboratoire", "مختبر", "Laboratory"], info: ["Salle informatique", "قاعة المعلوميات", "Computer room"],
  sport: ["Terrain de sport", "ملعب رياضي", "Sports field"], other: ["Autre salle", "قاعة أخرى", "Other room"],
};

export function checkModel(cfg: Config, classes: SchoolClass[], m: Model): Issue[] {
  const out: Issue[] = [];
  const add = (level: Issue["level"], step: Step, fr: string, ar: string, en: string) => out.push({ level, step, text: [fr, ar, en] });
  const { D, P } = m;
  /** heures possibles sur la semaine, maximum par jour compris */
  const open = (off: Uint8Array, max: number) => {
    let n = 0;
    for (let d = 0; d < D; d++) { let k = 0; for (let s = d * P; s < (d + 1) * P; s++) if (!m.closed[s] && !off[s]) k++; n += Math.min(k, max); }
    return n;
  };
  if (!m.acts.length) add("error", "loads", "Aucune matière n'a d'heures : saisissez les volumes horaires.", "لا توجد ساعات لأي مادة: أدخل الحصص الأسبوعية.", "No subject has hours: enter the weekly hours.");

  for (const c of classes) {
    const empty = c.rooms.filter((r) => !loadHours(cfg.loads[r.id]));
    if (!c.rooms.length) add("warning", "loads", `${c.name} : aucun professeur affecté.`, `${c.name}: لم يُسند أي أستاذ.`, `${c.name}: no teacher assigned.`);
    else if (empty.length && m.acts.length) {
      const names = empty.map((r) => r.subject || "?").join(", ");
      add("warning", "loads", `${c.name} : heures à saisir pour ${names}.`, `${c.name}: ساعات ناقصة: ${names}.`, `${c.name}: hours missing for ${names}.`);
    }
  }
  m.classes.forEach((c, k) => {
    const can = open(c.off, c.maxDay);
    const need = Math.max(...[1, 2].map((g) => m.acts.reduce((n, a) => n + (a.cls === k && (!a.grp || a.grp === g) ? a.len : 0), 0)));
    if (need > can) add("error", "classes", `${c.name} : ${need} h à placer pour ${can} h possibles.`, `${c.name}: ${need} س مطلوبة و${can} س ممكنة فقط.`, `${c.name}: ${need} h needed, only ${can} h possible.`);
  });
  m.teachers.forEach((t, k) => {
    const can = open(t.off, t.maxDay), need = m.acts.reduce((n, a) => n + (a.tch === k ? a.len : 0), 0);
    if (need > can) add("error", "teachers", `${t.name} : ${need} h à donner pour ${can} h de disponibilité.`, `${t.name}: ${need} س للتدريس و${can} س متاحة فقط.`, `${t.name}: ${need} h to teach, only ${can} h available.`);
    else if (need > can * 0.9) add("warning", "teachers", `${t.name} : presque aucune marge (${need} h sur ${can} h possibles).`, `${t.name}: هامش ضيق جدا (${need} من ${can} س).`, `${t.name}: almost no slack (${need} h of ${can} h).`);
  });
  // salles : heures demandées par type (ou par salle imposée)
  const all = new Uint8Array(D * P), week = open(all, P), groups = new Map<string, { idx: number[]; need: number }>();
  for (const a of m.acts) if (a.places) { const k = a.places.join(); const g = groups.get(k) || { idx: a.places, need: 0 }; g.need += a.len; groups.set(k, g); }
  for (const { idx, need } of groups.values()) {
    const can = idx.length * week, p = m.places[idx[0]];
    const name: Text = idx.length === 1 ? [p.name, p.name, p.name] : KIND_LABEL[p.kind];
    if (need > can) add("error", "places", `${name[0]} : ${need} h demandées pour ${can} h possibles (${idx.length} salle${idx.length > 1 ? "s" : ""}).`, `${name[1]}: ${need} س مطلوبة و${can} س ممكنة (${idx.length}).`, `${name[2]}: ${need} h requested, ${can} h possible (${idx.length}).`);
  }
  const missing = new Set<PlaceKind>();
  if (cfg.places.length) for (const c of classes) for (const r of c.rooms) {
    const l = cfg.loads[r.id];
    if (loadHours(l) && !l.place) { const k = l.kind || subjectKind(r.subject); if (!cfg.places.some((p) => p.kind === k)) missing.add(k); }
  }
  for (const k of missing) add("warning", "places", `Aucune salle de type « ${KIND_LABEL[k][0]} » : ces séances seront placées sans salle.`, `لا توجد أي «${KIND_LABEL[k][1]}»: ستوضع هذه الحصص بدون قاعة.`, `No “${KIND_LABEL[k][2]}”: these lessons will have no room.`);
  const seen = new Set<string>();
  for (const a of m.acts) if (!a.starts.length) {
    const key = `${a.room}:${a.len}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const c = m.classes[a.cls].name, t = m.teachers[a.tch].name;
    add("error", "teachers", `${c}, ${a.subject} (${a.len} h) : aucun créneau commun avec ${t}.`, `${c}، ${a.subject} (${a.len} س): لا توجد فترة مشتركة مع ${t}.`, `${c}, ${a.subject} (${a.len} h): no common slot with ${t}.`);
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === "error" ? -1 : 1));
}
