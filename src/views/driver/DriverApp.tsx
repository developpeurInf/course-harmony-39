import { useCallback, useEffect, useState } from "react";
import { BusFront, CalendarCheck2, CircleCheck, Loader2, LogOut, Phone, Play, RefreshCw, TriangleAlert, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LanguageSelector } from "@/components/LanguageSelector";
import { ThemeToggle } from "@/components/ThemeToggle";
import { isTransportStaff, useAuth } from "@/contexts/AuthContext";
import { db, fmtDate, useT } from "@/views/admin/adminShared";
import { cn } from "@/lib/utils";
import { useNavigate } from "@/lib/router";
import { directionLabel, hm, mins } from "@/lib/transport/format";
import type { DriverDay, DriverRun, Trip } from "@/lib/transport/types";
import { usePoll } from "@/lib/transport/usePoll";
import DriverTrip from "./DriverTrip";
import { StaffMessages, StaffWeek } from "./StaffHome";

/** Connexion du chauffeur : identifiant court donné par la direction, sans adresse e-mail */
function DriverLogin() {
  const { L } = useT();
  const { login } = useAuth();
  const [name, setName] = useState("");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const id = name.trim().toLowerCase();
    await login(id.includes("@") ? id : `${id}@driver.internal`, pass);
    setBusy(false);
  };
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 pb-16">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground"><BusFront className="h-8 w-8" /></span>
      <h1 className="text-2xl font-bold">{L("Espace transport", "فضاء النقل", "Transport space")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{L("Chauffeurs, accompagnateurs et accompagnatrices : utilisez l'identifiant donné par la direction de l'école.", "السائقون والمرافقون: استعمل المعرف الذي منحتك إياه إدارة المدرسة.", "Drivers and escorts: use the username given by the school.")}</p>
      <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="space-y-1.5"><Label htmlFor="d-u">{L("Identifiant", "المعرف", "Username")}</Label><Input id="d-u" dir="ltr" className="h-12 text-base" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="d-p">{L("Mot de passe", "كلمة المرور", "Password")}</Label><Input id="d-p" dir="ltr" type="password" className="h-12 text-base" autoComplete="current-password" required value={pass} onChange={(e) => setPass(e.target.value)} /></div>
        <Button type="submit" className="h-12 w-full text-base" disabled={busy}>{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : L("Se connecter", "تسجيل الدخول", "Sign in")}</Button>
      </form>
    </main>
  );
}

/** Départ bien avant l'heure prévue */
const EARLY_MIN = 75;
const minutesOf = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const cacheKey = (uid: string) => `transport-day-${uid}`;

