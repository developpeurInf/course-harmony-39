import type { Direction, DirectionPlan, EventKind, Trip, TripStop } from "./types";

type L = (fr: string, ar: string, en: string) => string;
export const TZ = "Africa/Casablanca";

export const hm = (d: string | number | Date | null | undefined) =>
  d ? new Date(d).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }) : "—";
export const dayMonth = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: TZ });
export const minutesTo = (iso: string, now: number) => Math.max(0, Math.round((new Date(iso).getTime() - now) / 60000));
export const km = (m: number) => (m / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
export const mins = (s: number) => Math.max(1, Math.round(s / 60));

export const directionLabel = (d: Direction, l: L) => (d === "to" ? l("Aller vers l'école", "الذهاب إلى المدرسة", "To school") : l("Retour à la maison", "العودة إلى المنزل", "Back home"));
export const shortDirection = (d: Direction, l: L) => (d === "to" ? l("Aller", "ذهاب", "To school") : l("Retour", "إياب", "Return"));

export const WEEKDAYS: [string, string, string][] = [["Lun", "الإثنين", "Mon"], ["Mar", "الثلاثاء", "Tue"], ["Mer", "الأربعاء", "Wed"], ["Jeu", "الخميس", "Thu"], ["Ven", "الجمعة", "Fri"], ["Sam", "السبت", "Sat"], ["Dim", "الأحد", "Sun"]];

export const eventLabel = (k: EventKind, l: L) => ({
  sos: l("URGENCE", "حالة طارئة", "EMERGENCY"), breakdown: l("Panne", "عطب", "Breakdown"), traffic: l("Embouteillage", "ازدحام", "Traffic jam"),
  other: l("Signalement", "إشعار", "Report"), speed: l("Vitesse élevée", "سرعة مفرطة", "Speeding"), late: l("Retard", "تأخر", "Late"),
}[k]);

export const ago = (iso: string | null, now: number, l: L) => {
  if (!iso) return l("jamais", "أبدا", "never");
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return l(`il y a ${s} s`, `قبل ${s} ث`, `${s}s ago`);
  if (s < 3600) return l(`il y a ${Math.round(s / 60)} min`, `قبل ${Math.round(s / 60)} د`, `${Math.round(s / 60)} min ago`);
  if (s < 86400) return l(`il y a ${Math.round(s / 3600)} h`, `قبل ${Math.round(s / 3600)} س`, `${Math.round(s / 3600)} h ago`);
  return l(`il y a ${Math.round(s / 86400)} j`, `قبل ${Math.round(s / 86400)} يوم`, `${Math.round(s / 86400)} d ago`);
};

/** Un arrêt = plusieurs élèves au même endroit */
export interface TripGroup { pos: number; lat: number; lng: number; stops: TripStop[]; open: boolean }
export const openStatus = (t: Pick<Trip, "direction">) => (t.direction === "to" ? "waiting" : "boarded");
export function groupsOf(t: Trip): TripGroup[] {
  const map = new Map<number, TripGroup>();
  for (const s of t.stops) {
    const g = map.get(s.pos) || { pos: s.pos, lat: s.lat, lng: s.lng, stops: [], open: false };
    g.stops.push(s);
    if (s.status === openStatus(t)) g.open = true;
    map.set(s.pos, g);
  }
  return [...map.values()].sort((a, b) => a.pos - b.pos);
}
export const aboard = (t: Trip) => t.stops.filter((s) => s.status === "boarded").length;

/** Heure prévue à chaque arrêt pour un passage à cette heure (même calcul que la base) */
export function stopTime(plan: DirectionPlan, cum: number, at: string, direction: Direction, margin: number) {
  const [h, m] = at.split(":").map(Number);
  const t = Math.round(h * 60 + m + (direction === "to" ? -margin - (plan.duration - cum) / 60 : 5 + cum / 60));
  const x = ((t % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
}
