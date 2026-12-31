import type { LatLng } from "./types";

/** Distance à vol d'oiseau, en mètres */
export function dist(a: LatLng, b: LatLng) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const valid = (lat: number, lng: number): LatLng | null =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 85 && Math.abs(lng) <= 180 && (Math.abs(lat) > 0.01 || Math.abs(lng) > 0.01)
    ? { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 } : null;

/** Position écrite dans un texte : « 33.58, -7.61 », lien Google Maps ou partage WhatsApp */
export function parseLatLng(text: string): LatLng | null {
  let s = text.trim();
  try { s = decodeURIComponent(s); } catch { /* texte avec un % isolé */ }
  const n = "(-?\\d{1,3}(?:\\.\\d+)?)";
  // !3d…!4d… est le lieu choisi ; @… n'est que le centre de la carte
  for (const re of [`!3d${n}!4d${n}`, `[?&](?:q|query|ll|destination|daddr)=(?:loc:)?${n},[\\s+]*${n}`, `/(?:search|place|dir)/${n},[\\s+]*${n}`, `@${n},${n}`, `geo:${n},${n}`, `^${n}\\s*[,;\\s]\\s*${n}$`]) {
    const m = new RegExp(re).exec(s);
    if (m) return valid(Number(m[1]), Number(m[2]));
  }
  return null;
}

/** Guidage dans l'application de navigation du téléphone */
export const navLink = (p: LatLng) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`;
export const wazeLink = (p: LatLng) => `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`;
