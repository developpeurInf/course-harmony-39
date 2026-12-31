/** Trajet simulé dans le navigateur de la direction : rien n'est enregistré, aucun parent n'est prévenu. */
import { groupsOf, openStatus, TZ } from "./format";
import { dist } from "./geo";
import { pushMessage, type PushData, type PushKind } from "./messages";
import { withMarks, type Mark } from "./useDriverTrip";
import type { ChildTransport, Circuit, Direction, LatLng, Run, TransportData, Trip } from "./types";

type Line = [number, number][];
interface Seg { coords: Line; along: number[]; secs: number; pos: number | null }
export interface SimMessage { id: number; student: string; at: number; kind: PushKind; data: PushData }
export interface Sim { circuit: Circuit; direction: Direction; segs: Seg[]; seg: number; done: number; clock: number; trip: Trip; at: LatLng & { heading: number; speed: number }; stopped: boolean; arrived: boolean; messages: SimMessage[] }

/** Temps d'arrêt compté dans l'itinéraire (voir plan.ts) */
const DWELL_S = 40;
const iso = (ms: number) => new Date(ms).toISOString();

/** Cet instant, à l'heure du Maroc */
function instant(day: string, at: string) {
  const guess = Date.parse(`${day}T${at}:00Z`);
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(guess).split(":").map(Number);
  const [h0, m0] = at.split(":").map(Number);
  const shift = (h - h0) * 60 + (m - m0);
  return guess - (shift > 720 ? shift - 1440 : shift < -720 ? shift + 1440 : shift) * 60000;
}
function segment(coords: Line, secs: number, pos: number | null): Seg {
  const line = coords.length > 1 ? coords : [coords[0], coords[0]];
  const along = [0];
  for (let i = 1; i < line.length; i++) along.push(along[i - 1] + dist({ lng: line[i - 1][0], lat: line[i - 1][1] }, { lng: line[i][0], lat: line[i][1] }));
  return { coords: line, along, secs: Math.max(5, secs), pos };
}
function place(s: Seg, k: number) {
  const total = s.along[s.along.length - 1], d = total * Math.min(1, k);
  let i = 1;
  while (i < s.along.length - 1 && s.along[i] < d) i++;
  const a = s.coords[i - 1], b = s.coords[i], part = s.along[i] - s.along[i - 1], f = part ? (d - s.along[i - 1]) / part : 0;
  return { lng: a[0] + (b[0] - a[0]) * f, lat: a[1] + (b[1] - a[1]) * f, speed: (total / s.secs) * 3.6,
    heading: part ? ((Math.atan2((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 180) / Math.PI + 360) % 360 : 0 };
}

/** approach : route de l'école au premier arrêt (aller seulement) */
export function startSim(data: TransportData, circuit: Circuit, run: Pick<Run, "at" | "direction">, approach: { coords: Line; secs: number } | null): Sim | null {
  const plan = circuit.plan?.[run.direction], { settings } = data;
  if (!plan?.stops.length || settings.school_lat === null || settings.school_lng === null) return null;
  const to = run.direction === "to", planned = instant(data.today, run.at);
  const base = to ? planned - (settings.margin_min * 60 + plan.duration) * 1000 : planned + 300000;
  // l'itinéraire est coupé à chaque arrêt
  let from = 0;
  const cuts = plan.stops.map((s) => {
    let best = from, d = Infinity;
    for (let i = from; i < plan.line.length; i++) { const x = dist(s, { lng: plan.line[i][0], lat: plan.line[i][1] }); if (x < d - 1) { d = x; best = i; } }
    return (from = best);
  });
  const segs: Seg[] = [];
  if (to) {
    const first: Line = [[settings.school_lng, settings.school_lat], [plan.stops[0].lng, plan.stops[0].lat]];
    segs.push(segment(approach?.coords.length ? approach.coords : first, approach?.secs || 420, 1));
    plan.stops.slice(1).forEach((s, i) => segs.push(segment(plan.line.slice(cuts[i], cuts[i + 1] + 1), s.cum - plan.stops[i].cum - DWELL_S, i + 2)));
    segs.push(segment(plan.line.slice(cuts[cuts.length - 1]), plan.end_leg - DWELL_S, null));
  } else plan.stops.forEach((s, i) => segs.push(segment(plan.line.slice(i ? cuts[i - 1] : 0, cuts[i] + 1), i ? s.cum - plan.stops[i - 1].cum - DWELL_S : s.cum, i + 1)));
  const clock = base - (to ? segs[0].secs * 1000 : 0);
  const vehicle = data.vehicles.find((v) => v.id === circuit.vehicle_id), driver = data.drivers.find((d) => d.id === circuit.driver_id);
  const trip: Trip = {
    id: "sim", circuit_id: circuit.id, run_id: null, vehicle_id: circuit.vehicle_id, driver_id: circuit.driver_id, circuit: circuit.name, vehicle: vehicle?.name || "—", driver: driver?.name || "—", driver_phone: null,
    day: data.today, direction: run.direction, status: "running", planned_at: iso(planned), started_at: iso(clock), ended_at: null, end_eta: null, end_planned: to ? iso(planned - settings.margin_min * 60000) : null, distance_m: plan.distance, max_speed: 0, line: plan.line,
    stops: plan.stops.flatMap((s, i) => s.ids.flatMap((id) => { const x = data.students.find((y) => y.id === id); return x ? [{
      student_id: id, name: x.name, class: x.class, pos: i + 1, lat: s.lat, lng: s.lng, planned_at: iso(base + s.cum * 1000), eta: null, status: to ? "waiting" as const : "boarded" as const,
      arrived_at: null, boarded_at: to ? null : iso(clock), dropped_at: null, late_at: null, late_s: null, notified: true, address: x.address, note: x.note, parent_name: x.parent_name, parent_phone: null,
    }] : []; })),
  };
  return advance({ circuit, direction: run.direction, segs, seg: 0, done: 0, clock, trip, at: place(segs[0], 0), stopped: false, arrived: false, messages: [] }, 0, settings.near_min);
}

function say(messages: SimMessage[], student: string, at: number, kind: PushKind, data: PushData = {}): SimMessage[] {
  const has = (...k: PushKind[]) => messages.some((m) => m.student === student && k.includes(m.kind));
  if (has(kind) || ((kind === "start" || kind === "near") && has("near", "here", "late"))) return messages;
  return [...messages, { id: messages.length, student, at, kind, data }];
}

/** Avance de secs secondes simulées */
export function advance(s: Sim, secs: number, nearMin: number): Sim {
  if (s.trip.status === "done") return s;
  let { seg, done, stopped, arrived, trip, messages } = s;
  const clock = s.clock + secs * 1000, open = openStatus(trip);
  const isOpen = (pos: number | null) => trip.stops.some((x) => x.pos === pos && x.status === open);
  let left = secs;
  for (let guard = 0; guard < 200 && !arrived; guard++) {
    const cur = s.segs[seg];
    if (stopped) { if (isOpen(cur.pos)) break; stopped = false; if (seg === s.segs.length - 1) { arrived = true; break; } seg++; done = 0; continue; }
    if (done + left < cur.secs) { done += left; break; }
    left -= cur.secs - done;
    done = cur.secs;
    if (cur.pos === null) { arrived = true; break; }
    if (isOpen(cur.pos)) {
      const here = clock - left * 1000;
      trip = { ...trip, stops: trip.stops.map((x) => (x.pos === cur.pos && x.status === open ? { ...x, arrived_at: x.arrived_at || iso(here) } : x)) };
      trip.stops.forEach((x) => { if (x.pos === cur.pos && x.status === open) messages = say(messages, x.student_id, here, "here"); });
    }
    stopped = true;
  }
  // heures d'arrivée des arrêts restants
  let t = stopped || arrived ? 0 : s.segs[seg].secs - done;
  const eta = new Map<number | null, number>();
  if (!arrived) for (let i = seg; i < s.segs.length; i++) { if (i > seg) t += (isOpen(s.segs[i - 1].pos) ? DWELL_S : 0) + s.segs[i].secs; eta.set(s.segs[i].pos, clock + t * 1000); }
  trip = { ...trip, end_eta: trip.direction === "to" ? iso(eta.get(null) ?? clock) : null, stops: trip.stops.map((x) => (x.status === open && eta.has(x.pos) ? { ...x, eta: iso(eta.get(x.pos)!) } : x)) };
  for (const x of trip.stops) if (x.status === open && !x.arrived_at && x.eta) messages = say(messages, x.student_id, clock, Date.parse(x.eta) - clock <= nearMin * 60000 ? "near" : "start", { eta: x.eta });
  const p = place(s.segs[seg], done / s.segs[seg].secs);
  return { ...s, seg, done, stopped, arrived, clock, trip, messages, at: stopped || arrived ? { ...p, speed: 0, heading: s.at.heading } : p };
}

export function markSim(s: Sim, students: string[], status: Mark): Sim {
  const trip = withMarks(s.trip, [{ students, status, at: s.clock }]), to = trip.direction === "to";
  let messages = s.messages;
  for (const x of trip.stops.filter((y) => students.includes(y.student_id))) {
    if (status === "late") messages = say(messages, x.student_id, s.clock, "late");
    if (status === "dropped") messages = say(messages, x.student_id, s.clock, "home", { at: iso(s.clock) });
    if (status === "absent" && to) messages = say(messages, x.student_id, s.clock, "left", { at: iso(s.clock) });
    if (status === "boarded" && x.late_at) messages = say(messages, x.student_id, s.clock, "boarded_late", { min: Math.max(1, Math.round((x.late_s || 0) / 60)), count: 1, planned: x.planned_at });
  }
  return { ...s, trip, messages };
}

export function finishSim(s: Sim): Sim {
  const to = s.trip.direction === "to";
  let messages = s.messages;
  if (to) for (const x of s.trip.stops) if (x.status === "boarded") messages = say(messages, x.student_id, s.clock, "school", { at: iso(s.clock) });
  return { ...s, messages, trip: { ...s.trip, status: "done", ended_at: iso(s.clock), stops: s.trip.stops.map((x) => (to && x.status === "boarded" ? { ...x, status: "dropped", dropped_at: iso(s.clock) } : x)) } };
}

/** Ce que voit le parent de cet élève */
export function childOf(s: Sim, student: string, data: TransportData): ChildTransport | null {
  const x = s.trip.stops.find((y) => y.student_id === student), v = data.vehicles.find((y) => y.id === s.circuit.vehicle_id);
  if (!x) return null;
  const open = openStatus(s.trip), running = s.trip.status === "running", wait = x.status === open;
  return {
    now: iso(s.clock), day: data.today, child: x.name, near_min: data.settings.near_min, can_locate: false, circuit: s.circuit.name,
    school: { name: "", phone: null, logo_url: null, color: null, lat: data.settings.school_lat, lng: data.settings.school_lng }, home: { lat: x.lat, lng: x.lng }, pending: null, absent: [], runs: [],
    late: { count: x.late_at && s.direction === "to" ? 1 : 0, last_day: null, max_s: null },
    trip: {
      id: "sim", direction: s.direction, status: s.trip.status, planned_at: s.trip.planned_at, started_at: s.trip.started_at, child: x.status, arrived_at: x.arrived_at, boarded_at: x.boarded_at, dropped_at: x.dropped_at, late_at: x.late_at, late_s: x.late_s,
      stop_planned: x.planned_at, eta: !running ? null : wait ? x.eta : x.status === "boarded" ? s.trip.end_eta : null, stops_before: running && wait ? groupsOf(s.trip).filter((g) => g.open && g.pos < x.pos).length : null,
      vehicle: s.trip.vehicle, plate: v?.plate || null, color: v?.color || s.circuit.color, driver: s.trip.driver, bus: running && (x.status === "waiting" || x.status === "boarded") ? { lat: s.at.lat, lng: s.at.lng, heading: s.at.heading, speed: s.at.speed, at: iso(s.clock) } : null, issue: null,
    },
  };
}

export const messageOf = (m: SimMessage, child: string, direction: Direction, lang: string) => pushMessage(m.kind, m.data, child.split(" ")[0], direction, lang, m.at);
