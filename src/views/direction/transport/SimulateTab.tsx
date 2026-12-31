import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BellRing, BusFront, Hand, Loader2, Pause, Play, RotateCcw, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChildTracker } from "@/components/transport/ChildTracker";
import { DriverTripView } from "@/views/driver/DriverTrip";
import { useT } from "@/views/admin/adminShared";
import { cn } from "@/lib/utils";
import { hm, openStatus, shortDirection } from "@/lib/transport/format";
import { transportApi } from "@/lib/transport/plan";
import { advance, childOf, finishSim, markSim, messageOf, startSim, type Sim } from "@/lib/transport/simulate";
import type { Direction } from "@/lib/transport/types";
import type { TabProps } from "../DirTransport";
import { Empty, Panel, selectCls } from "../dirShared";

const TICK_MS = 250;
/** Devant une maison, le temps ralentit : on doit pouvoir choisir « Monté », « En retard » ou « Absent » */
const WAIT_SPEED = 10;
const AUTO_S = 25;

function Phone({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mb-2 flex min-h-10 items-center gap-2 text-sm font-semibold"><Smartphone className="h-4 w-4 shrink-0 text-muted-foreground" />{title}</div>
      <div className="h-[700px] overflow-y-auto overflow-x-hidden overscroll-contain rounded-[1.75rem] border-[6px] border-foreground/80 bg-background">{children}</div>
    </div>
  );
}

