import { useEffect, useRef, useState } from "react";
import { BellOff, BellRing, BusFront, CalendarX, Check, Clock, House, Loader2, MapPin, Megaphone, Phone, School, Share, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/views/admin/adminShared";
import { cn } from "@/lib/utils";
import { ago, dayMonth, hm, minutesTo, shortDirection } from "@/lib/transport/format";
import type { ChildTransport, Direction, LatLng } from "@/lib/transport/types";
import type { PushState } from "@/lib/transport/push";
import BusMap from "./BusMap";
import { LocationPicker } from "./LocationPicker";

export interface ChildActions { absent: (day: string, direction: Direction, on: boolean) => Promise<string | null>; locate: (p: LatLng) => Promise<string | null> }

export interface ChildPush { state: PushState; enable: () => Promise<string | null>; disable: () => Promise<void> }

const STALE_MS = 120000;
/** Il est temps de sortir : l'enfant attend peu et le véhicule aussi */
const OUT_MIN = 3;

let audio: AudioContext | null = null;
function chime() {
  if (!audio) return;
  void audio.resume();
  [660, 880, 1100].forEach((f, i) => {
    const o = audio!.createOscillator(), g = audio!.createGain(), t = audio!.currentTime + i * 0.22;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g).connect(audio!.destination);
    o.start(t);
    o.stop(t + 0.55);
  });
}

type Phase = "none" | "absent" | "coming" | "near" | "out" | "here" | "late" | "aboard" | "school" | "home" | "nearHome";

/** Où en est l'enfant, en une seule information */
export function phaseOf(d: ChildTransport, now: number): { phase: Phase; minutes: number | null } {
  const t = d.trip;
  if (!t) return { phase: "none", minutes: null };
  const eta = t.eta;
  const minutes = eta ? minutesTo(eta, now) : null;
  const to = t.direction === "to";
  if (t.child === "absent") return { phase: "absent", minutes: null };
  if (t.child === "dropped") return { phase: to ? "school" : "home", minutes: null };
  if (t.status === "done") return { phase: "none", minutes: null };
  const close = minutes !== null && t.bus ? minutes : null;
  if (to && t.child === "boarded") return { phase: "aboard", minutes };
  if (t.late_at) return { phase: "late", minutes: null };
  if (t.arrived_at) return { phase: "here", minutes: 0 };
  if (close !== null && close <= OUT_MIN && !(t.stops_before && t.stops_before > 1)) return { phase: to ? "out" : "nearHome", minutes };
  if (close !== null && close <= d.near_min) return { phase: to ? "near" : "nearHome", minutes };
  return { phase: "coming", minutes };
}

