import { supabase } from "@/integrations/supabase/client";
import { dist } from "./geo";
import { bestOrder, groupStops, roughMatrix, type Stop } from "./optimize";
import type { Direction, DirectionPlan, LatLng, Plan, TStudent } from "./types";

/** Temps d'arrêt compté pour la montée ou la descente */
const DWELL_S = 40;

export async function transportApi<T>(path: string, body: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(`/api/transport/${path}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token || ""}` }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

type Route = { legs: { duration: number; distance: number }[]; line: [number, number][] };
const pair = (p: LatLng): [number, number] => [p.lng, p.lat];

/** order : ordre imposé (déplacement à la main) ; sinon le meilleur ordre est cherché */
export async function planDirection(stops: Stop[], school: LatLng, direction: Direction, keepOrder = false): Promise<DirectionPlan | null> {
  if (!stops.length) return null;
  let approx = false;
  let ordered = stops;
  if (!keepOrder && stops.length > 1) {
    const points = [...stops, school];
    let matrix = roughMatrix(points);
    try {
      const t = await transportApi<{ durations: (number | null)[][] }>("route", { mode: "table", points: points.map(pair) });
      matrix = t.durations.map((row, i) => row.map((d, j) => d ?? matrix[i][j] * 2));
    } catch { approx = true; }
    ordered = bestOrder(matrix, direction).map((i) => stops[i]);
  }
  const path = direction === "to" ? [...ordered, school] : [school, ...ordered];
  let route: Route;
  try {
    route = await transportApi<Route>("route", { mode: "route", points: path.map(pair) });
  } catch {
    approx = true;
    route = {
      line: path.map(pair),
      legs: path.slice(1).map((p, i) => { const d = dist(path[i], p) * 1.35; return { distance: d, duration: d / 6.9 }; }),
    };
  }
  const { legs } = route;
  let t = 0;
  const timed = ordered.map((s, i) => {
    if (direction === "from") t += legs[i].duration + (i ? DWELL_S : 0);
    else if (i) t += legs[i - 1].duration + DWELL_S;
    return { ...s, cum: Math.round(t) };
  });
  const end_leg = direction === "to" ? Math.round(legs[legs.length - 1].duration + DWELL_S) : 0;
  return { stops: timed, line: route.line, end_leg, duration: Math.max(60, Math.round(t + end_leg)), distance: Math.round(legs.reduce((a, l) => a + l.distance, 0)), approx };
}

const stopsFor = (students: TStudent[], direction: Direction) =>
  groupStops(students.filter((s) => s.lat !== null && s.lng !== null && (s.rides === "both" || s.rides === direction)) as (TStudent & LatLng)[]);

export async function buildPlan(students: TStudent[], school: LatLng): Promise<Plan> {
  // l'un après l'autre : le service de calcul est partagé et limite les demandes simultanées
  const to = await planDirection(stopsFor(students, "to"), school, "to");
  const from = await planDirection(stopsFor(students, "from"), school, "from");
  return { to, from };
}
