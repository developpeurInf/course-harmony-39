import { dist } from "./geo";
import type { LatLng } from "./types";

/** Arrêt : élèves au même endroit (frères et sœurs, même immeuble) */
export interface Stop extends LatLng { ids: string[] }

const SAME_PLACE_M = 30;

export function groupStops(students: (LatLng & { id: string })[]): Stop[] {
  const stops: Stop[] = [];
  for (const s of [...students].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const near = stops.find((x) => dist(x, s) < SAME_PLACE_M);
    if (near) near.ids.push(s.id);
    else stops.push({ lat: s.lat, lng: s.lng, ids: [s.id] });
  }
  return stops;
}

/**
 * Meilleur ordre de passage. m[i][j] = durée de i vers j ; l'école est l'indice n (dernier).
 * Aller : départ libre, arrivée à l'école. Retour : départ de l'école, fin libre.
 * Insertion au moindre coût, puis améliorations (inversion d'un tronçon, déplacement de 1 à 3 arrêts).
 */
export function bestOrder(m: number[][], direction: "to" | "from"): number[] {
  const n = m.length - 1;
  if (n <= 0) return [];
  const cost = (o: number[]) => {
    let c = direction === "to" ? m[o[o.length - 1]][n] : m[n][o[0]];
    for (let i = 1; i < o.length; i++) c += m[o[i - 1]][o[i]];
    return c;
  };
  const improve = (start: number[]) => {
    let o = start, c = cost(o), better = true;
    for (let round = 0; better && round < 40; round++) {
      better = false;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const x = [...o.slice(0, i), ...o.slice(i, j + 1).reverse(), ...o.slice(j + 1)];
        const cx = cost(x);
        if (cx < c - 0.5) { o = x; c = cx; better = true; }
      }
      for (let len = 1; len <= 3 && len < n; len++) for (let i = 0; i + len <= n; i++) {
        const part = o.slice(i, i + len), rest = [...o.slice(0, i), ...o.slice(i + len)];
        for (let j = 0; j <= rest.length; j++) {
          if (j === i) continue;
          const x = [...rest.slice(0, j), ...part, ...rest.slice(j)];
          const cx = cost(x);
          if (cx < c - 0.5) { o = x; c = cx; better = true; break; }
        }
        if (better) break;
      }
    }
    return { o, c };
  };
  // plusieurs points de départ : l'arrêt le plus loin, le plus proche et un intermédiaire
  const byDist = Array.from({ length: n }, (_, i) => i).sort((a, b) => m[b][n] - m[a][n]);
  const seeds = Array.from(new Set([byDist[0], byDist[n - 1], byDist[Math.floor(n / 2)]]));
  let best: { o: number[]; c: number } | null = null;
  for (const seed of seeds) {
    let o = [seed];
    const left = new Set(byDist.filter((i) => i !== seed));
    while (left.size) {
      let pick = { c: Infinity, o };
      for (const s of left) for (let j = 0; j <= o.length; j++) {
        const x = [...o.slice(0, j), s, ...o.slice(j)];
        const cx = cost(x);
        if (cx < pick.c) pick = { c: cx, o: x };
      }
      pick.o.forEach((i) => left.delete(i));
      o = pick.o;
    }
    const r = improve(o);
    if (!best || r.c < best.c) best = r;
  }
  return best!.o;
}

/** Durées estimées quand le calcul routier ne répond pas : 25 km/h, détours compris */
export const roughMatrix = (points: LatLng[]) => points.map((a) => points.map((b) => (dist(a, b) * 1.35) / 6.9));

/**
 * Répartit les arrêts entre les véhicules : balayage autour de l'école (comme une aiguille
 * d'horloge), en essayant plusieurs angles de départ et en gardant la durée totale la plus courte.
 * Un arrêt n'est jamais coupé en deux. null = pas assez de places.
 */
export function splitStops(stops: Stop[], seats: number[], school: LatLng): Stop[][] | null {
  const total = stops.reduce((n, s) => n + s.ids.length, 0);
  const room = seats.reduce((a, b) => a + b, 0);
  if (total > room || !seats.length) return null;
  const angle = (s: LatLng) => Math.atan2(s.lat - school.lat, (s.lng - school.lng) * Math.cos((school.lat * Math.PI) / 180));
  const ring = [...stops].sort((a, b) => angle(a) - angle(b));
  const length = (g: Stop[]) => {
    if (!g.length) return 0;
    // durée approchée : l'arrêt le plus loin, puis de proche en proche jusqu'à l'école
    const left = [...g].sort((a, b) => dist(b, school) - dist(a, school));
    let at = left.shift()!, d = 0;
    while (left.length) {
      let k = 0;
      left.forEach((s, i) => { if (dist(at, s) < dist(at, left[k])) k = i; });
      d += dist(at, left[k]);
      at = left.splice(k, 1)[0];
    }
    return d + dist(at, school);
  };
  let best: { groups: Stop[][]; d: number } | null = null;
  const tries = Math.min(ring.length, 36);
  for (const fill of [1, 0]) {                         // 1 : remplissage équilibré ; 0 : remplir au maximum
    for (let t = 0; t < tries; t++) {
      const from = Math.floor((t * ring.length) / tries);
      const queue = [...ring.slice(from), ...ring.slice(0, from)];
      const groups: Stop[][] = seats.map(() => []);
      const used = seats.map(() => 0);
      let v = 0, ok = true;
      for (const s of queue) {
        const target = fill ? Math.max(1, Math.ceil((total * seats[v]) / room)) : seats[v];
        if (used[v] > 0 && used[v] + s.ids.length > Math.min(target, seats[v]) && v < seats.length - 1) v++;
        let put = used[v] + s.ids.length <= seats[v] ? v : -1;
        if (put < 0) put = used.findIndex((u, i) => u + s.ids.length <= seats[i]);
        if (put < 0) { ok = false; break; }
        groups[put].push(s);
        used[put] += s.ids.length;
      }
      if (!ok) continue;
      // la plus longue tournée compte aussi : aucun enfant ne doit rester très longtemps à bord
      const each = groups.map(length);
      const d = each.reduce((a, b) => a + b, 0) + Math.max(...each) * 2;
      if (!best || d < best.d) best = { groups, d };
    }
    if (best) break;
  }
  return best?.groups ?? null;
}
