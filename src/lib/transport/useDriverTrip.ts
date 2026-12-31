import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { db } from "@/views/admin/adminShared";
import { flushPush } from "./push";
import type { LatLng, Trip, TripStop } from "./types";

export type Mark = "boarded" | "dropped" | "absent" | "late" | "undo";
interface Point extends LatLng { at: number; speed: number | null; heading: number | null; acc: number }
interface Queue { points: Point[]; marks: { students: string[]; status: Mark; at: number }[] }
export type GpsState = "wait" | "ok" | "weak" | "denied" | "none";

/** un point toutes les 2 s au plus, envoyé dès qu'il arrive (au plus un envoi toutes les 2,5 s) */
const POINT_MS = 2000, SEND_GAP_MS = 2500, SEND_MS = 4000, SEND_HIDDEN_MS = 10000, BATCH = 200;
/** ~ 1 h 40 de route sans réseau ; au-delà, on garde un point sur deux */
const MAX_POINTS = 3000;
const keyOf = (id: string) => `transport-queue-${id}`;
const read = (id: string): Queue => {
  try { const q = JSON.parse(localStorage.getItem(keyOf(id)) || "null"); if (q && Array.isArray(q.points) && Array.isArray(q.marks)) return q; } catch { /* stockage indisponible */ }
  return { points: [], marks: [] };
};
const write = (id: string, q: Queue) => { try { if (q.points.length || q.marks.length) localStorage.setItem(keyOf(id), JSON.stringify(q)); else localStorage.removeItem(keyOf(id)); } catch { /* stockage plein */ } };
/** Refus de la base (règle non respectée) : inutile de renvoyer. Tout le reste est un souci de réseau ou de session. */
const refused = (e: { code?: string }) => !!e.code && /^(P0001|22|23)/.test(e.code);

/** Attente en secondes, sans compter l'avance du véhicule sur l'heure prévue (même calcul que la base) */
export function waited(s: Pick<TripStop, "late_at" | "arrived_at" | "planned_at">, at: number) {
  const from = [s.late_at, s.arrived_at && s.arrived_at > s.planned_at ? s.arrived_at : s.arrived_at ? s.planned_at : null].filter(Boolean).map((x) => Date.parse(x!));
  return from.length ? Math.max(0, Math.round((at - Math.min(...from)) / 1000)) : 0;
}

/** Applique tout de suite à l'écran ce que le chauffeur vient d'indiquer */
export function withMarks(t: Trip, marks: Queue["marks"]): Trip {
  if (!marks.length) return t;
  return { ...t, stops: t.stops.map((s) => marks.reduce((x, m) => {
    if (!m.students.includes(s.student_id)) return x;
    const at = new Date(m.at).toISOString();
    const open = t.direction === "to" ? "waiting" : "boarded";
    if (m.status === "late") return { ...x, late_at: x.late_at || at, arrived_at: x.arrived_at || at };
    // élève encore attendu : le retard est annulé ; sinon il redevient attendu et le retard signalé reste
    if (m.status === "undo") return { ...x, status: open, late_at: x.status === open ? null : x.late_at, late_s: null, dropped_at: null, boarded_at: t.direction === "to" ? null : x.boarded_at || t.started_at, arrived_at: x.late_at && x.status !== open ? x.arrived_at : null } as typeof x;
    return { ...x, status: m.status, boarded_at: m.status === "boarded" ? at : m.status === "absent" ? null : x.boarded_at, dropped_at: m.status === "dropped" ? at : null, late_s: x.late_at ? waited(x, m.at) : null };
  }, s)) };
}

/**
 * Téléphone du chauffeur pendant un trajet : position envoyée toutes les 2 à 4 secondes, écran gardé allumé,
 * (watch = false : téléphone de l'accompagnateur, qui suit le trajet sans envoyer de position)
 * et file d'attente enregistrée sur le téléphone quand le réseau manque (rien n'est perdu).
 */
