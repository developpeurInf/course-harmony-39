import { useEffect, useMemo, useState } from "react";
import { History, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import BusMap from "@/components/transport/BusMap";
import { useT } from "@/views/admin/adminShared";
import { cn } from "@/lib/utils";
import { eventLabel, groupsOf, hm, km, shortDirection, TZ } from "@/lib/transport/format";
import type { TEvent, Trip } from "@/lib/transport/types";
import type { TabProps } from "../DirTransport";
import { Empty, Loadable, Panel, selectCls, useRpc } from "../dirShared";
import { TripTimeline } from "./LiveTab";

type Point = [t: number, lat: number, lng: number, kmh: number | null];
/** Au-delà de ce silence, la position n'est plus déduite entre deux points */
const GAP_S = 180;

/** Minuit (heure du Maroc) de ce jour, en secondes */
function dayStart(day: string) {
  const utc = Date.parse(`${day}T00:00:00Z`);
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(utc).split(":").map(Number);
  const shift = parts[0] * 60 + parts[1];              // décalage du Maroc à cette date : 0 ou +1 h
  return utc / 1000 - (shift > 720 ? shift - 1440 : shift) * 60;
}

/** Où était ce véhicule à une heure précise ? Curseur de temps, lecture accélérée et trajets du jour */
export function HistoryTab({ data }: TabProps) {
  const { L } = useT();
  const [vehicle, setVehicle] = useState(data.vehicles[0]?.id || "");
  const [day, setDay] = useState(data.today);
  const [at, setAt] = useState<number | null>(null);
  const [play, setPlay] = useState(false);
  const from = dayStart(day);
  const q = useRpc<{ points: Point[]; trips: Trip[]; events: TEvent[] }>("dir_transport_history", { p_vehicle: vehicle, p_from: new Date(from * 1000).toISOString(), p_to: new Date((from + 86400) * 1000).toISOString() }, !!vehicle);
  const pts = useMemo(() => q.data?.points || [], [q.data]);
  const min = pts[0]?.[0] ?? from, max = pts[pts.length - 1]?.[0] ?? from;
  useEffect(() => { setAt(null); setPlay(false); }, [vehicle, day]);
  const t = Math.min(max, Math.max(min, at ?? max));

  // dernier point connu à cet instant, avec un déplacement régulier jusqu'au suivant
  let lo = 0;
  for (let a = 0, b = pts.length - 1; a <= b;) { const m = (a + b) >> 1; if (pts[m][0] <= t) { lo = m; a = m + 1; } else b = m - 1; }
  const p = pts[lo], n = pts[lo + 1];
  const quiet = !!p && t - p[0] > GAP_S;
  const k = p && n && n[0] - p[0] <= GAP_S ? (t - p[0]) / (n[0] - p[0]) : 0;
  const pos = p && { lat: p[1] + (n ? (n[1] - p[1]) * k : 0), lng: p[2] + (n ? (n[2] - p[2]) * k : 0) };
  const v = data.vehicles.find((x) => x.id === vehicle);

  useEffect(() => {
    if (!play) return;
    const timer = window.setInterval(() => setAt((x) => { const next = (x ?? min) + 15; if (next >= max) { setPlay(false); return max; } return next; }), 250);
    return () => window.clearInterval(timer);
  }, [play, min, max]);

  const trip = q.data?.trips.find((x) => Date.parse(x.started_at) / 1000 <= t + 60 && (x.ended_at ? Date.parse(x.ended_at) / 1000 : Infinity) >= t - 60);
  // tracé parcouru, coupé pendant les silences
  const lines = useMemo(() => {
    const out: [number, number][][] = [[]];
    pts.forEach((x, i) => { if (i && x[0] - pts[i - 1][0] > GAP_S * 2) out.push([]); out[out.length - 1].push([x[2], x[1]]); });
    return out.map((coords, i) => ({ id: `h${i}`, coords, color: v?.color || "#2563eb" }));
  }, [pts, v?.color]);
  if (!data.vehicles.length) return <Empty icon={History}>{L("Aucun véhicule pour le moment.", "لا توجد مركبات بعد.", "No vehicle yet.")}</Empty>;
  const school = data.settings.school_lat !== null && data.settings.school_lng !== null ? { lat: data.settings.school_lat, lng: data.settings.school_lng } : null;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <select className={`${selectCls} !w-auto`} value={vehicle} onChange={(e) => setVehicle(e.target.value)} aria-label={L("Véhicule", "المركبة", "Vehicle")}>{data.vehicles.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <input type="date" className={`${selectCls} !w-auto`} value={day} max={data.today} min={new Date(Date.parse(data.today) - 30 * 86400000).toISOString().slice(0, 10)} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label={L("Jour", "اليوم", "Day")} />
        <label className="flex items-center gap-2 text-sm">{L("Où était-il à", "أين كانت على الساعة", "Where was it at")}<input type="time" disabled={!pts.length} className={`${selectCls} !w-auto`} value={pts.length ? hm(t * 1000) : ""} onChange={(e) => { const [h, m] = e.target.value.split(":").map(Number); if (Number.isFinite(m)) { setPlay(false); setAt(from + h * 3600 + m * 60); } }} /></label>
      </div>
      <Loadable q={q} className="h-96">
        {!pts.length ? <Empty icon={History}>{L("Aucune position ce jour-là. Les positions sont gardées 30 jours.", "لا مواقع في ذلك اليوم. يحتفظ بالمواقع 30 يوما.", "No position that day. Positions are kept for 30 days.")}</Empty> : (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div>
              <BusMap className="h-[50vh] min-h-[300px] lg:h-[500px]" school={school} fit={`${vehicle}-${day}-${pts.length}`} lines={lines} buses={pos && v ? [{ id: v.id, ...pos, color: v.color, label: hm(t * 1000), stale: quiet }] : []}
                stops={trip ? groupsOf(trip).map((g) => ({ id: `${trip.id}-${g.pos}`, lat: g.lat, lng: g.lng, text: String(g.pos), color: v?.color || "#2563eb", title: g.stops.map((s) => s.name).join(", ") })) : []} />
              <div className="mt-3 flex items-center gap-3 rounded-lg border bg-card px-3 py-2" dir="ltr">
                <Button size="icon" variant="outline" className="h-9 w-9 shrink-0 rounded-full" aria-label={play ? L("Pause", "إيقاف", "Pause") : L("Lire", "تشغيل", "Play")} onClick={() => { if (!play && t >= max) setAt(min); setPlay(!play); }}>{play ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</Button>
                <span className="text-xs tabular-nums text-muted-foreground">{hm(min * 1000)}</span>
                <input type="range" className="min-w-0 flex-1 accent-[hsl(var(--primary))]" min={min} max={max} step={5} value={t} onChange={(e) => { setPlay(false); setAt(Number(e.target.value)); }} aria-label={L("Heure", "الساعة", "Time")} aria-valuetext={hm(t * 1000)} />
                <span className="text-xs tabular-nums text-muted-foreground">{hm(max * 1000)}</span>
              </div>
              <p className="mt-2 text-sm" aria-live="off"><b className="tabular-nums">{hm(t * 1000)}</b> · {quiet ? <span className="text-amber-700 dark:text-amber-400">{L(`pas de position depuis ${hm(p[0] * 1000)}, dernier point connu affiché`, `لا موقع منذ ${hm(p[0] * 1000)}، يعرض آخر موقع معروف`, `no position since ${hm(p[0] * 1000)}, showing the last known point`)}</span> : <>{Math.round(p[3] || 0)} km/h · {trip ? `${trip.circuit} (${shortDirection(trip.direction, L)}), ${trip.driver}` : L("hors trajet", "خارج الرحلات", "outside trips")}</>}</p>
            </div>
            <div className="space-y-3 lg:max-h-[600px] lg:overflow-y-auto">
              {(q.data?.trips || []).map((x) => (
                <Panel key={x.id} className={cn(trip?.id === x.id && "border-primary")} title={<button type="button" className="hover:underline" onClick={() => { setPlay(false); setAt(Date.parse(x.started_at) / 1000); }}>{x.circuit} · {shortDirection(x.direction, L)}</button>} hint={`${hm(x.started_at)} → ${hm(x.ended_at)} · ${km(x.distance_m)} km · max ${Math.round(x.max_speed)} km/h`}>
                  <TripTimeline trip={x} now={t * 1000} />
                </Panel>))}
              {(q.data?.events || []).length > 0 && <Panel title={L("Événements", "الأحداث", "Events")}><ul className="space-y-1.5 text-sm">{q.data!.events.map((e) => <li key={e.id}><button type="button" className="text-start hover:underline" onClick={() => { setPlay(false); setAt(Date.parse(e.at) / 1000); }}><b className="tabular-nums">{hm(e.at)}</b> {eventLabel(e.kind, L)}{e.note ? ` · ${e.note}` : ""}</button></li>)}</ul></Panel>}
            </div>
          </div>)}
      </Loadable>
    </div>
  );
}
