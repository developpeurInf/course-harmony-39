import { useMemo, useState } from "react";
import { ArrowRight, BusFront, Check, Circle, CircleCheck, Phone, RotateCcw, Square, Trash2, UserX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import BusMap, { type MapBus, type MapLine, type MapStop } from "@/components/transport/BusMap";
import { useConfirm } from "@/views/admin/ConfirmDialog";
import { db, useT } from "@/views/admin/adminShared";
import { cn } from "@/lib/utils";
import { aboard, ago, directionLabel, groupsOf, hm, km, mins, minutesTo, shortDirection } from "@/lib/transport/format";
import type { Circuit, Live, Run, Trip } from "@/lib/transport/types";
import type { TabProps, TransportTab } from "../DirTransport";
import { Field, FormDialog, Panel, selectCls } from "../dirShared";

/** Une position de plus de 2 minutes n'est plus « en direct » */
const STALE_MS = 120000;

function Setup({ data, go }: Pick<TabProps, "data" | "go">) {
  const { L } = useT();
  const on = data.students.filter((s) => s.on);
  const steps: [boolean, string, TransportTab][] = [
    [data.settings.school_lat !== null, L("Placer l'école sur la carte", "تحديد موقع المدرسة على الخريطة", "Place the school on the map"), "settings"],
    [data.vehicles.length > 0, L("Ajouter les véhicules", "إضافة المركبات", "Add the vehicles"), "vehicles"],
    [data.drivers.length > 0, L("Créer les comptes des chauffeurs", "إنشاء حسابات السائقين", "Create the drivers' accounts"), "drivers"],
    [on.length > 0 && on.every((s) => s.lat !== null), L("Inscrire les élèves et placer leur maison", "تسجيل التلاميذ وتحديد منازلهم", "Register students and place their homes"), "students"],
    [data.circuits.length > 0 && data.circuits.every((c) => c.plan && !c.stale), L("Créer les circuits : l'itinéraire est calculé tout seul", "إنشاء المسارات: يحسب خط السير تلقائيا", "Create the routes: the itinerary is computed for you"), "circuits"],
  ];
  if (steps.every(([ok]) => ok)) return null;
  const next = steps.findIndex(([ok]) => !ok);
  return (
    <Panel className="mb-4" title={L("Mise en route", "البدء", "Getting started")} hint={L("Cinq étapes, à faire une seule fois.", "خمس خطوات تنجز مرة واحدة.", "Five steps, done once.")}>
      <ol className="space-y-1">
        {steps.map(([ok, label, tab], i) => (
          <li key={tab}>
            <button type="button" onClick={() => go(tab)} className={cn("flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-start text-sm hover:bg-muted", ok && "text-muted-foreground")}>
              {ok ? <CircleCheck className="h-4 w-4 text-emerald-600" /> : <Circle className={cn("h-4 w-4", i === next ? "text-primary" : "text-muted-foreground/50")} />}
              <span className={cn("flex-1", i === next && "font-semibold")}>{label}</span>
              {i === next && <ArrowRight className="h-4 w-4 text-primary rtl:rotate-180" />}
            </button>
          </li>))}
      </ol>
    </Panel>
  );
}

/** Déroulé d'un trajet : arrêts, heures prévues et réelles */
export function TripTimeline({ trip, now }: { trip: Trip; now: number }) {
  const { L } = useT();
  const groups = groupsOf(trip);
  const next = trip.status === "running" ? groups.find((g) => g.open)?.pos : undefined;
  return (
    <ol className="space-y-0">
      {groups.map((g) => {
        const s = g.stops[0];
        const at = trip.direction === "to" ? s.boarded_at : s.dropped_at;
        const absent = g.stops.every((x) => x.status === "absent");
        return (
          <li key={g.pos} className={cn("flex gap-3 border-s-2 ps-3 text-sm", g.open ? "border-muted" : "border-emerald-500")}>
            <span className={cn("-ms-[21px] mt-1.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 bg-card text-[9px]", absent ? "border-muted-foreground text-muted-foreground" : g.open ? (g.pos === next ? "border-primary bg-primary" : "border-muted-foreground/40") : "border-emerald-600 bg-emerald-600 text-white")}>
              {absent ? <UserX className="h-2.5 w-2.5" /> : !g.open && <Check className="h-2.5 w-2.5" />}
            </span>
            <span className="min-w-0 flex-1 pb-3">
              {g.stops.map((x) => <span key={x.student_id} className={cn("block truncate", x.status === "absent" && "text-muted-foreground line-through", g.pos === next && "font-semibold")}>{x.name}{x.late_at && <b className="ms-1.5 font-medium text-amber-700 no-underline dark:text-amber-400">{x.late_s !== null ? L(`retard ${mins(x.late_s)} min`, `تأخر ${mins(x.late_s)} د`, `${mins(x.late_s)} min late`) : L("en retard", "متأخر", "late")}</b>}</span>)}
              <span className="text-xs text-muted-foreground">{absent ? L("Absent", "غائب", "Absent") : at ? hm(at) : s.arrived_at && g.open ? L("Le véhicule est devant", "المركبة أمام المنزل", "Vehicle at the stop") : `${L("Prévu", "متوقع", "Planned")} ${hm(s.planned_at)}`}</span>
            </span>
            {g.open && s.eta && <span className="shrink-0 text-end text-xs"><b className="tabular-nums">{hm(s.eta)}</b><span className="block text-muted-foreground">{minutesTo(s.eta, now)} min</span></span>}
          </li>);
      })}
      {trip.direction === "to" && (
        <li className="flex gap-3 border-s-2 border-transparent ps-3 text-sm">
          <span className="-ms-[21px] mt-1 h-4 w-4 shrink-0 rounded bg-teal-700" />
          <span className="flex-1 font-medium">{L("École", "المدرسة", "School")}</span>
          <span className="text-xs font-semibold tabular-nums">{hm(trip.ended_at || trip.end_eta)}</span>
        </li>)}
    </ol>
  );
}

function OverrideDialog({ circuit, data, onClose, onDone }: { circuit: Circuit; data: TabProps["data"]; onClose: () => void; onDone: () => Promise<void> }) {
  const { L } = useT();
  const [driver, setDriver] = useState(circuit.override?.driver_id || "");
  const [vehicle, setVehicle] = useState(circuit.override?.vehicle_id || "");
  const [escort, setEscort] = useState(circuit.override?.escort_id || "");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const { error } = await db.rpc("dir_transport_override", { p_circuit: circuit.id, p_driver: driver || null, p_vehicle: vehicle || null, p_escort: escort || null });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Remplacement enregistré pour aujourd'hui", "تم حفظ التعويض لهذا اليوم", "Replacement saved for today"));
    await onDone();
    onClose();
  };
  const away = (id: string) => (data.staff_absences?.some((a) => a.user_id === id && a.day === data.today) ? ` (${L("absent", "غائب", "absent")})` : "");
  const usual = L("Habituel", "المعتاد", "Usual");
  const name = (list: { id: string; name: string }[], id: string | null) => list.find((x) => x.id === id)?.name || "—";
  return (
    <FormDialog open onClose={onClose} busy={busy} onSubmit={() => void save()} submitLabel={L("Enregistrer", "حفظ", "Save")} title={`${L("Remplacer aujourd'hui", "تعويض اليوم", "Replace today")} · ${circuit.name}`}
      description={L("Valable aujourd'hui seulement. Demain, le circuit reprend son chauffeur et son véhicule habituels.", "صالح لهذا اليوم فقط. غدا يعود المسار إلى سائقه ومركبته المعتادين.", "For today only. Tomorrow the route goes back to its usual driver and vehicle.")}>
      <Field id="ov-d" label={L("Chauffeur", "السائق", "Driver")}><select id="ov-d" className={selectCls} value={driver} onChange={(e) => setDriver(e.target.value)}>
        <option value="">{usual} ({name(data.drivers, circuit.driver_id)})</option>{data.drivers.filter((d) => d.status === "active" && d.id !== circuit.driver_id).map((d) => <option key={d.id} value={d.id}>{d.name}{away(d.id)}</option>)}</select></Field>
      {data.escorts?.length > 0 && <Field id="ov-e" label={L("Accompagnateur", "المرافق", "Escort")}><select id="ov-e" className={selectCls} value={escort} onChange={(e) => setEscort(e.target.value)}>
        <option value="">{usual} ({name(data.escorts, circuit.escort_id)})</option>{data.escorts.filter((d) => d.status === "active" && d.id !== circuit.escort_id).map((d) => <option key={d.id} value={d.id}>{d.name}{away(d.id)}</option>)}</select></Field>}
      <Field id="ov-v" label={L("Véhicule", "المركبة", "Vehicle")}><select id="ov-v" className={selectCls} value={vehicle} onChange={(e) => setVehicle(e.target.value)}>
        <option value="">{usual} ({name(data.vehicles, circuit.vehicle_id)})</option>{data.vehicles.filter((v) => v.id !== circuit.vehicle_id).map((v) => <option key={v.id} value={v.id}>{v.name} · {v.seats} {L("places", "مقعد", "seats")}</option>)}</select></Field>
    </FormDialog>
  );
}