/** Suivi du transport d'un enfant, vu par le parent (lien personnel) ou par l'élève */
export function ChildTracker({ data: d, now, actions, push, preview }: { data: ChildTransport; now: number; actions?: ChildActions; push?: ChildPush; preview?: boolean }) {
  const { L, lang } = useT();
  const [alerts, setAlerts] = useState(!!audio);
  const [homeOpen, setHomeOpen] = useState(false);
  const [spot, setSpot] = useState<LatLng | null>(null);
  const [busy, setBusy] = useState("");
  const [all, setAll] = useState(true);
  const t = d.trip;
  const first = d.child.split(" ")[0];
  const { phase, minutes } = phaseOf(d, now);
  const to = t?.direction === "to";
  const stale = !!t?.bus && now - new Date(t.bus.at).getTime() > STALE_MS;
  const school = d.school.lat !== null && d.school.lng !== null ? { lat: d.school.lat, lng: d.school.lng } : null;
  const running = t?.status === "running" && phase !== "none";

  const say: Record<Phase, string> = {
    none: "", absent: L(`Absence de ${first} notée pour ce trajet`, `تم تسجيل ${first} غائبا عن هذه الرحلة`, `${first} is marked absent for this trip`),
    coming: to ? L("Le transport est en route", "المركبة في الطريق", "The transport is on its way") : L(`${first} est sur le chemin du retour`, `${first} في طريق العودة`, `${first} is on the way home`),
    near: L("Préparez-vous, il arrive bientôt", "استعدوا، المركبة تقترب", "Get ready, it is arriving soon"), out: L("Sortez maintenant", "اخرجوا الآن", "Go out now"),
    nearHome: L(`${first} arrive bientôt à la maison`, `${first} سيصل قريبا إلى المنزل`, `${first} will be home soon`),
    here: to ? L("Le transport est devant chez vous", "المركبة أمام منزلكم", "The transport is in front of your home") : L(`${first} est devant la maison`, `وصل ${first} أمام المنزل`, `${first} is in front of the home`),
    late: to ? L("Le chauffeur vous attend !", "السائق ينتظركم!", "The driver is waiting for you!") : L(`Venez accueillir ${first} !`, `تعالوا لاستقبال ${first}!`, `Come and meet ${first}!`),
    aboard: L(`${first} est à bord, en route vers l'école`, `${first} على متن المركبة في الطريق إلى المدرسة`, `${first} is aboard, on the way to school`),
    school: L(`${first} est à l'école`, `${first} في المدرسة`, `${first} has arrived at school`), home: L(`${first} est de retour à la maison`, `عودة ${first} إلى المنزل`, `${first} was dropped off`),
  };

  // Alerte à chaque étape nouvelle, jamais à l'ouverture de la page
  const last = useRef<string | null>(null);
  useEffect(() => {
    const key = `${t?.id}-${phase}`;
    const old = last.current;
    last.current = key;
    if (preview || old === null || old === key || !["near", "out", "here", "late", "nearHome", "aboard", "school", "home"].includes(phase)) return;
    toast(say[phase], { duration: 10000 });
    if (!alerts) return;
    chime();
    navigator.vibrate?.([250, 120, 250]);
    try { if (document.hidden && push?.state !== "on" && "Notification" in window && Notification.permission === "granted") new Notification(say[phase], { body: d.school.name, tag: "transport" }); } catch { /* non pris en charge sur ce téléphone */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, t?.id]);
  const enable = async () => {
    try { audio = audio || new AudioContext(); chime(); } catch { /* pas de son */ }
    setAlerts(true);
    if (!push || (push.state !== "off" && push.state !== "denied")) return;
    setBusy("push");
    const e = await push.enable();
    setBusy("");
    if (e) toast.error(L("Les notifications n'ont pas pu être activées. Réessayez dans un instant.", "تعذر تفعيل الإشعارات. أعيدوا المحاولة بعد قليل.", "Notifications could not be turned on. Try again in a moment."));
  };

  const upcoming = d.runs.filter((r) => !r.done && !(running && r.day === d.day && r.direction === t!.direction) && (r.day > d.day || r.at > hm(now) || !t));
  const off = (day: string, dir: Direction) => d.absent.some((a) => a.day === day && a.direction === dir);
  const dayName = (day: string) => (day === d.day ? L("Aujourd'hui", "اليوم", "Today") : L("Demain", "غدا", "Tomorrow"));
  const next = upcoming.find((r) => !off(r.day, r.direction));
  const toggle = async (day: string, dir: Direction) => {
    const on = !off(day, dir);
    setBusy(day + dir);
    const e = await actions!.absent(day, dir, on);
    setBusy("");
    if (e) toast.error(e); else toast.success(on ? L("L'école et le chauffeur sont prévenus", "تم إشعار المدرسة والسائق", "The school and driver are notified") : L("Absence annulée", "تم إلغاء الغياب", "Absence cancelled"));
  };
  const tone = phase === "late" ? "bg-red-600 text-white" : phase === "out" || phase === "here" ? "bg-emerald-600 text-white" : phase === "near" || phase === "nearHome" ? "bg-amber-400 text-black" : phase === "school" || phase === "home" ? "bg-emerald-50 text-emerald-950 dark:bg-emerald-950/50 dark:text-emerald-50" : "bg-card";

  return (
    <div className="space-y-4">
      <section className={cn("rounded-2xl border p-5 transition-colors", tone)} aria-live="polite">
        {running && phase !== "absent" ? <>
          {phase === "here" || phase === "late" ? <><p className="text-3xl font-bold leading-tight">{say[phase]}</p>{phase === "late" && <p className="mt-1 text-lg">{to ? L("Il devra bientôt repartir pour les autres élèves.", "سيضطر إلى المغادرة قريبا من أجل باقي التلاميذ.", "They must leave soon for the other students.") : L("Le véhicule est devant la maison.", "المركبة أمام المنزل.", "The vehicle is in front of the home.")}</p>}</> : minutes !== null ? (
            <div className="flex items-end justify-between gap-3">
              <div><p className="text-sm font-medium opacity-80">{say[phase]}</p>
                <p className="mt-1 flex items-baseline gap-2"><span className="text-6xl font-bold leading-none tabular-nums tracking-tight">{minutes < 1 ? "<1" : minutes}</span><span className="text-2xl font-semibold">{L("min", "دقيقة", "min")}</span></p></div>
              <div className="text-end text-sm"><p className="opacity-80">{phase === "aboard" ? L("à l'école vers", "في المدرسة حوالي", "at school around") : L("chez vous vers", "عندكم حوالي", "at your home around")}</p><p className="text-2xl font-bold tabular-nums">{hm(t!.eta)}</p></div>
            </div>) : <><p className="text-sm font-medium opacity-80">{say[phase]}</p>{phase !== "aboard" && <p className="mt-1 text-3xl font-bold tabular-nums">{L("Prévu vers", "متوقعة حوالي", "Expected around")} {hm(t!.stop_planned)}</p>}</>}
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {t!.stops_before !== null && t!.stops_before > 0 && <span className="font-medium">{t!.stops_before === 1 ? L("1 arrêt avant vous", "محطة واحدة قبلكم", "1 stop before you") : L(`${t!.stops_before} arrêts avant vous`, `${t!.stops_before} محطات قبلكم`, `${t!.stops_before} stops before you`)}</span>}
            {t!.stops_before === 0 && phase !== "here" && phase !== "late" && <span className="font-medium">{L("Vous êtes le prochain arrêt", "أنتم المحطة القادمة", "You are the next stop")}</span>}
            {t!.boarded_at && to && <span>{L("Monté à", "صعد على", "Boarded at")} <b className="tabular-nums">{hm(t!.boarded_at)}</b></span>}
          </p>
          {t!.issue && <p className="mt-3 flex items-start gap-2 rounded-lg bg-black/10 px-3 py-2 text-sm font-medium dark:bg-white/10"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />{t!.issue === "breakdown" ? L("Le chauffeur a signalé une panne. L'école est prévenue.", "أبلغ السائق عن عطب. المدرسة على علم.", "The driver reported a breakdown. The school knows.") : L("Le chauffeur signale un embouteillage : l'heure peut encore bouger.", "أبلغ السائق عن ازدحام: قد يتغير الوقت.", "The driver reports a traffic jam: the time may still change.")}</p>}
          {(stale || !t!.bus) && <p className="mt-3 text-sm opacity-80">{t!.bus ? L(`Zone sans réseau : dernière position ${ago(t!.bus.at, now, L)}.`, `منطقة بدون شبكة: آخر موقع ${ago(t!.bus.at, now, L)}.`, `No network there: last position ${ago(t!.bus.at, now, L)}.`) : L("En attente de la première position du véhicule.", "في انتظار أول موقع للمركبة.", "Waiting for the vehicle's first position.")}</p>}
        </> : phase === "school" || phase === "home" || phase === "absent" ? (
          <div className="flex items-center gap-3"><span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full", phase === "absent" ? "bg-muted" : "bg-emerald-600 text-white")}>{phase === "absent" ? <CalendarX className="h-6 w-6" /> : phase === "school" ? <School className="h-6 w-6" /> : <House className="h-6 w-6" />}</span><div><p className="text-xl font-bold leading-tight">{say[phase]}</p>{t!.dropped_at && <p className="text-sm tabular-nums opacity-80">{hm(t!.dropped_at)}</p>}</div></div>
        ) : !d.circuit ? <p className="text-sm text-muted-foreground">{L("L'école prépare le circuit. Les horaires s'afficheront ici.", "المدرسة تحضر المسار. ستظهر الأوقات هنا.", "The school is preparing the route. Times will appear here.")}</p>
          : next ? <><p className="text-sm text-muted-foreground">{L("Prochain passage", "الرحلة القادمة", "Next trip")} · {dayName(next.day)}</p><p className="mt-1 text-4xl font-bold tabular-nums">{next.stop_at || next.at}</p><p className="mt-1 text-sm text-muted-foreground">{next.direction === "to" ? L("devant chez vous, vers l'école", "أمام منزلكم، نحو المدرسة", "at your home, to school") : L("retour à la maison", "العودة إلى المنزل", "back home")}</p></>
            : <p className="text-sm text-muted-foreground">{L("Aucun passage prévu aujourd'hui ni demain.", "لا رحلات مبرمجة اليوم ولا غدا.", "No trip planned today or tomorrow.")}</p>}
      </section>

      {!preview && (push ? <PushCard push={push} near={d.near_min} busy={busy === "push"} onEnable={() => void enable()} />
        : running && !alerts && phase !== "absent" && <Button className="h-12 w-full gap-2" onClick={() => void enable()}><BellRing className="h-5 w-5" />{L(`Me prévenir ${d.near_min} min avant`, `أخبرني قبل ${d.near_min} دقائق`, `Alert me ${d.near_min} min before`)}</Button>)}
      {running && alerts && push?.state !== "on" && <p className="flex items-center justify-center gap-1.5 text-sm text-muted-foreground"><Check className="h-4 w-4 text-emerald-600" />{L("Sonnerie activée. Gardez cette page ouverte.", "تم تفعيل الرنين. أبقوا هذه الصفحة مفتوحة.", "Sound on. Keep this page open.")}</p>}

      {d.notices?.map((n) => <section key={n.id} className="flex items-start gap-3 rounded-2xl border bg-card p-4 text-sm"><Megaphone className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><div dir="auto" className="min-w-0"><p className="font-semibold">{n.title}</p>{n.body && <p className="whitespace-pre-line">{n.body}</p>}<p className="mt-1 text-xs text-muted-foreground">{dayMonth(n.at)} {hm(n.at)}</p></div></section>)}

      {d.late?.count > 0 && <section className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100"><Clock className="mt-0.5 h-5 w-5 shrink-0" />
        <div><p className="font-semibold">{L(`${d.late.count} ${d.late.count > 1 ? "retards" : "retard"} en 30 jours`, `عدد مرات التأخر خلال 30 يوما: ${d.late.count}`, `Late ${d.late.count} ${d.late.count > 1 ? "times" : "time"} in 30 days`)}</p>
          <p>{L("Chaque minute d'attente retarde les autres élèves. Soyez prêts dès que la page affiche « Sortez maintenant ».", "كل دقيقة انتظار تؤخر باقي التلاميذ. كونوا جاهزين فور ظهور «اخرجوا الآن».", "Each minute of waiting delays the other students. Be ready as soon as the page shows \"Go out now\".")}</p></div></section>}

      {running && t!.bus && <>
        <div className="relative"><BusMap className={cn("min-h-[280px] rounded-2xl", !preview && "h-[46dvh]")} school={school} home={d.home} fit={`${t!.id}-${phase === "aboard"}-${all}`} follow={all ? null : "bus"} buses={[{ id: "bus", lat: t!.bus.lat, lng: t!.bus.lng, heading: t!.bus.heading, color: t!.color, label: t!.vehicle, stale }]} />
          <Button size="sm" variant="secondary" className="absolute end-2 top-2 shadow" onClick={() => setAll(!all)}>{all ? L("Suivre le véhicule", "تتبع المركبة", "Follow the vehicle") : L("Tout voir", "عرض الكل", "See all")}</Button></div>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground"><span className="flex items-center gap-1.5"><BusFront className="h-4 w-4" style={{ color: t!.color }} /><b className="text-foreground">{t!.vehicle}</b>{t!.plate && <span dir="ltr">{t!.plate}</span>}</span><span>{L("Chauffeur :", "السائق:", "Driver:")} {t!.driver}</span>{t!.escort && <span>{L("Accompagnement :", "المرافقة:", "Escort:")} {t!.escort}</span>}</p>
      </>}

      {upcoming.length > 0 && (
        <section className="rounded-2xl border bg-card">
          <h2 className="border-b px-4 py-3 text-sm font-semibold">{L("Passages à venir", "الرحلات القادمة", "Upcoming trips")}</h2>
          <ul className="divide-y">{upcoming.map((r) => { const gone = off(r.day, r.direction); return (
            <li key={r.day + r.run_id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1"><p className={cn("font-medium", gone && "text-muted-foreground line-through")}>{dayName(r.day)} · {shortDirection(r.direction, L)} <span className="tabular-nums">{r.stop_at || r.at}</span></p><p className="text-xs text-muted-foreground">{gone ? L("Absence déclarée", "تم التصريح بالغياب", "Absence declared") : `${r.direction === "to" ? L("entrée à", "الدخول على", "school starts at") : L("sortie à", "الخروج على", "school ends at")} ${r.at}`}</p></div>
              {actions && <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void toggle(r.day, r.direction)}>{busy === r.day + r.direction ? <Loader2 className="h-4 w-4 animate-spin" /> : gone ? L("Il viendra", "سيأتي", "Will come") : L("Ne vient pas", "لن يأتي", "Not coming")}</Button>}
            </li>); })}</ul>
        </section>)}

      {actions && (d.can_locate || d.pending) && (
        <section className="flex items-center gap-3 rounded-2xl border bg-card p-4 text-sm"><MapPin className="h-5 w-5 shrink-0 text-violet-600" />
          <p className="flex-1">{d.pending ? L("Position envoyée : l'école doit la valider.", "تم إرسال الموقع: في انتظار مصادقة المدرسة.", "Location sent: the school must approve it.") : d.home ? L("Votre maison est placée sur la carte.", "تم تحديد منزلكم على الخريطة.", "Your home is on the map.") : L("Indiquez où se trouve votre maison.", "حددوا مكان منزلكم.", "Show where your home is.")}</p>
          {d.can_locate && <Button size="sm" variant={d.home || d.pending ? "outline" : "default"} onClick={() => { setSpot(d.pending || d.home); setHomeOpen(true); }}>{d.home || d.pending ? L("Corriger", "تصحيح", "Correct") : L("Placer", "تحديد", "Place")}</Button>}</section>)}
      {d.school.phone && <a href={`tel:${d.school.phone}`} className="flex h-12 items-center justify-center gap-2 rounded-2xl border bg-card text-sm font-medium"><Phone className="h-4 w-4" />{L("Appeler l'école", "الاتصال بالمدرسة", "Call the school")}</a>}

      <Dialog open={homeOpen} onOpenChange={setHomeOpen}>
        <DialogContent dir={lang === "ar" ? "rtl" : "ltr"} className="max-h-[94dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>{L("Position de la maison", "موقع المنزل", "Home location")}</DialogTitle><DialogDescription>{L("Le chauffeur s'arrêtera ici. L'école vérifie avant de changer le circuit.", "سيتوقف السائق هنا. تتحقق المدرسة قبل تغيير المسار.", "The driver will stop here. The school checks before changing the route.")}</DialogDescription></DialogHeader>
          <LocationPicker value={spot} onChange={setSpot} school={school} search={false} height="h-[45dvh]" />
          <Button className="h-12" disabled={!spot || busy === "home"} onClick={() => { void (async () => { setBusy("home"); const e = await actions!.locate(spot!); setBusy(""); if (e) toast.error(e); else { setHomeOpen(false); toast.success(L("Position envoyée à l'école", "تم إرسال الموقع إلى المدرسة", "Location sent to the school")); } })(); }}>{L("Envoyer à l'école", "إرسال إلى المدرسة", "Send to the school")}</Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Notifications du téléphone : proposées à tout moment, pas seulement pendant un trajet */
function PushCard({ push, near, busy, onEnable }: { push: ChildPush; near: number; busy: boolean; onEnable: () => void }) {
  const { L } = useT();
  if (push.state === "loading") return null;
  if (push.state === "on") return (
    <p className="flex items-center gap-2 rounded-2xl border bg-card px-4 py-2 text-sm"><Check className="h-4 w-4 shrink-0 text-emerald-600" /><span className="flex-1">{L("Notifications activées, même page fermée.", "الإشعارات مفعلة، حتى عند إغلاق الصفحة.", "Notifications on, even when this page is closed.")}</span>
      <Button size="sm" variant="ghost" className="gap-1.5 text-muted-foreground" onClick={() => void push.disable()}><BellOff className="h-4 w-4" />{L("Arrêter", "إيقاف", "Turn off")}</Button></p>);
  if (push.state === "install") return (
    <section className="rounded-2xl border border-primary/40 bg-card p-4 text-sm"><p className="flex items-center gap-2 font-semibold"><BellRing className="h-5 w-5 text-primary" />{L("Recevoir les notifications sur iPhone", "تلقي الإشعارات على iPhone", "Get notifications on iPhone")}</p>
      <ol className="mt-2 list-decimal space-y-1 ps-5"><li>{L("Dans Safari, touchez Partager", "في Safari، المس مشاركة", "In Safari, tap Share")} <Share className="inline h-4 w-4" /></li><li>{L("Choisissez « Sur l'écran d'accueil »", "اختر «إضافة إلى الشاشة الرئيسية»", "Choose \"Add to Home Screen\"")}</li><li>{L("Ouvrez la nouvelle icône et touchez « Activer les notifications »", "افتح الأيقونة الجديدة والمس «تفعيل الإشعارات»", "Open the new icon and tap \"Turn on notifications\"")}</li></ol></section>);
  if (push.state === "denied") return <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">{L("Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur, puis rouvrez la page.", "الإشعارات محظورة لهذا الموقع. اسمحوا بها في إعدادات المتصفح ثم أعيدوا فتح الصفحة.", "Notifications are blocked for this site. Allow them in the browser settings, then reopen the page.")}</p>;
  if (push.state === "none") return <Button className="h-12 w-full gap-2" onClick={onEnable}><BellRing className="h-5 w-5" />{L("Activer la sonnerie (page ouverte)", "تفعيل الرنين (الصفحة مفتوحة)", "Turn on the sound (page open)")}</Button>;
  return (
    <section className="rounded-2xl border border-primary/40 bg-card p-4">
      <Button className="h-12 w-full gap-2 text-base" disabled={busy} onClick={onEnable}>{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <BellRing className="h-5 w-5" />}{L("Activer les notifications", "تفعيل الإشعارات", "Turn on notifications")}</Button>
      <p className="mt-2 text-center text-sm text-muted-foreground">{L(`Départ, arrivée ${near} min avant et retard, même quand cette page est fermée.`, `الانطلاق، والوصول قبل ${near} د، والتأخر، حتى عند إغلاق هذه الصفحة.`, `Departure, arrival ${near} min before and lateness, even when this page is closed.`)}</p>
    </section>);
}