/** Départ : véhicule rappelé, élèves absents cochés (au retour, seuls les présents montent à l'école) */
function StartDialog({ run, onClose, onStart, busy }: { run: DriverRun; onClose: () => void; onStart: (absent: string[]) => void; busy: boolean }) {
  const { L, rtl } = useT();
  const [absent, setAbsent] = useState(run.students.filter((s) => s.absent).map((s) => s.id));
  const from = run.direction === "from";
  const list = run.students.filter((s) => s.located);
  // sortie avancée ou mauvais trajet touché : le chauffeur vérifie avant de partir
  const early = minutesOf(run.at) - (from ? 0 : (run.duration || 0) / 60) - minutesOf(hm(Date.now())) > EARLY_MIN;
  const n = list.filter((s) => !absent.includes(s.id)).length;
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent dir={rtl ? "rtl" : "ltr"} className="flex max-h-[92dvh] flex-col gap-3 sm:max-w-md">
        <DialogHeader><DialogTitle>{directionLabel(run.direction, L)}</DialogTitle><DialogDescription>{run.circuit} · {run.vehicle?.name}{run.vehicle?.plate ? ` · ${run.vehicle.plate}` : ""}</DialogDescription></DialogHeader>
        {early && <p className="flex items-start gap-2 rounded-lg bg-amber-100 px-3 py-2 text-sm font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />{from ? L(`Ce retour est prévu à ${run.at}. Vérifiez avant de partir.`, `هذه العودة مبرمجة على ${run.at}. تحقق قبل الانطلاق.`, `This return is planned at ${run.at}. Check before leaving.`) : L(`L'entrée est prévue à ${run.at}. Vérifiez avant de partir.`, `الدخول مبرمج على ${run.at}. تحقق قبل الانطلاق.`, `School starts at ${run.at}. Check before leaving.`)}</p>}
        <p className="text-sm font-medium">{from ? L("Qui est monté dans le véhicule ? Touchez les absents.", "من صعد إلى المركبة؟ المس أسماء الغائبين.", "Who got in the vehicle? Tap those absent.") : L("Élèves à prendre. Touchez ceux qui ne viennent pas.", "التلاميذ المنتظرون. المس من لن يأتي.", "Students to pick up. Tap those not coming.")}</p>
        <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
          {list.map((s) => { const off = absent.includes(s.id); return (
            <li key={s.id}><button type="button" aria-pressed={!off} onClick={() => setAbsent(off ? absent.filter((x) => x !== s.id) : [...absent, s.id])} className={cn("flex min-h-12 w-full items-center justify-between gap-3 rounded-lg border px-3 text-start", off ? "bg-muted text-muted-foreground" : "border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/30")}><span className={cn("font-medium", off && "line-through")}>{s.name}</span><span className="text-xs">{off ? L("Absent", "غائب", "Absent") : from ? L("À bord", "على متن المركبة", "Aboard") : L("À prendre", "للنقل", "To pick up")}</span></button></li>); })}
        </ul>
        <Button className="h-14 w-full gap-2 text-lg" disabled={busy || !n} onClick={() => onStart(absent)}>{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Play className="h-5 w-5" />}{L(`Démarrer avec ${n} élèves`, `الانطلاق مع ${n} تلميذ`, `Start with ${n} students`)}</Button>
        <p className="text-center text-xs text-muted-foreground">{L("Votre position est partagée avec l'école et les parents uniquement pendant le trajet.", "يشارك موقعك مع المدرسة والآباء خلال الرحلة فقط.", "Your position is shared with the school and parents only during the trip.")}</p>
      </DialogContent>
    </Dialog>
  );
}

