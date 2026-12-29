/** Classement des professeurs libres pour remplacer une séance */
import { halfDays, toMin, type Config } from "./model";

export interface Sub { id: string; day: string; start: string; end: string; class_id: string; class: string; room_id: string; subject: string | null; grp: number | null; place: string | null; absent_id: string; absent: string | null; substitute_id: string | null; substitute: string | null; note?: string | null; stale?: boolean }
interface Lesson { id: string; weekday: number; start: string; end: string; teacher_id: string | null; subject: string | null; class_id: string }
interface Context {
  day: string; slots: Lesson[]; subs: Sub[]; teachers: { id: string; name: string; subjects: string[] }[]; cfg: Config;
  /** choisis à l'écran, pas encore enregistrés */
  taken?: { start: string; end: string; id: string }[];
}
export interface Candidate { id: string; name: string; same: boolean; here: boolean; count: number }

export function rankSubstitutes(s: Lesson, { day, slots, subs, teachers, cfg, taken = [] }: Context): Candidate[] {
  const over = (x: { start: string; end: string }) => x.start < s.end && x.end > s.start;
  const today = slots.filter((x) => x.weekday === s.weekday), month = day.slice(0, 7);
  const absent = new Set(subs.filter((x) => x.day === day && !x.stale).map((x) => x.absent_id));
  const pause = midday(cfg);
  return teachers.filter((t) => t.id !== s.teacher_id && !absent.has(t.id)
    && !today.some((x) => x.teacher_id === t.id && over(x))
    && !taken.some((x) => x.id === t.id && over(x))
    && !subs.some((x) => !x.stale && x.day === day && x.substitute_id === t.id && over(x) && !(x.start === s.start && x.class_id === s.class_id))
    && !unavailable(cfg, t.id, s)).map((t) => ({
    id: t.id, name: t.name,
    same: !!s.subject && t.subjects.includes(s.subject),
    here: today.some((x) => x.teacher_id === t.id && (toMin(x.start) < pause) === (toMin(s.start) < pause)),
    count: subs.filter((x) => x.substitute_id === t.id && x.day.startsWith(month)).length,
  })).sort((a, b) => Number(b.same) - Number(a.same) || Number(b.here) - Number(a.here) || a.count - b.count || a.name.localeCompare(b.name));
}

/** Début de la seconde demi-journée (en minutes) */
function midday(cfg: Config): number {
  const h = halfDays(cfg.grid.periods), i = h.findIndex((x) => x > 0);
  return i < 0 ? 13 * 60 : toMin(cfg.grid.periods[i].s);
}
function unavailable(cfg: Config, teacher: string, s: Lesson): boolean {
  const off = cfg.teachers[teacher]?.off || [];
  // l'emploi publié peut suivre les horaires normaux ou ceux du Ramadan
  const grid = [cfg.grid.periods, cfg.grid.alt].find((g) => g.some((p) => p.s === s.start)) || [];
  return grid.some((p, i) => p.s < s.end && p.e > s.start && off.includes(`${s.weekday}:${i}`));
}
