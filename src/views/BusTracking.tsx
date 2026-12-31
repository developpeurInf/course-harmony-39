/** Suivi du transport scolaire par les parents : lien personnel, sans compte (/bus#jeton). */
import { useCallback, useEffect, useRef, useState } from "react";
import { BusFront, Loader2, WifiOff } from "lucide-react";
import { ChildTracker } from "@/components/transport/ChildTracker";
import { LanguageSelector } from "@/components/LanguageSelector";
import { ThemeToggle } from "@/components/ThemeToggle";
import { db, useT } from "@/views/admin/adminShared";
import { cn } from "@/lib/utils";
import type { ChildTransport } from "@/lib/transport/types";
import { useParentPush } from "@/lib/transport/push";
import { trackEvery, useNow, usePoll } from "@/lib/transport/usePoll";

const STORE = "transport-children";
type Saved = { token: string; name: string }[];
const readSaved = (): Saved => { try { const s = JSON.parse(localStorage.getItem(STORE) || "[]"); return Array.isArray(s) ? s : []; } catch { return []; } };
const saveAll = (s: Saved) => { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* stockage indisponible */ } };
/** Le jeton est dans le fragment : il n'est jamais envoyé au serveur web ni aux statistiques */
const readToken = () => { const t = window.location.hash.slice(1); return /^[0-9a-f]{64}$/.test(t) ? t : ""; };

function Tracker({ token, onLoaded, onInvalid }: { token: string; onLoaded: (d: ChildTransport) => void; onInvalid: () => void }) {
  const { L, lang } = useT();
  const push = useParentPush(token, lang);
  const opened = useRef(false);
  const [fast, setFast] = useState(true);
  const q = usePoll<ChildTransport>(useCallback(async () => {
    const r = await db.rpc("transport_track", { p_token: token, p_open: !opened.current });
    if (!r.error) opened.current = true;
    return r;
  }, [token]), fast ? trackEvery : 45000);
  const d = q.data;
  const now = useNow(d?.now, 5000);
  useEffect(() => {
    if (!d) return;
    if (d.error === "invalid") { onInvalid(); return; }
    if (!d.error) onLoaded(d);
    setFast(!d.error && d.trip?.status === "running" && (d.trip.child === "waiting" || d.trip.child === "boarded"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);
  if (!d) return q.error ? <p className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground"><WifiOff className="h-7 w-7" />{L("Connexion impossible. Nouvel essai automatique…", "تعذر الاتصال. إعادة المحاولة تلقائيا…", "Cannot connect. Retrying automatically…")}</p> : <Loader2 className="mx-auto mt-20 h-7 w-7 animate-spin text-muted-foreground" />;
  if (d.error) return <p className="rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">{d.error === "invalid" ? L("Ce lien n'est plus valable. Demandez-en un nouveau à l'école.", "هذا الرابط لم يعد صالحا. اطلبوا رابطا جديدا من المدرسة.", "This link is no longer valid. Ask the school for a new one.") : L("Le suivi est désactivé pour le moment. Contactez l'école.", "التتبع معطل حاليا. اتصلوا بالمدرسة.", "Tracking is currently disabled. Contact the school.")}</p>;
  const done = async (r: { error: { message: string } | null }) => { if (!r.error) await q.reload(); return r.error?.message || null; };
  return <>
    {q.error && <p role="status" className="mb-3 flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-2 text-sm font-medium text-black"><WifiOff className="h-4 w-4" />{L("Connexion perdue : dernière position connue.", "انقطع الاتصال: آخر موقع معروف.", "Connection lost: last known position.")}</p>}
    <ChildTracker data={d} now={now} push={push} actions={{
      absent: async (day, direction, on) => done(await db.rpc("transport_parent_absent", { p_token: token, p_day: day, p_direction: direction, p_on: on })),
      locate: async (p) => done(await db.rpc("transport_parent_locate", { p_token: token, p_lat: p.lat, p_lng: p.lng })),
    }} />
  </>;
}

export default function BusTracking() {
  const { L, rtl } = useT();
  const [token, setToken] = useState(readToken);
  const [saved, setSaved] = useState<Saved>(readSaved);
  const [head, setHead] = useState<ChildTransport | null>(null);
  useEffect(() => {
    const change = () => setToken(readToken());
    window.addEventListener("hashchange", change);
    // page rouverte depuis l'écran d'accueil, sans le jeton : le dernier enfant suivi
    if (!readToken() && readSaved()[0]) window.location.hash = readSaved()[0].token;
    // le lien personnel ne doit pas être transmis aux sites ouverts depuis cette page
    const meta = document.createElement("meta");
    meta.name = "robots"; meta.content = "noindex";
    document.head.appendChild(meta);
    return () => { window.removeEventListener("hashchange", change); meta.remove(); };
  }, []);
  const remember = (d: ChildTransport) => {
    setHead(d);
    const list = readSaved().filter((s) => s.token !== token && s.name !== d.child);
    const all = [{ token, name: d.child }, ...list].slice(0, 6);
    saveAll(all);
    setSaved(all.sort((a, b) => a.name.localeCompare(b.name)));
  };
  const forget = () => { const all = readSaved().filter((s) => s.token !== token); saveAll(all); setSaved(all); };
  return (
    <div dir={rtl ? "rtl" : "ltr"} className="min-h-[100dvh] bg-muted/30">
      <header className="border-b bg-card" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-2.5">
          {head?.school.logo_url ? <img src={head.school.logo_url} alt="" className="h-9 w-9 rounded-md object-contain" /> : <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground"><BusFront className="h-5 w-5" /></span>}
          <div className="min-w-0 flex-1"><h1 className="truncate font-semibold leading-tight">{head?.child || L("Transport scolaire", "النقل المدرسي", "School transport")}</h1><p className="truncate text-xs text-muted-foreground">{head ? [head.school.name, head.circuit].filter(Boolean).join(" · ") : ""}</p></div>
          <LanguageSelector /><ThemeToggle />
        </div>
        {saved.length > 1 && <nav className="mx-auto flex max-w-xl gap-1.5 overflow-x-auto px-4 pb-2.5" aria-label={L("Mes enfants", "أبنائي", "My children")}>{saved.map((s) => <a key={s.token} href={`#${s.token}`} aria-current={s.token === token ? "page" : undefined} className={cn("shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium", s.token === token ? "border-primary bg-primary text-primary-foreground" : "bg-background")}>{s.name}</a>)}</nav>}
      </header>
      <main className="mx-auto max-w-xl p-4 pb-10">
        {token ? <Tracker key={token} token={token} onLoaded={remember} onInvalid={forget} /> : <p className="rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">{L("Ouvrez le lien personnel envoyé par l'école.", "افتحوا الرابط الشخصي الذي أرسلته المدرسة.", "Open the personal link sent by the school.")}</p>}
      </main>
    </div>
  );
}
