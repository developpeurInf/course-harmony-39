import { useEffect, useRef, useState } from "react";
import { Check, Clock, CloudOff, Flag, LocateFixed, LocateOff, Map as MapIcon, MapPin, MessageCircle, Navigation, Phone, Siren, Smartphone, TriangleAlert, Undo2, UserX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import BusMap from "@/components/transport/BusMap";
import { db, useT } from "@/views/admin/adminShared";
import { cn } from "@/lib/utils";
import { aboard, groupsOf, hm, km, openStatus, shortDirection } from "@/lib/transport/format";
import { dist, navLink, wazeLink } from "@/lib/transport/geo";
import type { DriverDay, Trip, TripStop } from "@/lib/transport/types";
import { flushPush } from "@/lib/transport/push";
import { useDriverTrip, waited, type GpsState, type Mark } from "@/lib/transport/useDriverTrip";
import { useNow } from "@/lib/transport/usePoll";
import { whatsappLink } from "@/lib/whatsapp";

type Incident = "sos" | "breakdown" | "traffic" | "other";

/** Trajet réel : position du téléphone, file d'attente hors réseau, envoi à la base */
export default function DriverTrip({ initial, school, device, color, waitMin, escort, onFinished }: { initial: Trip; escort?: boolean; school: DriverDay["school"]; device: boolean; color: string; waitMin: number; onFinished: () => void }) {
  const { L } = useT();
  const { flush, ...live } = useDriverTrip(initial, (m) => toast.error(m), !escort);
  // terminé par l'autre adulte à bord ou par la direction
  const over = live.trip.status === "done", left = useRef(false);
  useEffect(() => { if (over && !left.current) { left.current = true; toast.info(L("Ce trajet est terminé", "انتهت هذه الرحلة", "This trip is finished")); onFinished(); } }, [over, onFinished, L]);
  const now = useNow(null, 1000);
  const report = async (kind: Incident, note: string) => {
    const { error } = await db.rpc("driver_event", { p_trip: initial.id, p_kind: kind, p_note: note.trim() || null });
    if (error) { toast.error(error.code ? error.message : L("Pas de réseau : appelez l'école.", "لا توجد شبكة: اتصل بالمدرسة.", "No network: call the school.")); return false; }
    toast.success(L("La direction est prévenue", "تم إشعار الإدارة", "The school has been notified"));
    flushPush();
    return true;
  };
  const finish = async () => {
    await flush();
    const { error } = await db.rpc("driver_finish", { p_trip: initial.id, p_empty: true });
    if (error) { toast.error(error.code ? error.message : L("Pas de réseau : réessayez dans un instant.", "لا توجد شبكة: أعد المحاولة بعد قليل.", "No network: try again in a moment.")); return; }
    left.current = true;
    toast.success(L("Trajet terminé. Merci !", "انتهت الرحلة. شكرا!", "Trip finished. Thank you!"));
    flushPush();
    onFinished();
  };
  return <DriverTripView {...live} escort={escort} pos={escort ? live.trip.bus || null : live.pos} now={now} school={school} device={device} color={color} waitMin={waitMin} report={report} finish={finish} />;
}

interface ViewProps {
  trip: Trip; pos: { lat: number; lng: number; heading: number | null } | null; gps: GpsState; online: boolean; awake: boolean; waiting: number; mark: (students: string[], status: Mark) => void;
  now: number; school: DriverDay["school"]; device: boolean; color: string; waitMin: number;
  report: (kind: Incident, note: string) => Promise<boolean>; finish: () => Promise<void>;
  /** aperçu dans la simulation de la direction */
  preview?: boolean;
  /** écran de l'accompagnateur : ni position à partager, ni guidage */
  escort?: boolean;
}

/** Écran de conduite : un seul arrêt à la fois, gros boutons, itinéraire sur la carte */
export function DriverTripView({ trip, pos, gps, online, awake, waiting, mark, now, school, device, color, waitMin, report: send, finish: end_, preview, escort }: ViewProps) {
  const { L, rtl } = useT();
  const [chosen, setChosen] = useState<number | null>(null);
  const [follow, setFollow] = useState(true);
  const [all, setAll] = useState(0);
  const [incident, setIncident] = useState(false);
  const [note, setNote] = useState("");
  const [end, setEnd] = useState(false);
  const [busy, setBusy] = useState(false);
  const to = trip.direction === "to";
  const groups = groupsOf(trip);
  const open = openStatus(trip);
  const next = groups.find((g) => g.open);
  const cur = groups.find((g) => g.pos === chosen) || next;
  const place = school.lat !== null && school.lng !== null ? { lat: school.lat, lng: school.lng } : null;
  const here = !!cur?.stops.some((s) => s.arrived_at && s.status === open);   // devant la maison : plus besoin de guidage
  const target = cur || (to ? place : null);
  const away = target && pos ? dist(pos, target) : null;
  const eta = cur ? cur.stops.find((s) => s.status === open)?.eta || cur.stops[0].planned_at : to ? trip.end_eta || trip.end_planned : null;
  const left = trip.stops.filter((s) => s.status === open).length;

  const set = (list: TripStop[], status: Mark) => {
    mark(list.map((s) => s.student_id), status);
    if (status === "undo" || status === "late") return;
    navigator.vibrate?.(40);
    // arrêt terminé : l'écran passe tout seul au suivant
    if (cur && cur.stops.every((s) => s.status !== open || list.some((x) => x.student_id === s.student_id))) setChosen(null);
  };
  const report = async (kind: Incident, text = note) => {
    setBusy(true);
    const ok = await send(kind, text);
    setBusy(false);
    if (ok) { setIncident(false); setNote(""); }
  };
  const finish = async () => { setBusy(true); await end_(); setBusy(false); setEnd(false); };

  const alert = !escort && (gps === "denied" || gps === "none") ? { icon: LocateOff, tone: "bg-red-600 text-white", text: device ? L("Position du téléphone bloquée : le boîtier du véhicule prend le relais.", "موقع الهاتف محظور: جهاز المركبة يتولى التتبع.", "Phone location blocked: the vehicle's tracker takes over.") : L("Autorisez la position dans les réglages du téléphone : les parents ne voient pas le véhicule.", "اسمح بتحديد الموقع في إعدادات الهاتف: الآباء لا يرون المركبة.", "Allow location in the phone settings: parents cannot see the vehicle.") }
    : !online ? { icon: CloudOff, tone: "bg-amber-500 text-black", text: L("Pas de réseau. Continuez : tout sera envoyé au retour du réseau.", "لا توجد شبكة. واصل: سيرسل كل شيء عند عودتها.", "No network. Carry on: everything will be sent when it returns.") }
      : escort ? null : gps === "weak" ? { icon: LocateFixed, tone: "bg-amber-500 text-black", text: L("Signal GPS faible.", "إشارة GPS ضعيفة.", "Weak GPS signal.") }
        : !awake ? { icon: Smartphone, tone: "bg-muted", text: L("Gardez l'écran allumé et cette page ouverte.", "أبق الشاشة مضاءة وهذه الصفحة مفتوحة.", "Keep the screen on and this page open.") } : null;

  return (
    <main className="flex flex-1 flex-col">
      <div className="flex items-center gap-3 px-3 py-2 text-sm">
        <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", gps === "ok" && online ? "animate-pulse bg-emerald-500" : "bg-amber-500")} />
        <span className="min-w-0 flex-1 truncate font-medium">{trip.circuit} · {shortDirection(trip.direction, L)}</span>
        <span className="tabular-nums text-muted-foreground">{L(`${aboard(trip)} à bord`, `${aboard(trip)} على المتن`, `${aboard(trip)} aboard`)}</span>
        <Button size="sm" variant="destructive" className="h-10 gap-1.5" onClick={() => setIncident(true)}><Siren className="h-4 w-4" />{L("Alerte", "إنذار", "Alert")}</Button>
      </div>
      {alert && <p role="status" className={cn("flex items-center gap-2 px-3 py-2 text-sm font-medium", alert.tone)}><alert.icon className="h-4 w-4 shrink-0" />{alert.text}{waiting > 0 && !online && ` (${waiting})`}</p>}
      <div className="relative">
        <BusMap className={cn("min-h-[240px] rounded-none border-x-0", !preview && "h-[38dvh]")} school={place} fit={`${trip.id}-${all}`} follow={follow ? "me" : null}
          buses={pos ? [{ id: "me", lat: pos.lat, lng: pos.lng, heading: pos.heading, color, active: true }] : []} lines={trip.line ? [{ id: "l", coords: trip.line, color }] : []}
          stops={groups.map((g) => ({ id: String(g.pos), lat: g.lat, lng: g.lng, text: g.open ? String(g.pos) : "✓", color: g.open ? color : "#6b7280", done: !g.open, big: g.pos === cur?.pos }))} onStop={(id) => setChosen(Number(id))} />
        <Button size="sm" variant="secondary" className="absolute end-2 top-2 h-10 gap-1.5 shadow" aria-pressed={follow} onClick={() => { if (follow) setAll(all + 1); setFollow(!follow); }}>{follow ? <MapIcon className="h-4 w-4" /> : <LocateFixed className="h-4 w-4" />}{follow ? L("Tout voir", "عرض الكل", "See all") : L("Me suivre", "تتبعي", "Follow me")}</Button>
      </div>

      <div className="mx-auto w-full max-w-xl flex-1 space-y-3 p-3 pb-10">
        {target && (
          <section className="rounded-2xl border-2 bg-card p-4" style={{ borderColor: color }}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{cur ? L(`Arrêt ${cur.pos} sur ${groups.length}`, `المحطة ${cur.pos} من ${groups.length}`, `Stop ${cur.pos} of ${groups.length}`) : L("Dernière étape", "المرحلة الأخيرة", "Last step")}</p>
                <h2 className="mt-0.5 text-xl font-bold leading-snug">{cur ? cur.stops.map((s) => s.name).join(", ") : L("Arrivée à l'école", "الوصول إلى المدرسة", "Arrive at school")}</h2>
                {cur && cur.stops[0].address && <p className="mt-0.5 flex items-start gap-1 text-sm text-muted-foreground"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />{cur.stops[0].address}</p>}
              </div>
              <div className="shrink-0 text-end"><p className="text-2xl font-bold tabular-nums">{hm(eta)}</p>{away !== null && <p className="text-sm tabular-nums text-muted-foreground">{away < 1000 ? `${Math.round(away / 10) * 10} m` : `${km(away)} km`}</p>}</div>
            </div>
            {cur?.stops.filter((s) => s.note).map((s) => <p key={s.student_id} className="mt-2 rounded-md bg-amber-50 px-2.5 py-1.5 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{s.note}</p>)}
            {!escort && !here && <><div className="mt-3 flex gap-2">
              <Button asChild variant="outline" className="h-11 flex-1 gap-1.5"><a href={navLink(target)} target="_blank" rel="noreferrer"><Navigation className="h-4 w-4" />Google Maps</a></Button>
              <Button asChild variant="outline" className="h-11 flex-1"><a href={wazeLink(target)} target="_blank" rel="noreferrer">Waze</a></Button>
            </div>
            {!device && <p className="mt-1.5 text-xs text-muted-foreground">{L("Le suivi se met en pause tant qu'une autre application est à l'écran. Le tracé ci-dessus suffit pour vous guider.", "يتوقف التتبع مؤقتا ما دام تطبيق آخر على الشاشة. المسار أعلاه يكفي لإرشادك.", "Tracking pauses while another app is on screen. The route above is enough to guide you.")}</p>}</>}
            {cur ? (
              <div className="mt-4 space-y-3">
                {cur.stops.map((s) => (
                  <div key={s.student_id} className={cn(cur.stops.length > 1 && "rounded-xl border p-3")}>
                    <div className="mb-2 flex items-center justify-between gap-2">{cur.stops.length > 1 ? <span className="font-semibold">{s.name}</span> : <span className="text-sm text-muted-foreground">{s.class}</span>}
                      {s.parent_phone && <a href={`tel:${s.parent_phone}`} className="flex h-10 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-primary"><Phone className="h-4 w-4" />{L("Appeler le parent", "الاتصال بولي الأمر", "Call the parent")}</a>}</div>
                    {s.status === open && <Waiting s={s} to={to} now={now} waitMin={waitMin} school={school.name} onUndo={() => set([s], "undo")} />}
                    {s.status === open ? (
                      <div className={cn("grid gap-2", s.late_at ? to ? "grid-cols-[2fr_1fr]" : "" : "grid-cols-2")}>
                        <Button className={cn("h-16 gap-2 bg-emerald-600 text-lg text-white hover:bg-emerald-700", to && !s.late_at && "col-span-2")} onClick={() => set([s], to ? "boarded" : "dropped")}><Check className="h-6 w-6" />{to ? L("Monté", "صعد", "Boarded") : L("Déposé", "نزل", "Dropped off")}</Button>
                        {to && !s.late_at && <Button variant="outline" className="h-14 gap-1.5 border-amber-400 text-base" onClick={() => set([s], "late")}><Clock className="h-5 w-5 text-amber-600" />{L("En retard", "متأخر", "Late")}</Button>}
                        {to && <Button variant="outline" className={cn("gap-1.5 text-base", s.late_at ? "h-16" : "h-14")} onClick={() => set([s], "absent")}><UserX className="h-5 w-5" />{L("Absent", "غائب", "Absent")}</Button>}
                        {!to && !s.late_at && <Button variant="outline" className="h-16 whitespace-normal leading-tight" disabled={busy} onClick={() => { set([s], "late"); void report("other", L(`Personne pour accueillir ${s.name}`, `لا أحد لاستقبال ${s.name}`, `Nobody to receive ${s.name}`)); }}>{L("Personne à l'arrivée", "لا أحد في الاستقبال", "Nobody there")}</Button>}
                      </div>) : <Done s={s} to={to} onUndo={() => set([s], "undo")} />}
                  </div>))}
                {cur.stops.filter((s) => s.status === open).length > 1 && <Button className="h-14 w-full gap-2 text-base" onClick={() => set(cur.stops.filter((s) => s.status === open), to ? "boarded" : "dropped")}><Check className="h-5 w-5" />{to ? L("Tous montés", "صعد الجميع", "All boarded") : L("Tous déposés", "نزل الجميع", "All dropped off")}</Button>}
              </div>) : null}
          </section>)}
        {left === 0 && <Button className="h-16 w-full gap-2 text-lg" onClick={() => setEnd(true)}><Flag className="h-5 w-5" />{to ? L("Arrivé à l'école, terminer", "وصلت إلى المدرسة، إنهاء", "Arrived at school, finish") : L("Terminer le trajet", "إنهاء الرحلة", "Finish the trip")}</Button>}

        <section className="rounded-2xl border bg-card">
          <h3 className="border-b px-4 py-2.5 text-sm font-semibold">{L("Tous les arrêts", "كل المحطات", "All stops")} <span className="font-normal text-muted-foreground">({L(`${left} restants`, `${left} متبقية`, `${left} left`)})</span></h3>
          <ol className="divide-y">{groups.map((g) => (
            <li key={g.pos}><button type="button" onClick={() => { setChosen(g.pos); if (!preview) window.scrollTo({ top: 0, behavior: "smooth" }); }} className={cn("flex min-h-14 w-full items-center gap-3 px-4 py-2 text-start", cur?.pos === g.pos && "bg-accent")}>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: g.open ? color : "#6b7280" }}>{g.open ? g.pos : "✓"}</span>
              <span className={cn("min-w-0 flex-1 text-sm", !g.open && "text-muted-foreground")}>{g.stops.map((s) => s.name + (s.status === "absent" ? ` (${L("absent", "غائب", "absent")})` : "")).join(", ")}</span>
              <span className="text-sm tabular-nums text-muted-foreground">{hm(g.open ? g.stops[0].eta || g.stops[0].planned_at : to ? g.stops[0].boarded_at : g.stops[0].dropped_at)}</span></button></li>))}</ol>
        </section>
      </div>

      <Dialog open={incident} onOpenChange={setIncident}>
        <DialogContent dir={rtl ? "rtl" : "ltr"} className="sm:max-w-md">
          <DialogHeader><DialogTitle>{L("Prévenir la direction", "إشعار الإدارة", "Notify the school")}</DialogTitle><DialogDescription>{L("Votre position est jointe automatiquement.", "يرفق موقعك تلقائيا.", "Your position is attached automatically.")}</DialogDescription></DialogHeader>
          <Textarea dir="auto" rows={2} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder={L("Précision (facultatif)", "توضيح (اختياري)", "Details (optional)")} aria-label={L("Précision", "توضيح", "Details")} />
          <Button variant="destructive" className="h-16 gap-2 text-lg" disabled={busy} onClick={() => void report("sos")}><Siren className="h-6 w-6" />{L("Urgence", "حالة طارئة", "Emergency")}</Button>
          <div className="grid grid-cols-3 gap-2">{([["breakdown", L("Panne", "عطب", "Breakdown")], ["traffic", L("Bouchon", "ازدحام", "Traffic")], ["other", L("Autre", "آخر", "Other")]] as const).map(([k, l]) => <Button key={k} variant="outline" className="h-14 gap-1" disabled={busy || (k === "other" && !note.trim())} onClick={() => void report(k)}>{k === "breakdown" && <TriangleAlert className="h-4 w-4" />}{l}</Button>)}</div>
          {school.phone && <Button asChild variant="outline" className="h-12 gap-2"><a href={`tel:${school.phone}`}><Phone className="h-4 w-4" />{L("Appeler l'école", "الاتصال بالمدرسة", "Call the school")}</a></Button>}
        </DialogContent>
      </Dialog>
      <Dialog open={end} onOpenChange={(o) => !busy && setEnd(o)}>
        <DialogContent dir={rtl ? "rtl" : "ltr"} className="sm:max-w-md">
          <DialogHeader><DialogTitle>{L("Le véhicule est-il vide ?", "هل المركبة فارغة؟", "Is the vehicle empty?")}</DialogTitle><DialogDescription className="text-base">{L("Marchez jusqu'au fond et regardez chaque siège : aucun enfant ne doit rester à bord.", "امش إلى آخر المركبة وتفقد كل مقعد: يجب ألا يبقى أي طفل.", "Walk to the back and check every seat: no child must be left aboard.")}</DialogDescription></DialogHeader>
          <Button className="h-16 text-lg" disabled={busy} onClick={() => void finish()}>{L("J'ai vérifié, le véhicule est vide", "تحققت، المركبة فارغة", "I checked, the vehicle is empty")}</Button>
          <Button variant="outline" className="h-12" disabled={busy} onClick={() => setEnd(false)}>{L("Pas encore", "ليس بعد", "Not yet")}</Button>
        </DialogContent>
      </Dialog>
    </main>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Véhicule devant la maison : temps d'attente, et moyens de joindre le parent une fois le retard indiqué */
function Waiting({ s, to, now, waitMin, school, onUndo }: { s: TripStop; to: boolean; now: number; waitMin: number; school: string; onUndo: () => void }) {
  const { L } = useT();
  if (!s.arrived_at) return null;
  const secs = waited(s, now), over = secs >= waitMin * 60;
  if (!s.late_at) return secs > 20 ? <p className={cn("mb-2 flex items-center gap-1.5 text-sm font-medium", over ? "text-red-700 dark:text-red-400" : "text-muted-foreground")}><Clock className="h-4 w-4" />{L("Vous attendez depuis", "أنت تنتظر منذ", "You have been waiting for")} <b className="tabular-nums">{clock(secs)}</b></p> : null;
  const wa = whatsappLink(s.parent_phone, to ? L(`Bonjour, le transport de ${school} attend ${s.name} devant chez vous. Nous devons bientôt repartir.`, `السلام عليكم، مركبة ${school} تنتظر ${s.name} أمام منزلكم. سنضطر إلى المغادرة قريبا.`, `Hello, the ${school} transport is waiting for ${s.name} in front of your home. We must leave soon.`)
    : L(`Bonjour, ${s.name} est devant la maison et personne n'est là pour l'accueillir.`, `السلام عليكم، ${s.name} أمام المنزل ولا يوجد أحد لاستقباله.`, `Hello, ${s.name} is in front of the home and nobody is there to meet them.`));
  return (
    <div className={cn("mb-2 rounded-xl p-3", over ? "bg-red-50 text-red-950 dark:bg-red-950/50 dark:text-red-100" : "bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100")} role="status">
      <div className="flex items-center gap-3">
        <p className="flex-1 font-semibold">{to ? L("En retard", "متأخر", "Late") : L("Personne à l'arrivée", "لا أحد في الاستقبال", "Nobody there")}</p>
        <p className="text-2xl font-bold tabular-nums" aria-live="off">{clock(secs)}{to && <span className="text-sm font-medium opacity-70"> / {waitMin}:00</span>}</p>
      </div>
      <p className="mt-0.5 text-sm">{to && over ? L("Temps d'attente de l'école dépassé : notez « Absent » pour repartir, ou attendez encore.", "انتهت مدة الانتظار التي حددتها المدرسة: سجل «غائب» للمغادرة، أو انتظر أكثر.", "The school's waiting time is over: mark \"Absent\" to leave, or wait longer.")
        : s.notified ? L("Le parent reçoit une notification.", "يتوصل ولي الأمر بإشعار.", "The parent is being notified.") : L("Ce parent n'a pas activé les notifications : envoyez un message ou appelez.", "لم يفعّل ولي الأمر الإشعارات: أرسل رسالة أو اتصل.", "This parent has not turned on notifications: send a message or call.")}</p>
      <div className="mt-2 flex gap-2">
        {wa && <Button asChild variant="outline" className="h-11 flex-1 gap-1.5"><a href={wa} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4 text-emerald-600" />WhatsApp</a></Button>}
        <Button variant="ghost" className="h-11 gap-1.5" onClick={onUndo}><Undo2 className="h-4 w-4 rtl:-scale-x-100" />{L("Annuler", "إلغاء", "Cancel")}</Button>
      </div>
    </div>
  );
}

function Done({ s, to, onUndo }: { s: TripStop; to: boolean; onUndo: () => void }) {
  const { L } = useT();
  return (
    <div className="flex h-14 items-center justify-between rounded-lg bg-muted px-3 text-sm"><span className="font-medium">{s.status === "absent" ? L("Absent", "غائب", "Absent") : to ? L(`Monté à ${hm(s.boarded_at)}`, `صعد على ${hm(s.boarded_at)}`, `Boarded at ${hm(s.boarded_at)}`) : L(`Déposé à ${hm(s.dropped_at)}`, `نزل على ${hm(s.dropped_at)}`, `Dropped off at ${hm(s.dropped_at)}`)}{to && s.late_at && s.late_s !== null && <span className="text-amber-700 dark:text-amber-400"> · {L("retard", "تأخر", "late")} {clock(s.late_s)}</span>}</span>
      <Button variant="ghost" className="h-11 gap-1.5" onClick={onUndo}><Undo2 className="h-4 w-4 rtl:-scale-x-100" />{L("Corriger", "تصحيح", "Correct")}</Button></div>
  );
}