export function useDriverTrip(initial: Trip, onRefused: (message: string) => void, watch = true) {
  const id = initial.id;
  const [server, setServer] = useState(initial);
  const queue = useRef<Queue>(read(id));
  const [marks, setMarks] = useState(queue.current.marks);
  const [pos, setPos] = useState<Point | null>(null);
  const [gps, setGps] = useState<GpsState>("wait");
  const [online, setOnline] = useState(true);
  const [awake, setAwake] = useState(false);
  const busy = useRef<Promise<void> | null>(null);
  const tried = useRef(0);       // début du dernier envoi
  const reach = useRef(true);    // le dernier envoi a abouti
  const refusedRef = useRef(onRefused);
  refusedRef.current = onRefused;

  const flush = useCallback((): Promise<void> => {
    if (busy.current) return busy.current;
    tried.current = Date.now();
    const run = async () => {
      reach.current = false;
      const q = queue.current;
      const got = (data: Trip | null) => { if (!data) return; setServer((old) => ({ ...data, line: old.line })); if (data.push) flushPush(); };
      try {
        while (q.points.length) {
          const part = q.points.slice(0, BATCH);
          const { data, error } = await db.rpc("driver_push", { p_trip: id, p_points: part });
          if (error && !refused(error)) { setOnline(false); return; }
          q.points.splice(0, part.length);
          write(id, q);
          got(data);
        }
        // accompagnateur : rien à envoyer, mais le trajet est relu pour rester identique à l'écran du chauffeur
        if (!watch) {
          const { data, error } = await db.rpc("driver_push", { p_trip: id, p_points: [] });
          if (error && !refused(error)) { setOnline(false); return; }
          got(data);
        }
        while (q.marks.length) {
          const m = q.marks[0];
          const { data, error } = await db.rpc("driver_mark", { p_trip: id, p_students: m.students, p_status: m.status, p_at: m.at });
          if (error && !refused(error)) { setOnline(false); return; }
          if (error) refusedRef.current(error.message);
          got(data);
          q.marks.shift();
          write(id, q);
          setMarks([...q.marks]);
        }
        reach.current = true;
        setOnline(true);
      } catch { setOnline(false); }
    };
    busy.current = run().finally(() => { busy.current = null; });
    return busy.current;
  }, [id, watch]);

  const mark = useCallback((students: string[], status: Mark) => {
    const q = queue.current;
    q.marks.push({ students, status, at: Date.now() });
    write(id, q);
    setMarks([...q.marks]);
    // un envoi est peut-être en cours : la boucle prend aussi ce nouvel élément, sinon on relance
    void flush().then(() => { if (queue.current.marks.length && navigator.onLine) void flush(); });
  }, [flush, id]);

  // Position : suivi continu, plus une relecture quand le véhicule est immobile
  useEffect(() => {
    if (!watch) { setGps("ok"); return; }
    if (!navigator.geolocation) { setGps("none"); return; }
    let last = 0, soon = 0;
    const got = (p: GeolocationPosition) => {
      const now = Date.now();
      const c = p.coords;
      const x: Point = { at: now, lat: Math.round(c.latitude * 1e6) / 1e6, lng: Math.round(c.longitude * 1e6) / 1e6, speed: c.speed ?? null, heading: c.heading !== null && Number.isFinite(c.heading) ? c.heading : null, acc: Math.round(c.accuracy) };
      setGps(x.acc > 100 ? "weak" : "ok");
      setPos(x);
      if (now - last < POINT_MS - 200 || x.acc > 200) return;
      last = now;
      const q = queue.current;
      q.points.push(x);
      if (q.points.length > MAX_POINTS) q.points = q.points.filter((_, i) => i % 2 === 1 || i > MAX_POINTS - 100);
      write(id, q);
      // sans réseau, l'envoi régulier suffit
      if (reach.current && !soon) soon = window.setTimeout(() => { soon = 0; void flush(); }, Math.max(0, SEND_GAP_MS - (now - tried.current)));
    };
    const fail = (e: GeolocationPositionError) => { if (e.code === e.PERMISSION_DENIED) setGps("denied"); else if (Date.now() - last > 20000) setGps("weak"); };
    const opts = { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 };
    // position approximative (Wi-Fi, antennes) affichée tout de suite, sans être envoyée, le temps que le GPS se cale
    navigator.geolocation.getCurrentPosition((p) => {
      if (last || p.coords.accuracy > 500) return;
      setPos((old) => old || { at: p.timestamp, lat: p.coords.latitude, lng: p.coords.longitude, speed: null, heading: null, acc: Math.round(p.coords.accuracy) });
    }, () => undefined, { enableHighAccuracy: false, maximumAge: 60000, timeout: 6000 });
    const watcher = navigator.geolocation.watchPosition(got, fail, opts);
    const still = window.setInterval(() => { if (Date.now() - last > 12000 && document.visibilityState === "visible") navigator.geolocation.getCurrentPosition(got, fail, opts); }, 12000);
    return () => { navigator.geolocation.clearWatch(watcher); window.clearInterval(still); window.clearTimeout(soon); };
  }, [id, flush, watch]);

  // Envoi régulier ; reprise immédiate au retour du réseau ou de l'écran
  useEffect(() => {
    let timer = 0, dead = false;
    const loop = async () => {
      window.clearTimeout(timer);
      await flush();
      if (!dead) { window.clearTimeout(timer); timer = window.setTimeout(loop, document.visibilityState === "visible" ? SEND_MS : SEND_HIDDEN_MS); }
    };
    const wake = () => void loop();
    void loop();
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => { dead = true; window.clearTimeout(timer); window.removeEventListener("online", wake); document.removeEventListener("visibilitychange", wake); };
  }, [flush]);

  // Écran allumé : un téléphone en veille n'envoie plus sa position
  useEffect(() => {
    let lock: WakeLockSentinel | null = null, dead = false;
    const take = async () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (dead) { void lock.release(); return; }
        setAwake(true);
        lock.addEventListener("release", () => !dead && setAwake(false));
      } catch { setAwake(false); }
    };
    void take();
    document.addEventListener("visibilitychange", take);
    document.addEventListener("pointerdown", take);  // certains téléphones exigent un geste
    return () => { dead = true; document.removeEventListener("visibilitychange", take); document.removeEventListener("pointerdown", take); void lock?.release(); };
  }, []);

  const trip = useMemo(() => withMarks(server, marks), [server, marks]);
  return { trip, pos, gps, online, awake, waiting: marks.length, mark, flush };
}
