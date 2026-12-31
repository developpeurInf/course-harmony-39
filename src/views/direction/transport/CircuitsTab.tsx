import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, Loader2, Pencil, Plus, RefreshCw, Route, Sparkles, Trash2, UserMinus, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import BusMap from "@/components/transport/BusMap";
import { useConfirm } from "@/views/admin/ConfirmDialog";
import { db, useT } from "@/views/admin/adminShared";
import { cn } from "@/lib/utils";
import { directionLabel, km, mins, shortDirection, stopTime, WEEKDAYS } from "@/lib/transport/format";
import { groupStops, splitStops, type Stop } from "@/lib/transport/optimize";
import { buildPlan, planDirection } from "@/lib/transport/plan";
import type { Circuit, Direction, LatLng, Run, TransportData, TStudent } from "@/lib/transport/types";
import type { TabProps } from "../DirTransport";
import { Empty, Field, FormDialog, Panel, selectCls, TextField } from "../dirShared";
import { StudentPicker } from "./StudentsTab";
import { ColorDots, COLORS } from "./VehiclesTab";

const schoolOf = (d: TransportData): LatLng | null => d.settings.school_lat !== null && d.settings.school_lng !== null ? { lat: d.settings.school_lat, lng: d.settings.school_lng } : null;
/** Au-delà, l'enfant passe trop de temps à bord : la direction est prévenue */
const LONG_RIDE_S = 60 * 60;
const DEFAULT_RUNS: Run[] = [{ direction: "to", at: "08:00", weekdays: [1, 2, 3, 4, 5] }, { direction: "from", at: "18:00", weekdays: [1, 2, 3, 4, 5] }];

