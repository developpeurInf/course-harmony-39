import { useCallback, useEffect, useState } from "react";
import { BusFront, CalendarOff, Megaphone, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { db, useT } from "@/views/admin/adminShared";
import { cn } from "@/lib/utils";
import { dayMonth, hm, mins, shortDirection, WEEKDAYS } from "@/lib/transport/format";
import type { MyWeek } from "@/lib/transport/types";
import { usePoll } from "@/lib/transport/usePoll";

interface Message { id: string; title: string; message: string; read: boolean; created_at: string }

/** Annonces et messages de la direction */
export function StaffMessages({ uid }: { uid: string }) {
  const { L } = useT();
  const [all, setAll] = useState(false);
  const q = usePoll<Message[]>(useCallback(async () => supabase.from("notifications").select("id, title, message, read, created_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(20), [uid]), 60000);
  const list = q.data || [], fresh = list.filter((m) => !m.read);
  const seen = async () => {
    const { error } = await supabase.from("notifications").update({ read: true }).in("id", fresh.map((m) => m.id));
    if (error) toast.error(error.message);
    await q.reload();
  };
  if (!list.length) return null;
  const shown = all ? list : fresh;
  return (
    <section className={cn("rounded-xl border bg-card", fresh.length > 0 && "border-primary/50")}>
      <div className="flex min-h-12 items-center gap-2 px-4 py-2 text-sm font-semibold"><Megaphone className="h-4 w-4 text-primary" /><span className="flex-1">{L("Messages de l'école", "رسائل المدرسة", "Messages from the school")}{fresh.length > 0 && <span className="ms-2 rounded-full bg-primary px-1.5 py-0.5 text-xs text-primary-foreground">{fresh.length}</span>}</span>
        {fresh.length > 0 && <Button size="sm" variant="outline" className="h-9" onClick={() => void seen()}>{L("J'ai lu", "قرأت", "Read")}</Button>}
        {list.length > fresh.length && <Button size="sm" variant="ghost" className="h-9" onClick={() => setAll(!all)}>{all ? L("Réduire", "طي", "Collapse") : L("Anciens", "السابقة", "Older")}</Button>}</div>
      {shown.length > 0 && <ul className="divide-y border-t">{shown.map((m) => <li key={m.id} dir="auto" className="px-4 py-3 text-sm"><p className={cn(!m.read && "font-semibold")}>{m.title}</p>{m.message && <p className="whitespace-pre-line text-muted-foreground">{m.message}</p>}<p className="mt-0.5 text-xs text-muted-foreground">{dayMonth(m.created_at)} {hm(m.created_at)}</p></li>)}</ul>}
    </section>
  );
}

const plus = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Ma semaine : jours de travail, circuits et horaires ; absence à signaler */
export function StaffWeek() {
  const { L, rtl } = useT();
  const q = usePoll<MyWeek>(useCallback(async () => db.rpc("transport_my_week"), []), 300000);
  const w = q.data;
  const today = w ? ((new Date(`${w.day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1 : 1;
  const [picked, setPicked] = useState<number | null>(null);
  const day = picked ?? today;
  const [form, setForm] = useState<{ day: string; note: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (q.error && !w) console.warn("semaine", q.error); }, [q.error, w]);
  if (!w) return null;
  const absent = async (d: string, on: boolean, note = "") => {
    setBusy(true);
    const { error } = await db.rpc("transport_staff_absent", { p_day: d, p_on: on, p_note: note.trim() || null });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(on ? L("La direction est prévenue", "تم إشعار الإدارة", "The school has been notified") : L("Absence annulée", "تم إلغاء الغياب", "Absence cancelled"));
    setForm(null);
    await q.reload();
  };
  const runs = w.runs.filter((r) => r.weekdays.includes(day));
  return (
    <section className="rounded-xl border bg-card">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-2.5"><h2 className="font-semibold">{L("Ma semaine", "أسبوعي", "My week")}</h2><Button size="sm" variant="outline" className="h-9 gap-1.5" onClick={() => setForm({ day: plus(w.day, 1), note: "" })}><CalendarOff className="h-4 w-4" />{L("Signaler une absence", "التصريح بغياب", "Report an absence")}</Button></div>
      <div className="flex gap-1 p-2" role="group" aria-label={L("Jour", "اليوم", "Day")}>{WEEKDAYS.map((x, i) => { const n = w.runs.filter((r) => r.weekdays.includes(i + 1)).length; return (
        <button key={i} type="button" aria-pressed={day === i + 1} aria-label={`${L(...x)}, ${n}`} onClick={() => setPicked(i + 1)} className={cn("flex h-14 min-w-0 flex-1 flex-col items-center justify-center rounded-lg text-xs font-medium", day === i + 1 ? "bg-primary text-primary-foreground" : n ? "bg-muted" : "text-muted-foreground", rtl && "text-[10px]")}>{L(...x)}<span className="text-sm font-bold tabular-nums">{n || "–"}</span></button>); })}</div>
      {runs.length === 0 ? <p className="px-4 pb-4 pt-2 text-sm text-muted-foreground">{w.runs.length ? L("Pas de trajet ce jour-là.", "لا رحلات في هذا اليوم.", "No trip that day.") : L("La direction ne vous a pas encore donné de circuit.", "لم تمنحك الإدارة أي مسار بعد.", "The school has not given you a route yet.")}</p> : (
        <ul className="divide-y border-t">{runs.map((r, i) => (
          <li key={i} className="flex gap-3 px-4 py-3 text-sm"><b className="w-12 text-base tabular-nums">{r.at}</b><span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} />
            <div className="min-w-0 flex-1"><p className="font-medium">{r.circuit} · {shortDirection(r.direction, L)}</p><p className="flex flex-wrap gap-x-3 text-muted-foreground"><span className="flex items-center gap-1"><BusFront className="h-3.5 w-3.5" />{r.vehicle || "—"}</span><span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{r.students}</span>{r.duration ? <span>≈ {mins(r.duration)} {L("min", "د", "min")}</span> : null}</p>{r.with && <p className="text-muted-foreground">{L("Avec", "مع", "With")} {r.with}</p>}</div></li>))}</ul>)}
      {w.absences.length > 0 && <ul className="space-y-1 border-t px-4 py-3 text-sm">{w.absences.map((a) => <li key={a.day} className="flex items-center gap-2"><CalendarOff className="h-4 w-4 text-amber-600" /><span className="flex-1">{L("Absence le", "غياب يوم", "Absent on")} <b className="tabular-nums">{a.day.split("-").reverse().join("/")}</b>{a.note && ` · ${a.note}`}</span><Button size="sm" variant="ghost" disabled={busy} onClick={() => void absent(a.day, false)}>{L("Annuler", "إلغاء", "Cancel")}</Button></li>)}</ul>}
      <Dialog open={!!form} onOpenChange={(o) => !o && !busy && setForm(null)}>
        <DialogContent dir={rtl ? "rtl" : "ltr"} className="sm:max-w-md">
          <DialogHeader><DialogTitle>{L("Signaler une absence", "التصريح بغياب", "Report an absence")}</DialogTitle><DialogDescription>{L("La direction est prévenue tout de suite et choisit un remplacement.", "تُشعر الإدارة فورا وتختار من يعوضك.", "The school is notified at once and picks a replacement.")}</DialogDescription></DialogHeader>
          {form && <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void absent(form.day, true, form.note); }}>
            <div className="space-y-1.5"><Label htmlFor="ab-d">{L("Jour", "اليوم", "Day")}</Label><Input id="ab-d" type="date" className="h-12" required min={w.day} max={plus(w.day, 30)} value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="ab-n">{L("Motif (facultatif)", "السبب (اختياري)", "Reason (optional)")}</Label><Input id="ab-n" dir="auto" className="h-12" maxLength={200} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
            <Button type="submit" className="h-12 w-full" disabled={busy}>{L("Prévenir la direction", "إشعار الإدارة", "Notify the school")}</Button>
          </form>}
        </DialogContent>
      </Dialog>
    </section>
  );
}