/** Simulation d'un trajet : le téléphone du chauffeur, celui d'un parent et les messages envoyés, sans rien enregistrer */
export function SimulateTab({ data, go, focus }: TabProps) {
  const { L, lang } = useT();
  const ready = useMemo(() => data.circuits.filter((c) => c.plan && (c.plan.to || c.plan.from)), [data.circuits]);
  const [id, setId] = useState(focus && ready.some((c) => c.id === focus) ? focus : ready[0]?.id || "");
  const [dir, setDir] = useState<Direction>("to");
  const [speed, setSpeed] = useState(20);
  const [auto, setAuto] = useState(false);
  const [play, setPlay] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sim, setSim] = useState<Sim | null>(null);
  const [child, setChild] = useState("");
  const circuit = ready.find((c) => c.id === id) || ready[0];
  const near = data.settings.near_min;
  const seq = useRef(0);

  const begin = useCallback(async () => {
    if (!circuit) return;
    const n = ++seq.current;
    const d: Direction = circuit.plan?.[dir] ? dir : dir === "to" ? "from" : "to";
    const run = circuit.runs.find((r) => r.direction === d) || { direction: d, at: d === "to" ? "08:00" : "18:00" };
    const first = circuit.plan![d]!.stops[0], { school_lat, school_lng } = data.settings;
    setBusy(true);
    let approach: { coords: [number, number][]; secs: number } | null = null;
    if (d === "to" && school_lat !== null && school_lng !== null) {
      try {
        const r = await transportApi<{ legs: { duration: number }[]; line: [number, number][] }>("route", { mode: "route", points: [[school_lng, school_lat], [first.lng, first.lat]] });
        approach = { coords: r.line, secs: r.legs[0].duration };
      } catch { /* ligne droite */ }
    }
    if (n !== seq.current) return;
    setBusy(false);
    const s = startSim(data, circuit, run, approach);
    setSim(s);
    setChild((c) => (s?.trip.stops.some((x) => x.student_id === c) ? c : s?.trip.stops[0]?.student_id || ""));
    setPlay(true);
  }, [circuit, dir, data]);
  // autre circuit ou autre sens : la simulation en cours n'a plus de sens
  const planAt = circuit?.plan_at;
  useEffect(() => { seq.current++; setSim(null); setPlay(false); setBusy(false); }, [id, dir, planAt]);

  const over = sim?.trip.status === "done";
  const running = !!sim && play && !over;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setSim((s) => {
      if (!s) return s;
      let x = advance(s, (TICK_MS / 1000) * (s.stopped || s.arrived ? Math.min(speed, WAIT_SPEED) : speed), near);
      if (auto) {
        const open = openStatus(x.trip), here = x.trip.stops.filter((p) => p.pos === x.segs[x.seg].pos && p.status === open && p.arrived_at && x.clock - Date.parse(p.arrived_at) > AUTO_S * 1000);
        if (x.stopped && here.length) x = markSim(x, here.map((p) => p.student_id), x.direction === "to" ? "boarded" : "dropped");
        if (x.arrived) x = finishSim(x);
      }
      return x;
    }), TICK_MS);
    return () => window.clearInterval(timer);
  }, [running, speed, auto, near]);

  if (!circuit) return <Empty icon={BusFront} action={<Button onClick={() => go("circuits")}>{L("Aller aux circuits", "الذهاب إلى المسارات", "Go to routes")}</Button>}>{L("Pour simuler un trajet, créez un circuit avec au moins un élève dont la maison est placée.", "لمحاكاة رحلة، أنشئ مسارا يضم تلميذا واحدا على الأقل حدد منزله.", "To simulate a trip, create a route with at least one student whose home is placed.")}</Empty>;
  const view = sim && childOf(sim, child, data);
  const nameOf = (s: string) => data.students.find((x) => x.id === s)?.name || "—";
  const waitingHere = !!sim && !auto && !over && (sim.stopped || sim.arrived);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3">
        <select className={`${selectCls} !w-auto`} value={circuit.id} onChange={(e) => setId(e.target.value)} aria-label={L("Circuit", "المسار", "Route")}>{ready.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <div className="flex rounded-md border p-0.5" role="group" aria-label={L("Sens", "الاتجاه", "Direction")}>{(["to", "from"] as const).map((d) => <button key={d} type="button" aria-pressed={dir === d} disabled={!circuit.plan?.[d]} onClick={() => setDir(d)} className={cn("h-8 rounded px-3 text-sm font-medium disabled:opacity-40", dir === d ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{shortDirection(d, L)}</button>)}</div>
        <div className="flex rounded-md border p-0.5" role="group" aria-label={L("Vitesse", "السرعة", "Speed")}>{([[5, L("Lent", "بطيء", "Slow")], [20, L("Normal", "عادي", "Normal")], [60, L("Rapide", "سريع", "Fast")]] as [number, string][]).map(([n, l]) => <button key={n} type="button" aria-pressed={speed === n} onClick={() => setSpeed(n)} className={cn("h-8 rounded px-2.5 text-sm font-medium", speed === n ? "bg-accent text-accent-foreground" : "text-muted-foreground")}>{l}</button>)}</div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={auto} onChange={(e) => setAuto(e.target.checked)} />{L("Le chauffeur répond tout seul", "السائق يجيب تلقائيا", "The driver answers automatically")}</label>
        <div className="ms-auto flex items-center gap-2">
          {sim && <b className="text-lg tabular-nums">{hm(sim.clock)}</b>}
          {sim && !over && <Button variant="outline" className="gap-1.5" onClick={() => setPlay(!play)}>{play ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{play ? L("Pause", "إيقاف مؤقت", "Pause") : L("Continuer", "متابعة", "Continue")}</Button>}
          <Button className="gap-1.5" variant={sim && !over ? "outline" : "default"} disabled={busy} onClick={() => void begin()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : sim ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4" />}{sim ? L("Recommencer", "إعادة", "Restart") : L("Lancer la simulation", "بدء المحاكاة", "Start the simulation")}</Button>
        </div>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">{L("Rien n'est enregistré et aucun parent n'est prévenu : essayez librement.", "لا يُسجل أي شيء ولا يُشعر أي ولي أمر: جرّبوا بحرية.", "Nothing is saved and no parent is notified: try freely.")}</p>
      {!sim || !view ? <Empty icon={Play}>{L("Lancez la simulation : le véhicule suit l'itinéraire du circuit, et vous jouez le chauffeur.", "ابدأ المحاكاة: تتبع المركبة خط سير المسار وأنتم تلعبون دور السائق.", "Start the simulation: the vehicle follows the route, and you play the driver.")}</Empty> : <>
        {waitingHere && <p role="status" className="mb-3 flex items-center gap-2 rounded-lg bg-primary px-3 py-2.5 text-sm font-medium text-primary-foreground"><Hand className="h-4 w-4 shrink-0" />{sim.arrived ? L("À vous : terminez le trajet sur le téléphone du chauffeur.", "دوركم: أنهوا الرحلة على هاتف السائق.", "Your turn: finish the trip on the driver's phone.") : sim.direction === "to" ? L("À vous : touchez « Monté », « En retard » ou « Absent » sur le téléphone du chauffeur.", "دوركم: المسوا «صعد» أو «متأخر» أو «غائب» على هاتف السائق.", "Your turn: tap \"Boarded\", \"Late\" or \"Absent\" on the driver's phone.") : L("À vous : touchez « Déposé » ou « Personne à l'arrivée » sur le téléphone du chauffeur.", "دوركم: المسوا «نزل» أو «لا أحد في الاستقبال» على هاتف السائق.", "Your turn: tap \"Dropped off\" or \"Nobody there\" on the driver's phone.")}</p>}
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,.9fr)]">
          <Phone title={L("Téléphone du chauffeur", "هاتف السائق", "Driver's phone")}>
            {over ? <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center"><BusFront className="h-10 w-10 text-emerald-600" /><p className="text-lg font-semibold">{L("Trajet terminé", "انتهت الرحلة", "Trip finished")}</p><p className="text-sm text-muted-foreground">{hm(sim.trip.started_at)} – {hm(sim.trip.ended_at)}</p></div>
              : <DriverTripView preview trip={sim.trip} pos={sim.at} gps="ok" online awake waiting={0} now={sim.clock} device={false} color={circuit.color} waitMin={data.settings.wait_min}
                school={{ name: L("l'école", "المدرسة", "the school"), phone: null, lat: data.settings.school_lat, lng: data.settings.school_lng }}
                mark={(ids, status) => setSim((s) => s && markSim(s, ids, status))} report={async () => true} finish={async () => setSim((s) => s && finishSim(s))} />}
          </Phone>
          <Phone title={<><span className="shrink-0">{L("Parent de", "ولي أمر", "Parent of")}</span><select className={`${selectCls} !h-9 min-w-0`} value={child} onChange={(e) => setChild(e.target.value)} aria-label={L("Élève", "التلميذ", "Student")}>{sim.trip.stops.map((s) => <option key={s.student_id} value={s.student_id}>{s.name}</option>)}</select></>}>
            <div className="p-3"><ChildTracker key={child} preview data={view} now={sim.clock} /></div>
          </Phone>
          <Panel className="self-start md:col-span-2 xl:col-span-1" title={L("Notifications envoyées aux parents", "الإشعارات المرسلة إلى الآباء", "Notifications sent to parents")} hint={L("Telles qu'elles s'affichent sur un téléphone abonné.", "كما تظهر على هاتف مشترك.", "As they appear on a subscribed phone.")}>
            <ol className="-my-1 max-h-[620px] space-y-2 overflow-y-auto">{[...sim.messages].reverse().map((m) => { const text = messageOf(m, nameOf(m.student), sim.direction, lang); return (
              <li key={m.id} className={cn("flex gap-2.5 rounded-lg border p-2.5 text-sm", m.kind === "late" || m.kind === "left" ? "border-red-300 dark:border-red-900" : m.kind === "boarded_late" && "border-amber-300 dark:border-amber-900")}><BellRing className={cn("mt-0.5 h-4 w-4 shrink-0", m.kind === "late" || m.kind === "left" ? "text-red-600" : m.kind === "boarded_late" ? "text-amber-600" : "text-primary")} />
                <div className="min-w-0 flex-1"><p className="font-semibold">{text.title}</p><p className="text-muted-foreground">{text.body}</p><p className="mt-0.5 text-xs text-muted-foreground"><span className="tabular-nums">{hm(m.at)}</span> · {L("parent de", "ولي أمر", "parent of")} {nameOf(m.student)}</p></div></li>); })}</ol>
          </Panel>
        </div>
      </>}
    </div>
  );
}