function RunsEditor({ runs, onChange }: { runs: Run[]; onChange: (r: Run[]) => void }) {
  const { L, rtl } = useT();
  const set = (i: number, p: Partial<Run>) => onChange(runs.map((r, k) => (k === i ? { ...r, ...p } : r)));
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{L("Horaires des passages", "أوقات الرحلات", "Trip times")}</p>
      {runs.map((r, i) => (
        <div key={r.id || `n${i}`} className="flex flex-wrap items-center gap-2 rounded-md border p-2">
          <select className={`${selectCls} !h-9 !w-auto`} value={r.direction} onChange={(e) => set(i, { direction: e.target.value as Direction })} aria-label={L("Sens", "الاتجاه", "Direction")}><option value="to">{L("Entrée à", "الدخول على", "School starts at")}</option><option value="from">{L("Sortie à", "الخروج على", "School ends at")}</option></select>
          <input type="time" required value={r.at} onChange={(e) => set(i, { at: e.target.value })} className="h-9 rounded-md border bg-background px-2 text-sm" aria-label={L("Heure", "الساعة", "Time")} />
          <span className="flex flex-wrap gap-1">{WEEKDAYS.map((w, d) => { const day = d + 1, active = r.weekdays.includes(day); return <button key={day} type="button" aria-pressed={active} title={L(...w)} onClick={() => { const next = active ? r.weekdays.filter((x) => x !== day) : [...r.weekdays, day].sort(); if (next.length) set(i, { weekdays: next }); }} className={cn("h-8 min-w-8 rounded-md px-1.5 text-xs font-medium", active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{rtl ? L(...w) : L(...w).slice(0, 2)}</button>; })}</span>
          <Button type="button" size="icon" variant="ghost" className="ms-auto h-8 w-8 text-destructive" aria-label={L("Retirer", "إزالة", "Remove")} onClick={() => onChange(runs.filter((_, k) => k !== i))}><Trash2 className="h-4 w-4" /></Button>
        </div>))}
      <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={() => onChange([...runs, { direction: runs.length % 2 ? "from" : "to", at: runs.length % 2 ? "12:00" : "14:00", weekdays: runs[0]?.weekdays || [1, 2, 3, 4, 5] }])}><Plus className="h-3.5 w-3.5" />{L("Ajouter un passage", "إضافة رحلة", "Add a trip")}</Button>
    </div>
  );
}

type Form = { id: string | null; name: string; color: string; vehicle_id: string; driver_id: string; escort_name: string; escort_phone: string; runs: Run[] };

/** Répartit les élèves entre les véhicules choisis et crée les circuits qui manquent */
function AutoDialog({ data, onClose, onDone }: { data: TransportData; onClose: () => void; onDone: () => Promise<void> }) {
  const { L } = useT();
  const school = schoolOf(data)!;
  const [vehicles, setVehicles] = useState(data.vehicles.map((v) => v.id));
  const [all, setAll] = useState(!data.circuits.length);
  const [runs, setRuns] = useState<Run[]>(DEFAULT_RUNS);
  const [step, setStep] = useState("");
  const chosen = data.vehicles.filter((v) => vehicles.includes(v.id)).map((v) => ({ v, circuit: data.circuits.find((c) => c.vehicle_id === v.id) }));
  const located = data.students.filter((s): s is TStudent & LatLng => s.on && s.lat !== null && s.lng !== null);
  // tout redistribuer ne touche que les circuits des véhicules choisis
  const ours = new Set(chosen.map((x) => x.circuit?.id).filter(Boolean));
  const pool = located.filter((s) => !s.circuit_id || (all && ours.has(s.circuit_id)));
  const taken = (id?: string) => (all || !id ? 0 : data.students.filter((s) => s.circuit_id === id).length)
    || (all && id ? data.students.filter((s) => s.circuit_id === id && s.lat === null).length : 0);
  const seats = chosen.map((x) => Math.max(0, x.v.seats - taken(x.circuit?.id)));
  const groups = pool.length && chosen.length ? splitStops(groupStops(pool), seats, school) : null;
  const missing = data.students.filter((s) => s.on && s.lat === null).length;
  const needRuns = chosen.some((x) => !x.circuit);

  const apply = async () => {
    if (!groups) return;
    try {
      const ids: string[] = [];
      const call = async (fn: string, args: Record<string, unknown>) => { const { data: r, error } = await db.rpc(fn, args); if (error) throw new Error(error.message); return r; };
      setStep(L("Création des circuits…", "إنشاء المسارات…", "Creating the routes…"));
      for (let i = 0; i < chosen.length; i++) {
        const x = chosen[i];
        ids.push(x.circuit?.id || (groups[i].length ? await call("dir_transport_save_circuit", { p_id: null, p: { name: `${L("Circuit", "المسار", "Route")} ${x.v.name}`, color: x.v.color, vehicle_id: x.v.id, runs } }) : ""));
      }
      setStep(L("Répartition des élèves…", "توزيع التلاميذ…", "Assigning students…"));
      // d'abord libérer les places, puis remplir : aucun véhicule ne dépasse sa capacité en route
      if (all && pool.some((s) => s.circuit_id)) await call("dir_transport_assign", { p_students: pool.filter((s) => s.circuit_id).map((s) => s.id), p_circuit: null });
      for (let i = 0; i < chosen.length; i++) {
        const list = groups[i].flatMap((g) => g.ids);
        if (list.length) await call("dir_transport_assign", { p_students: list, p_circuit: ids[i] });
      }
      toast.success(L("Élèves répartis. Les itinéraires se calculent.", "تم توزيع التلاميذ. جار حساب خطوط السير.", "Students assigned. Computing the itineraries."));
      await onDone();
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
      await onDone();
    }
    setStep("");
  };
  return (
    <FormDialog open onClose={onClose} busy={!!step} disabled={!groups} onSubmit={() => void apply()} submitLabel={step || L("Répartir", "توزيع", "Assign")} title={L("Répartir automatiquement", "التوزيع التلقائي", "Assign automatically")}
      description={L("L'application regroupe les élèves qui habitent dans la même direction, selon les places de chaque véhicule.", "يجمع التطبيق التلاميذ القاطنين في نفس الاتجاه حسب مقاعد كل مركبة.", "The app groups students who live in the same direction, within each vehicle's seats.")}>
      <div className="space-y-1.5"><p className="text-sm font-medium">{L("Véhicules à utiliser", "المركبات المستعملة", "Vehicles to use")}</p>
        {data.vehicles.map((v) => { const i = chosen.findIndex((x) => x.v.id === v.id), n = groups && i >= 0 ? groups[i].reduce((a, g) => a + g.ids.length, 0) : null; return (
          <label key={v.id} className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={vehicles.includes(v.id)} onChange={(e) => setVehicles(e.target.checked ? [...vehicles, v.id] : vehicles.filter((x) => x !== v.id))} /><span className="h-3 w-3 rounded-full" style={{ background: v.color }} /><span className="flex-1">{v.name}</span>{i >= 0 && <span className="text-xs tabular-nums text-muted-foreground">{n !== null && <b className="text-foreground">+{n} · </b>}{seats[i]} {L("places libres", "مقعد شاغر", "free seats")}</span>}</label>); })}</div>
      {data.circuits.length > 0 && <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4" checked={all} onChange={(e) => setAll(e.target.checked)} /><span>{L("Recommencer aussi la répartition des circuits de ces véhicules", "إعادة توزيع مسارات هذه المركبات أيضا", "Also redo the assignment of these vehicles' routes")}</span></label>}
      {needRuns && <RunsEditor runs={runs} onChange={setRuns} />}
      <p className={cn("text-sm", groups || !pool.length ? "text-muted-foreground" : "font-medium text-destructive")}>{!pool.length ? L("Aucun élève à répartir.", "لا يوجد تلميذ للتوزيع.", "No student to assign.") : groups ? L(`${pool.length} élèves à répartir.`, `${pool.length} تلميذ للتوزيع.`, `${pool.length} students to assign.`) : L(`Pas assez de places pour ${pool.length} élèves.`, `المقاعد غير كافية لـ ${pool.length} تلميذ.`, `Not enough seats for ${pool.length} students.`)}{missing > 0 && ` ${L(`${missing} sans maison placée seront ignorés.`, `سيتم تجاهل ${missing} بدون منزل محدد.`, `${missing} without a placed home will be skipped.`)}`}</p>
    </FormDialog>
  );
}

export function CircuitsTab({ data, manage, reload, go }: TabProps) {
  const { L } = useT();
  const { ask, dialog } = useConfirm();
  const [sel, setSel] = useState<string | null>(data.circuits[0]?.id || null);
  const [dir, setDir] = useState<Direction>("to");
  const [f, setF] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<string[] | null>(null);
  const [auto, setAuto] = useState(false);
  const [computing, setComputing] = useState<string | null>(null);
  const school = schoolOf(data);
  const c = data.circuits.find((x) => x.id === sel) || data.circuits[0];
  const membersOf = useCallback((id: string) => data.students.filter((s) => s.circuit_id === id), [data.students]);
  const vehicle = c && data.vehicles.find((v) => v.id === c.vehicle_id), driver = c && data.drivers.find((d) => d.id === c.driver_id);
  const members = c ? membersOf(c.id) : [];
  const plan = c?.plan?.[dir] || null;
  const nameOf = (id: string) => data.students.find((s) => s.id === id)?.name || "—";

  const compute = useCallback(async (circuit: Circuit, quiet = false) => {
    if (!school) return;
    setComputing(circuit.id);
    const p = await buildPlan(membersOf(circuit.id), school);
    const { error } = await db.rpc("dir_transport_save_plan", { p_circuit: circuit.id, p_plan: p, p_key: circuit.key });
    if (error) toast.error(error.message);
    else if (!quiet) toast.success(L("Itinéraire calculé", "تم حساب خط السير", "Itinerary computed"));
    await reload();
    setComputing(null);
  }, [school, membersOf, reload, L]);

  // Groupe complet ou modifié : l'itinéraire est recalculé tout seul, un circuit à la fois
  const tried = useRef(new Set<string>());
  useEffect(() => {
    if (!manage || !school || computing) return;
    const todo = data.circuits.find((x) => (x.stale || !x.plan) && !tried.current.has(x.id + x.key) && membersOf(x.id).some((s) => s.lat !== null));
    if (!todo) return;
    tried.current.add(todo.id + todo.key);
    void compute(todo, true);
  }, [data, manage, school, computing, compute, membersOf]);

  const move = async (i: number, by: number) => {
    if (!c?.plan || !plan || !school) return;
    const stops: Stop[] = plan.stops.map(({ ids, lat, lng }) => ({ ids, lat, lng }));
    const [x] = stops.splice(i, 1);
    stops.splice(i + by, 0, x);
    setComputing(c.id);
    const next = await planDirection(stops, school, dir, true);
    const { error } = await db.rpc("dir_transport_save_plan", { p_circuit: c.id, p_plan: { ...c.plan, [dir]: next }, p_key: c.key });
    if (error) toast.error(error.message);
    await reload();
    setComputing(null);
  };
  const save = async () => {
    if (!f) return;
    setBusy(true);
    const { data: id, error } = await db.rpc("dir_transport_save_circuit", { p_id: f.id, p: f });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setF(null);
    await reload();
    setSel(id);
  };
  const assign = async (ids: string[], circuit: string | null) => {
    setBusy(true);
    const { error } = await db.rpc("dir_transport_assign", { p_students: ids, p_circuit: circuit });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setAdding(null);
    await reload();
  };
  const blank = () => setF({ id: null, name: "", color: COLORS[(data.circuits.length + 1) % COLORS.length], vehicle_id: "", driver_id: "", escort_name: "", escort_phone: "", runs: DEFAULT_RUNS });
  const edit = (x: Circuit) => setF({ id: x.id, name: x.name, color: x.color, vehicle_id: x.vehicle_id || "", driver_id: x.driver_id || "", escort_name: x.escort_name || "", escort_phone: x.escort_phone || "", runs: x.runs });
  const canAuto = !!school && data.vehicles.length > 0 && data.students.some((s) => s.on && s.lat !== null);
  const actions = manage && <div className="flex flex-wrap justify-center gap-2">
    <Button variant="outline" className="gap-1.5" disabled={!canAuto} onClick={() => setAuto(true)}><Sparkles className="h-4 w-4" />{L("Répartir automatiquement", "توزيع تلقائي", "Assign automatically")}</Button>
    <Button className="gap-1.5" onClick={blank}><Plus className="h-4 w-4" />{L("Nouveau circuit", "مسار جديد", "New route")}</Button></div>;
  const unplaced = members.filter((s) => s.lat === null);
  const run = c?.runs.find((r) => r.direction === dir);

  return (
    <div>
      {!school && <p className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"><AlertTriangle className="h-4 w-4" />{L("Placez d'abord l'école sur la carte : tous les itinéraires en dépendent.", "حدد أولا موقع المدرسة على الخريطة: كل المسارات تعتمد عليه.", "Place the school on the map first: every itinerary depends on it.")}{manage && <button type="button" className="font-semibold underline" onClick={() => go("settings")}>{L("Placer l'école", "تحديد المدرسة", "Place the school")}</button>}</p>}
      {!c ? <Empty icon={Route} action={actions}>{L("Un circuit réunit un véhicule, un chauffeur et un groupe d'élèves.", "يجمع المسار مركبة وسائقا ومجموعة من التلاميذ.", "A route brings together a vehicle, a driver and a group of students.")}</Empty> : <>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">{data.circuits.map((x) => <button key={x.id} type="button" aria-pressed={x.id === c.id} onClick={() => setSel(x.id)} className={cn("flex h-9 items-center gap-2 rounded-full border px-3 text-sm font-medium", x.id === c.id ? "border-primary bg-accent" : "bg-card hover:bg-muted")}><span className="h-2.5 w-2.5 rounded-full" style={{ background: x.color }} />{x.name}{computing === x.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : (x.stale || !x.plan) && <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-label={L("Itinéraire à calculer", "خط السير يحتاج إلى حساب", "Itinerary to compute")} />}</button>)}</div>
          {actions}
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <div className="flex rounded-md border p-0.5" role="group">{(["to", "from"] as const).map((d) => <button key={d} type="button" aria-pressed={dir === d} onClick={() => setDir(d)} className={cn("h-8 rounded px-3 text-sm font-medium", dir === d ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{shortDirection(d, L)}</button>)}</div>
              {plan && <p className="text-sm text-muted-foreground"><b className="text-foreground">{km(plan.distance)} km</b> · <b className="text-foreground">{mins(plan.duration)} min</b> · {plan.stops.length} {L("arrêts", "محطات", "stops")}{plan.approx && <span className="text-amber-700 dark:text-amber-400"> · {L("estimation à vol d'oiseau", "تقدير بخط مستقيم", "straight-line estimate")}</span>}</p>}
              {manage && school && members.length > 0 && <Button size="sm" variant="ghost" className="ms-auto gap-1.5" disabled={!!computing} onClick={() => void compute(c)}><RefreshCw className={cn("h-3.5 w-3.5", computing === c.id && "animate-spin")} />{L("Recalculer", "إعادة الحساب", "Recompute")}</Button>}
            </div>
            <BusMap className="h-[52vh] min-h-[320px] lg:h-[560px]" school={school} fit={`${c.id}-${dir}-${c.plan_at}`} lines={plan ? [{ id: c.id, coords: plan.line, color: c.color, dashed: plan.approx }] : []}
              stops={plan ? plan.stops.map((s, i) => ({ id: `${c.id}-${dir}-${i}`, lat: s.lat, lng: s.lng, text: String(i + 1), color: c.color, title: s.ids.map(nameOf).join(", ") })) : members.filter((s) => s.lat !== null).map((s) => ({ id: s.id, lat: s.lat!, lng: s.lng!, text: "•", color: c.color, title: s.name }))} />
          </div>
          <div className="space-y-4">
            <Panel title={c.name} hint={c.runs.map((r) => `${shortDirection(r.direction, L)} ${r.at}`).join(" · ") || L("Aucun horaire", "لا توقيت", "No times")} actions={manage && <div className="flex"><Button size="icon" variant="ghost" className="h-8 w-8" aria-label={L("Modifier", "تعديل", "Edit")} onClick={() => edit(c)}><Pencil className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" aria-label={L("Supprimer", "حذف", "Delete")} onClick={() => ask({ title: L(`Supprimer ${c.name} ?`, `حذف ${c.name}؟`, `Delete ${c.name}?`), description: L("Les élèves restent inscrits au transport, sans circuit.", "يبقى التلاميذ مسجلين في النقل بدون مسار.", "Students stay registered for transport, without a route."), destructive: true, confirmLabel: L("Supprimer", "حذف", "Delete"), onConfirm: async () => { const { error } = await db.rpc("dir_transport_delete_circuit", { p_id: c.id }); if (error) toast.error(error.message); await reload(); return !error; } })}><Trash2 className="h-4 w-4" /></Button></div>}>
              <dl className="space-y-1.5 text-sm">
                {([[L("Véhicule", "المركبة", "Vehicle"), vehicle?.name], [L("Chauffeur", "السائق", "Driver"), driver?.name], [L("Accompagnateur", "المرافق", "Escort"), c.escort_name || "—"]] as [string, string | undefined][]).map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted-foreground">{k}</dt><dd className={cn("truncate font-medium", !v && "text-amber-700 dark:text-amber-400")}>{v || L("à choisir", "يجب اختياره", "to choose")}</dd></div>)}
              </dl>
              {vehicle && <div className="mt-3"><div className="flex justify-between text-xs text-muted-foreground"><span>{L("Places occupées", "المقاعد المشغولة", "Seats taken")}</span><b className="tabular-nums text-foreground">{members.length} / {vehicle.seats}</b></div><div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (members.length / vehicle.seats) * 100)}%`, background: c.color }} /></div></div>}
              {plan && plan.duration > LONG_RIDE_S && <p className="mt-3 flex items-start gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{L("Plus d'une heure de trajet : pensez à partager ce groupe entre deux véhicules.", "أكثر من ساعة من الطريق: فكر في تقسيم المجموعة على مركبتين.", "Over an hour of travel: consider splitting this group between two vehicles.")}</p>}
            </Panel>
            <Panel title={directionLabel(dir, L)} actions={manage && <Button size="sm" variant="outline" className="h-8 gap-1.5" onClick={() => setAdding([])}><UserPlus className="h-3.5 w-3.5" />{L("Ajouter", "إضافة", "Add")}</Button>}>
              {members.length === 0 ? <p className="text-sm text-muted-foreground"><Users className="mb-1 h-5 w-5 opacity-50" />{L("Ajoutez le groupe d'élèves : l'itinéraire se calcule ensuite tout seul.", "أضف مجموعة التلاميذ: يحسب خط السير بعد ذلك تلقائيا.", "Add the group of students: the itinerary is then computed for you.")}</p> : (
                <ol className="-my-1 max-h-[380px] space-y-0.5 overflow-y-auto">
                  {plan?.stops.map((s, i) => (
                    <li key={`${dir}-${s.ids[0]}`} className="group flex items-center gap-2 rounded-md py-1 text-sm">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: c.color }}>{i + 1}</span>
                      <span className="min-w-0 flex-1">{s.ids.map((id) => <span key={id} className="flex items-center gap-1"><span className="truncate">{nameOf(id)}</span>{manage && <button type="button" className="rounded p-0.5 text-muted-foreground hover:text-destructive" aria-label={L(`Retirer ${nameOf(id)}`, `إزالة ${nameOf(id)}`, `Remove ${nameOf(id)}`)} onClick={() => void assign([id], null)}><UserMinus className="h-3 w-3" /></button>}</span>)}</span>
                      {run && <span className="text-xs tabular-nums text-muted-foreground">{stopTime(plan, s.cum, run.at, dir, data.settings.margin_min)}</span>}
                      {manage && <span className="flex flex-col"><button type="button" disabled={i === 0 || !!computing} className="text-muted-foreground hover:text-foreground disabled:opacity-25" aria-label={L("Monter", "إلى الأعلى", "Move up")} onClick={() => void move(i, -1)}><ChevronUp className="h-3.5 w-3.5" /></button><button type="button" disabled={i === plan.stops.length - 1 || !!computing} className="text-muted-foreground hover:text-foreground disabled:opacity-25" aria-label={L("Descendre", "إلى الأسفل", "Move down")} onClick={() => void move(i, 1)}><ChevronDown className="h-3.5 w-3.5" /></button></span>}
                    </li>))}
                  {!plan && <li className="py-1 text-sm text-muted-foreground">{computing === c.id ? L("Calcul de l'itinéraire…", "جار حساب خط السير…", "Computing the itinerary…") : L("Pas d'itinéraire dans ce sens.", "لا خط سير في هذا الاتجاه.", "No itinerary in this direction.")}</li>}
                </ol>)}
              {unplaced.length > 0 && <div className="mt-3 border-t pt-3 text-xs"><p className="font-semibold text-amber-700 dark:text-amber-400">{L("Maison à placer sur la carte :", "منازل يجب تحديدها على الخريطة:", "Homes to place on the map:")}</p><p className="text-muted-foreground">{unplaced.map((s) => s.name).join(", ")}</p><button type="button" className="mt-1 font-medium text-primary hover:underline" onClick={() => go("students")}>{L("Placer les maisons", "تحديد المنازل", "Place the homes")}</button></div>}
            </Panel>
          </div>
        </div></>}

      <FormDialog wide open={!!f} onClose={() => setF(null)} busy={busy} onSubmit={() => void save()} submitLabel={L("Enregistrer", "حفظ", "Save")} title={f?.id ? L("Modifier le circuit", "تعديل المسار", "Edit route") : L("Nouveau circuit", "مسار جديد", "New route")}
        description={L("Un chauffeur ou un véhicule peut servir à plusieurs circuits, tant que les horaires ne se chevauchent pas.", "يمكن لسائق أو مركبة خدمة عدة مسارات ما دامت الأوقات لا تتداخل.", "A driver or vehicle can serve several routes, as long as the times do not overlap.")}>
        {f && <>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="c-n" required maxLength={60} label={L("Nom", "الاسم", "Name")} placeholder={L("Quartier Nord", "الحي الشمالي", "North district")} value={f.name} onChange={(v) => setF({ ...f, name: v })} />
            <Field id="c-c" label={L("Couleur", "اللون", "Colour")}><ColorDots value={f.color} onChange={(v) => setF({ ...f, color: v })} /></Field>
            <Field id="c-v" label={L("Véhicule", "المركبة", "Vehicle")}><select id="c-v" className={selectCls} value={f.vehicle_id} onChange={(e) => setF({ ...f, vehicle_id: e.target.value })}><option value="">{L("À choisir plus tard", "لاحقا", "Choose later")}</option>{data.vehicles.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.seats} {L("places", "مقعد", "seats")}</option>)}</select></Field>
            <Field id="c-d" label={L("Chauffeur", "السائق", "Driver")}><select id="c-d" className={selectCls} value={f.driver_id} onChange={(e) => setF({ ...f, driver_id: e.target.value })}><option value="">{L("À choisir plus tard", "لاحقا", "Choose later")}</option>{data.drivers.filter((d) => d.status === "active" || d.id === f.driver_id).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
            <TextField id="c-e" label={L("Accompagnateur (facultatif)", "المرافق (اختياري)", "Escort (optional)")} value={f.escort_name} onChange={(v) => setF({ ...f, escort_name: v })} />
            <TextField id="c-ep" type="tel" dir="ltr" label={L("Téléphone de l'accompagnateur", "هاتف المرافق", "Escort's phone")} value={f.escort_phone} onChange={(v) => setF({ ...f, escort_phone: v })} />
          </div>
          <RunsEditor runs={f.runs} onChange={(runs) => setF({ ...f, runs })} />
        </>}
      </FormDialog>
      {c && <FormDialog open={!!adding} onClose={() => setAdding(null)} busy={busy} disabled={!adding?.length} onSubmit={() => void assign(adding || [], c.id)} submitLabel={L("Ajouter au circuit", "إضافة إلى المسار", "Add to the route")} title={L(`Ajouter à ${c.name}`, `إضافة إلى ${c.name}`, `Add to ${c.name}`)} description={L("Un élève déjà dans un autre circuit est déplacé ici.", "ينقل إلى هنا التلميذ الموجود في مسار آخر.", "A student already on another route is moved here.")}>
        {adding && <StudentPicker students={data.students.filter((s) => s.on && s.circuit_id !== c.id)} value={adding} onChange={setAdding} max={vehicle ? vehicle.seats - members.length : undefined} hint={(s) => data.circuits.find((x) => x.id === s.circuit_id)?.name || (s.lat === null ? L("maison à placer", "منزل غير محدد", "home not placed") : "")} />}
        {adding && !data.students.some((s) => s.on) && <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => go("students")}>{L("Inscrire d'abord des élèves au transport", "سجل التلاميذ في النقل أولا", "Register students for transport first")}</button>}
      </FormDialog>}
      {auto && school && <AutoDialog data={data} onClose={() => setAuto(false)} onDone={reload} />}
      {dialog}
    </div>
  );
}