function DriverHome({ uid, escort }: { uid: string; escort: boolean }) {
  const { L, lang } = useT();
  const [cached] = useState<DriverDay | null>(() => { try { return JSON.parse(localStorage.getItem(cacheKey(uid)) || "null"); } catch { return null; } });
  const [active, setActive] = useState<Trip | null>(cached?.active || null);
  const [start, setStart] = useState<DriverRun | null>(null);
  const [busy, setBusy] = useState(false);
  const q = usePoll<DriverDay>(useCallback(async () => db.rpc("driver_today"), []), escort ? 15000 : 60000, !active);
  useEffect(() => {
    if (!q.data) return;
    setActive(q.data.active);
    try { localStorage.setItem(cacheKey(uid), JSON.stringify(q.data)); } catch { /* stockage indisponible */ }
  }, [q.data, uid]);
  const day = q.data || cached;
  const reload = q.reload;

  const begin = async (absent: string[]) => {
    if (!start || !day) return;
    setBusy(true);
    const { data, error } = await db.rpc("driver_start", { p_run: start.run_id, p_absent: absent });
    setBusy(false);
    if (error) { toast.error(error.message); void q.reload(); return; }
    try { localStorage.setItem(cacheKey(uid), JSON.stringify({ ...day, active: data })); } catch { /* stockage indisponible */ }
    setStart(null);
    setActive(data);
  };
  const finished = useCallback(() => {
    try { localStorage.removeItem(cacheKey(uid)); } catch { /* stockage indisponible */ }
    setActive(null);
    void reload();
  }, [uid, reload]);
  if (active && day) return <DriverTrip key={active.id} escort={escort} initial={active} school={day.school} waitMin={day.wait_min || 3} device={!!day.runs.find((r) => r.run_id === active.run_id)?.vehicle?.device} color={day.runs.find((r) => r.run_id === active.run_id)?.color || "#2563eb"} onFinished={finished} />;
  if (!day) return <main className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted-foreground">{q.error ? <div><p>{q.error}</p><Button className="mt-3 gap-2" variant="outline" onClick={() => void q.reload()}><RefreshCw className="h-4 w-4" />{L("Réessayer", "إعادة المحاولة", "Try again")}</Button></div> : <Loader2 className="h-6 w-6 animate-spin" />}</main>;

  const next = day.runs.find((r) => !r.trip);
  return (
    <main className="mx-auto w-full max-w-lg flex-1 space-y-4 p-4 pb-10">
      <div><h1 className="text-xl font-bold">{L("Mes trajets du jour", "رحلاتي اليوم", "My trips today")}</h1><p className="text-sm text-muted-foreground">{fmtDate(day.day, lang)} · {day.school.name}</p></div>
      <StaffMessages uid={uid} />
      {day.runs.length === 0 && <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground"><CalendarCheck2 className="mx-auto mb-2 h-9 w-9 opacity-50" />{L("Aucun trajet prévu aujourd'hui.", "لا رحلات مبرمجة اليوم.", "No trip planned today.")}</div>}
      {day.runs.map((r) => {
        const count = r.students.filter((s) => s.located && !s.absent).length;
        const problem = !r.vehicle ? L("Aucun véhicule : prévenez la direction.", "لا توجد مركبة: أخبر الإدارة.", "No vehicle: tell the school.") : !r.ready ? L("Itinéraire en attente : prévenez la direction.", "خط السير غير جاهز: أخبر الإدارة.", "Itinerary pending: tell the school.") : !count ? L("Aucun élève à transporter.", "لا يوجد تلاميذ للنقل.", "No student to transport.") : "";
        return (
          <section key={r.run_id} className={cn("overflow-hidden rounded-xl border bg-card", r.run_id === next?.run_id && "ring-2 ring-primary")}>
            <div className="h-1.5" style={{ background: r.color }} />
            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><h2 className="text-lg font-semibold">{directionLabel(r.direction, L)}</h2><p className="text-sm text-muted-foreground">{r.circuit}{r.replacement && <span className="ms-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">{L("Remplacement", "تعويض", "Replacement")}</span>}</p></div>
                <div className="text-end"><p className="text-2xl font-bold tabular-nums">{r.at}</p><p className="text-xs text-muted-foreground">{r.direction === "to" ? L("entrée à l'école", "الدخول إلى المدرسة", "school starts") : L("sortie de l'école", "الخروج من المدرسة", "school ends")}</p></div>
              </div>
              <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm"><span className="flex items-center gap-1.5"><Users className="h-4 w-4 text-muted-foreground" />{L(`${count} élèves`, `${count} تلميذ`, `${count} students`)}</span>{r.vehicle && <span className="flex items-center gap-1.5"><BusFront className="h-4 w-4 text-muted-foreground" />{r.vehicle.name}{r.vehicle.plate ? ` · ${r.vehicle.plate}` : ""}</span>}{r.duration ? <span>≈ {mins(r.duration)} {L("min", "د", "min")}</span> : null}</p>
              {escort && r.driver && <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">{L("Chauffeur :", "السائق:", "Driver:")} {r.driver.name}{r.driver.phone && <a className="inline-flex items-center gap-1 font-medium text-primary" href={`tel:${r.driver.phone}`}><Phone className="h-3.5 w-3.5" /><span dir="ltr">{r.driver.phone}</span></a>}</p>}
              {!escort && r.escort_name && <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">{L("Accompagnateur :", "المرافق:", "Escort:")} {r.escort_name}{r.escort_phone && <a className="inline-flex items-center gap-1 font-medium text-primary" href={`tel:${r.escort_phone}`}><Phone className="h-3.5 w-3.5" /><span dir="ltr">{r.escort_phone}</span></a>}</p>}
              {escort && count > 0 && <details className="mt-2 text-sm"><summary className="cursor-pointer font-medium text-primary">{L("Voir les élèves", "عرض التلاميذ", "See the students")}</summary><ul className="mt-1 space-y-0.5">{r.students.map((s) => <li key={s.id} className={cn(s.absent && "text-muted-foreground line-through")}>{s.name}</li>)}</ul></details>}
              {r.trip ? <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400"><CircleCheck className="h-4 w-4" />{L("Trajet terminé", "انتهت الرحلة", "Trip finished")} <span className="tabular-nums">{hm(r.trip.started_at)} – {hm(r.trip.ended_at)}</span></p>
                : problem ? <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-amber-700 dark:text-amber-400"><TriangleAlert className="h-4 w-4" />{problem}</p>
                  : escort ? <p className="mt-3 text-sm text-muted-foreground">{L("Le trajet s'ouvrira ici dès que le chauffeur démarre.", "ستفتح الرحلة هنا فور انطلاق السائق.", "The trip opens here as soon as the driver starts.")}</p>
                  : <Button className="mt-4 h-14 w-full gap-2 text-lg" variant={r.run_id === next?.run_id ? "default" : "outline"} onClick={() => setStart(r)}><Play className="h-5 w-5" />{L("Démarrer", "انطلاق", "Start")}</Button>}
            </div>
          </section>);
      })}
      <StaffWeek />
      {day.school.phone && <a href={`tel:${day.school.phone}`} className="flex h-12 items-center justify-center gap-2 rounded-xl border bg-card text-sm font-medium"><Phone className="h-4 w-4" />{L("Appeler l'école", "الاتصال بالمدرسة", "Call the school")}</a>}
      {start && <StartDialog run={start} busy={busy} onClose={() => setStart(null)} onStart={(a) => void begin(a)} />}
    </main>
  );
}

export default function DriverApp() {
  const { L, rtl } = useT();
  const { user, loading, isLoggedIn, logout } = useAuth();
  const navigate = useNavigate();
  const other = isLoggedIn && !!user && !isTransportStaff(user.role);
  useEffect(() => { if (other) navigate("/dashboard", { replace: true }); }, [other, navigate]);
  const leave = async () => {
    // le téléphone peut être partagé : ni la liste des élèves ni leurs adresses n'y restent
    try { Object.keys(localStorage).filter((k) => k.startsWith("transport-day-")).forEach((k) => localStorage.removeItem(k)); } catch { /* stockage indisponible */ }
    await logout();
  };
  return (
    <div dir={rtl ? "rtl" : "ltr"} className="flex min-h-[100dvh] flex-col bg-background">
      <header className="flex items-center gap-1 border-b bg-card px-3 pb-2" style={{ paddingTop: "max(.5rem, env(safe-area-inset-top))" }}>
        <span className="flex min-w-0 flex-1 items-center gap-2 font-semibold"><BusFront className="h-5 w-5 shrink-0 text-primary" /><span className="truncate">{isTransportStaff(user?.role) ? user!.name : L("Transport scolaire", "النقل المدرسي", "School transport")}</span></span>
        <LanguageSelector /><ThemeToggle />
        {isTransportStaff(user?.role) && <Button variant="ghost" size="icon" aria-label={L("Se déconnecter", "تسجيل الخروج", "Sign out")} onClick={() => void leave()}><LogOut className="h-4 w-4 rtl:rotate-180" /></Button>}
      </header>
      {loading || other ? <main className="flex flex-1 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></main> : user ? <DriverHome key={user.id} uid={user.id} escort={(user.role as string) === "escort"} /> : <DriverLogin />}
    </div>
  );
}