export function LiveTab({ data, manage, reload, go, live, now }: TabProps & { live: { data: Live | null; error: string | null; reload: () => Promise<void> }; now: number }) {
  const { L } = useT();
  const { ask, dialog } = useConfirm();
  const [sel, setSel] = useState<string | null>(null);   // véhicule choisi
  const [override, setOverride] = useState<Circuit | null>(null);
  const running = useMemo(() => (live.data?.trips || []).filter((t) => t.status === "running"), [live.data]);
  const vehicles = live.data?.vehicles || data.vehicles;
  const tripOf = (vehicle: string) => running.find((t) => t.vehicle_id === vehicle);
  const trip = sel ? tripOf(sel) : undefined;
  const chosen = vehicles.find((v) => v.id === sel);
  const circuitOf = (t: Trip) => data.circuits.find((c) => c.id === t.circuit_id);
  const school = data.settings.school_lat !== null && data.settings.school_lng !== null ? { lat: data.settings.school_lat, lng: data.settings.school_lng } : null;
  const stale = (at: string | null) => !at || now - new Date(at).getTime() > STALE_MS;

  const buses: MapBus[] = vehicles.filter((v) => v.lat !== null && v.lng !== null).map((v) => ({ id: v.id, lat: v.lat!, lng: v.lng!, color: v.color, heading: v.heading, label: v.name, stale: stale(v.at), active: v.id === sel }));
  const lines: MapLine[] = running.map((t) => { const c = circuitOf(t); return { id: t.id, coords: c?.plan?.[t.direction]?.line || [], color: c?.color || "#2563eb", faded: !!sel && t.vehicle_id !== sel }; });
  const stops: MapStop[] = trip ? groupsOf(trip).map((g) => ({ id: `${trip.id}-${g.pos}`, lat: g.lat, lng: g.lng, text: String(g.pos), color: g.open ? circuitOf(trip)?.color || "#2563eb" : "#64748b", done: !g.open, title: g.stops.map((s) => s.name).join(", ") })) : [];

  // Passages du jour
  const weekday = ((new Date(`${data.today}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
  const nowMin = (() => { const [h, m] = hm(now).split(":").map(Number); return h * 60 + m; })();
  const today = data.circuits.flatMap((c) => c.runs.filter((r) => r.weekdays.includes(weekday)).map((r) => ({ c, r, t: live.data?.trips.find((t) => t.run_id === r.id) }))).sort((a, b) => (a.r.at < b.r.at ? -1 : 1));
  const departure = (c: Circuit, r: Run) => { const [h, m] = r.at.split(":").map(Number); return h * 60 + m - (r.direction === "to" ? data.settings.margin_min + (c.plan?.to?.duration || 0) / 60 : -5); };
  const late = running.filter((t) => { const g = groupsOf(t).find((x) => x.open); const e = g ? g.stops[0].eta : t.end_eta, p = g ? g.stops[0].planned_at : t.end_planned; return e && p && new Date(e).getTime() - new Date(p).getTime() > 5 * 60000; });
  const kpis: [string, number, boolean?][] = [
    [L("En route", "في الطريق", "On the road"), running.length], [L("Élèves à bord", "تلاميذ على المتن", "Students aboard"), running.reduce((n, t) => n + aboard(t), 0)],
    [L("Trajets en retard", "رحلات متأخرة", "Late trips"), late.length, late.length > 0], [L("Trajets terminés", "رحلات منتهية", "Completed trips"), (live.data?.trips || []).length - running.length],
  ];

  return (
    <div>
      {manage && <Setup data={data} go={go} />}
      <dl className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-4">
        {kpis.map(([label, n, warn]) => <div key={label} className="bg-card px-4 py-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className={cn("text-2xl font-semibold tabular-nums", warn && "text-amber-600")}>{n}</dd></div>)}
      </dl>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <BusMap className="h-[52vh] min-h-[320px] lg:h-[600px]" school={school} buses={buses} lines={lines} stops={stops} follow={sel} fit={`${buses.length > 0}-${running.length}-${sel ? "" : "all"}`} onBus={setSel} />
        <div className="space-y-2 lg:max-h-[600px] lg:overflow-y-auto">
          {live.error && <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{L("Connexion perdue : dernière position connue affichée.", "انقطع الاتصال: يعرض آخر موقع معروف.", "Connection lost: showing the last known position.")}</p>}
          {chosen ? (
            <section className="rounded-lg border bg-card p-4">
              <button type="button" className="mb-3 text-xs font-medium text-primary hover:underline" onClick={() => setSel(null)}>{L("Tous les véhicules", "كل المركبات", "All vehicles")}</button>
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white" style={{ background: chosen.color }}><BusFront className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1"><p className="truncate font-semibold">{chosen.name}</p><p className="text-xs text-muted-foreground">{[chosen.plate, trip?.circuit].filter(Boolean).join(" · ")}</p></div>
                <p className="text-end text-sm"><b className="text-lg tabular-nums">{stale(chosen.at) ? "—" : Math.round(chosen.speed || 0)}</b> km/h</p>
              </div>
              <p className={cn("mt-2 text-xs", stale(chosen.at) && trip ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>{L("Position reçue", "آخر موقع", "Position received")} {ago(chosen.at, now, L)}{chosen.source === "device" ? ` · ${L("boîtier GPS", "جهاز GPS", "GPS unit")}` : chosen.source === "phone" ? ` · ${L("téléphone du chauffeur", "هاتف السائق", "driver's phone")}` : ""}</p>
              {trip ? <>
                <div className="my-3 flex flex-wrap gap-2">
                  {trip.driver_phone && <Button asChild size="sm" variant="outline" className="gap-1.5"><a href={`tel:${trip.driver_phone}`}><Phone className="h-3.5 w-3.5" />{trip.driver}</a></Button>}
                  {manage && <Button size="sm" variant="outline" className="gap-1.5" onClick={() => ask({ title: L("Terminer ce trajet ?", "إنهاء هذه الرحلة؟", "End this trip?"), description: L("À utiliser seulement si le chauffeur a oublié de le terminer. Les parents ne verront plus le véhicule.", "يستعمل فقط إذا نسي السائق إنهاءها. لن يرى الآباء المركبة بعد ذلك.", "Only if the driver forgot to end it. Parents will no longer see the vehicle."), confirmLabel: L("Terminer", "إنهاء", "End"), destructive: true,
                    onConfirm: async () => { const { error } = await db.rpc("dir_transport_end_trip", { p_trip: trip.id }); if (error) toast.error(error.message); await live.reload(); return !error; } })}><Square className="h-3.5 w-3.5" />{L("Terminer", "إنهاء", "End")}</Button>}
                  {trip.escort_phone && <Button asChild size="sm" variant="outline" className="gap-1.5"><a href={`tel:${trip.escort_phone}`}><Phone className="h-3.5 w-3.5" />{trip.escort}</a></Button>}
                </div>
                <p className="mb-3 text-xs text-muted-foreground">{directionLabel(trip.direction, L)} · {L("parti à", "انطلق على", "left at")} {hm(trip.started_at)} · {km(trip.distance_m)} km</p>
                <TripTimeline trip={trip} now={now} />
              </> : <p className="mt-3 text-sm text-muted-foreground">{L("Aucun trajet en cours.", "لا رحلة جارية.", "No trip in progress.")}</p>}
            </section>
          ) : vehicles.length ? [...vehicles].sort((a, b) => Number(!!tripOf(b.id)) - Number(!!tripOf(a.id))).map((v) => {
            const t = tripOf(v.id), next = t && groupsOf(t).find((g) => g.open), done = t ? t.stops.filter((s) => s.status === "boarded" || s.status === "dropped" || s.status === "absent").length : 0;
            const count = t ? (t.direction === "to" ? done : t.stops.filter((s) => s.status !== "boarded").length) : 0;
            return (
              <button key={v.id} type="button" onClick={() => setSel(v.id)} className="block w-full rounded-lg border bg-card p-3 text-start transition-colors hover:border-primary/50">
                <span className="flex items-center gap-2.5">
                  <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white", !t && "opacity-50")} style={{ background: v.color }}><BusFront className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{v.name}</span><span className="block truncate text-xs text-muted-foreground">{t ? `${t.circuit} · ${t.driver}` : v.at ? `${L("Vu", "شوهد", "Seen")} ${ago(v.at, now, L)}` : L("Jamais localisé", "لم يحدد موقعه بعد", "Never located")}</span></span>
                  {t && <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", late.includes(t) ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300")}>{late.includes(t) ? L("En retard", "متأخر", "Late") : shortDirection(t.direction, L)}</span>}
                </span>
                {t && <>
                  <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full" style={{ width: `${(count / Math.max(1, t.stops.length)) * 100}%`, background: v.color }} /></span>
                  <span className="mt-1.5 flex justify-between gap-2 text-xs text-muted-foreground"><span className="truncate">{next ? next.stops.map((s) => s.name).join(", ") : t.direction === "to" ? L("Vers l'école", "نحو المدرسة", "To school") : L("Tous déposés", "تم إيصال الجميع", "All dropped off")}</span><b className="shrink-0 tabular-nums text-foreground">{hm(next ? next.stops[0].eta : t.end_eta)}</b></span>
                </>}
              </button>);
          }) : <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{L("Aucun véhicule pour le moment.", "لا توجد مركبات بعد.", "No vehicle yet.")}</p>}
        </div>
      </div>

      {today.length > 0 && (
        <Panel className="mt-4" title={L("Passages d'aujourd'hui", "رحلات اليوم", "Today's trips")}>
          <ul className="-my-3 divide-y">
            {today.map(({ c, r, t }) => {
              const missing = !t && nowMin > departure(c, r) + 10;
              const driver = data.drivers.find((d) => d.id === (c.override?.driver_id || c.driver_id)), vehicle = data.vehicles.find((v) => v.id === (c.override?.vehicle_id || c.vehicle_id));
              const escort = data.escorts?.find((d) => d.id === (c.override?.escort_id || c.escort_id));
              const off = t ? [] : [driver, escort].filter((x) => x && data.staff_absences?.some((a) => a.user_id === x.id && a.day === data.today));
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                  <b className="w-12 tabular-nums">{r.at}</b>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
                  <span className="min-w-[8rem] flex-1"><b className="font-medium">{c.name}</b> <span className="text-muted-foreground">· {shortDirection(r.direction, L)}</span><span className="block text-xs text-muted-foreground">{[driver?.name || L("sans chauffeur", "بدون سائق", "no driver"), vehicle?.name || L("sans véhicule", "بدون مركبة", "no vehicle"), escort?.name].filter(Boolean).join(" · ")}{off.length > 0 && <b className="text-red-700 dark:text-red-400"> · {L("absent aujourd'hui :", "غائب اليوم:", "absent today:")} {off.map((x) => x!.name).join(", ")}</b>}{c.override && <b className="text-primary"> · {L("remplacement", "تعويض", "replacement")}</b>}</span></span>
                  <span className={cn("text-xs font-medium", t?.status === "running" ? "text-emerald-700 dark:text-emerald-400" : missing ? "text-red-700 dark:text-red-400" : "text-muted-foreground")}>
                    {t ? (t.status === "running" ? L("En route", "في الطريق", "On the road") : `${L("Terminé à", "انتهت على", "Ended at")} ${hm(t.ended_at)}`) : missing ? L("Pas encore parti", "لم تنطلق بعد", "Not left yet") : L("À venir", "قادمة", "Upcoming")}</span>
                  {manage && t?.status === "done" && <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground" title={L("Effacer ce trajet pour le refaire", "مسح هذه الرحلة لإعادتها", "Erase this trip to redo it")} aria-label={L("Effacer ce trajet", "مسح هذه الرحلة", "Erase this trip")} onClick={() => ask({ title: L("Effacer ce trajet ?", "مسح هذه الرحلة؟", "Erase this trip?"), description: L("Pour un essai ou un départ par erreur : les heures et les retards de ce trajet sont supprimés, et le chauffeur peut le refaire aujourd'hui.", "لرحلة تجريبية أو انطلاق بالخطأ: تحذف أوقات وتأخرات هذه الرحلة ويمكن للسائق إعادتها اليوم.", "For a test or a trip started by mistake: its times and lateness are deleted, and the driver can redo it today."), confirmLabel: L("Effacer", "مسح", "Erase"), destructive: true,
                    onConfirm: async () => { const { error } = await db.rpc("dir_transport_reset_trip", { p_trip: t.id }); if (error) toast.error(error.message); await live.reload(); return !error; } })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                  {manage && !t && <Button size="sm" variant="ghost" className="h-8 gap-1.5" onClick={() => setOverride(c)}><RotateCcw className="h-3.5 w-3.5" />{L("Remplacer", "تعويض", "Replace")}</Button>}
                </li>);
            })}
          </ul>
        </Panel>)}
      {override && <OverrideDialog circuit={override} data={data} onClose={() => setOverride(null)} onDone={reload} />}
      {dialog}
    </div>
  );
}
