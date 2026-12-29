import { useEffect, useMemo, useState } from "react";
import { Printer, Trash2, UserRoundX, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Slot } from "@/components/establishment/Timetable";
import { db, useT } from "@/views/admin/adminShared";
import { Empty, Field, Loadable, Panel, selectCls, useRpc } from "../dirShared";
import type { Config } from "@/lib/timetable/model";
import { printDocument } from "@/lib/timetable/output";
import { rankSubstitutes, type Sub } from "@/lib/timetable/substitutes";
import { useOutput } from "./useOutput";
import type { TeacherInfo } from "./useTimetable";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shift = (day: string, n: number) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + n); return iso(d); };

/** Professeur absent : qui est libre, et qui convient le mieux ? */
export function SubsTab({ slots, teachers, cfg }: { slots: Slot[]; teachers: TeacherInfo[]; cfg: Config }) {
  const { L, lang } = useT();
  const out = useOutput();
  const [day, setDay] = useState(iso(new Date()));
  const [absent, setAbsent] = useState("");
  const [pick, setPick] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(day);
  const q = useRpc<Sub[]>("dir_tt_subs", { p_from: valid ? shift(day, -30) : iso(new Date()), p_to: valid ? shift(day, 14) : iso(new Date()) }, valid);
  const subs = useMemo(() => q.data || [], [q.data]);
  const weekday = valid ? ((new Date(`${day}T12:00:00`).getDay() + 6) % 7) + 1 : 0;
  const today = slots.filter((s) => s.weekday === weekday);
  const present = [...new Map(today.filter((s) => s.teacher_id).map((s) => [s.teacher_id!, s.teacher || ""])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const lessons = today.filter((s) => s.teacher_id === absent).sort((a, b) => a.start.localeCompare(b.start));
  const saved = (s: Slot) => subs.find((x) => x.day === day && x.room_id === s.room_id && x.start === s.start && (x.grp || null) === (s.grp || null));
  useEffect(() => setPick({}), [day, absent]);
  const rank = (s: Slot, taken: { start: string; end: string; id: string }[] = []) => rankSubstitutes(s, { day, slots, subs, teachers, cfg, taken });

  const store = async (s: Slot, who: string) => {
    const { error } = await db.rpc("dir_tt_save_sub", { p_day: day, p_slot: s.id, p_substitute: who === "none" ? null : who, p_note: null });
    if (error) toast.error(error.message);
    return !error;
  };
  const save = async () => {
    setBusy(true);
    let n = 0;
    for (const s of lessons) if (pick[s.id] && await store(s, pick[s.id])) n++;
    setBusy(false);
    if (n) toast.success(L(`${n} séance(s) enregistrée(s). Les remplaçants sont prévenus.`, `تم حفظ ${n} حصة. تم إشعار المعوضين.`, `${n} lesson(s) saved. Substitutes are notified.`));
    setPick({});
    void q.reload();
  };
  const suggest = () => {
    const next: Record<string, string> = {}, taken: { start: string; end: string; id: string }[] = [];
    for (const s of lessons) {
      if (saved(s)) continue;
      const best = rank(s, taken)[0];
      next[s.id] = best ? best.id : "none";
      if (best) taken.push({ start: s.start, end: s.end, id: best.id });
    }
    setPick(next);
  };
  const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(lang === "ar" ? "ar-MA" : lang === "en" ? "en-GB" : "fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const upcoming = subs.filter((s) => s.day >= day);
  const print = () => {
    const e = (v: string | null | undefined) => (v || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    const rows = subs.filter((s) => s.day === day && !s.stale).map((s) => `<tr><td dir="ltr">${e(s.start)} - ${e(s.end)}</td><td>${e(s.class)}${s.grp ? ` (${e(out.group(s.grp))})` : ""}</td><td>${e(s.subject)}</td><td>${e(s.absent)}</td><td><b>${e(s.substitute) || e(L("Séance annulée", "حصة ملغاة", "Lesson cancelled"))}</b></td><td>${e(s.place)}</td></tr>`).join("");
    const head = [L("Heure", "الساعة", "Time"), L("Classe", "القسم", "Class"), L("Matière", "المادة", "Subject"), L("Absent", "الغائب", "Absent"), L("Remplaçant", "المعوض", "Substitute"), L("Salle", "القاعة", "Room")];
    printDocument(`<!DOCTYPE html><html dir="${lang === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${e(L("Remplacements", "التعويضات", "Substitutions"))}</title><style>@page{size:A4;margin:14mm}body{font-family:"Segoe UI",Tahoma,Arial,sans-serif}table{width:100%;border-collapse:collapse;font-size:13px}th,td{border:1px solid #777;padding:7px;text-align:start}th{background:#eee}</style></head><body><p>${e(out.school)}</p><h1 style="font-size:20px">${e(L("Remplacements", "التعويضات", "Substitutions"))} : ${e(fmt(day))}</h1><table><thead><tr>${head.map((h) => `<th>${e(h)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></body></html>`);
  };
  if (!slots.length) return <Empty icon={UserRoundX}>{L("Publiez d'abord un emploi du temps.", "انشر أولا استعمال الزمن.", "Publish a timetable first.")}</Empty>;
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <Panel title={L("Professeur absent", "أستاذ غائب", "Absent teacher")} hint={L("Les professeurs libres sont classés : même matière, déjà à l'école, puis moins de remplacements ce mois-ci.", "يرتب الأساتذة المتاحون: نفس المادة، موجود بالمؤسسة، ثم الأقل تعويضا هذا الشهر.", "Free teachers are ranked: same subject, already at school, then fewer substitutions this month.")}>
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <Field id="ts-day" label={L("Jour", "اليوم", "Day")}><Input id="ts-day" type="date" value={day} onChange={(e) => { setDay(e.target.value); setAbsent(""); }} /></Field>
          <Field id="ts-abs" label={L("Professeur", "الأستاذ", "Teacher")}><select id="ts-abs" className={selectCls} value={absent} onChange={(e) => setAbsent(e.target.value)}><option value="">{present.length ? L("Choisir…", "اختر…", "Choose…") : L("Aucun cours ce jour", "لا حصص في هذا اليوم", "No lesson on this day")}</option>{present.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></Field>
        </div>
        {absent && (
          <Loadable q={q}>
            <ul className="divide-y rounded-md border">{lessons.map((s) => {
              const done = saved(s), list = rank(s), value = pick[s.id] ?? (done ? done.substitute_id || "none" : "");
              return (
                <li key={s.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1 text-sm"><p className="font-semibold"><span dir="ltr" className="tabular-nums">{s.start} – {s.end}</span> · {s.class}</p><p className="text-xs text-muted-foreground">{[s.subject, s.grp ? out.group(s.grp) : "", s.place].filter(Boolean).join(" · ")}</p></div>
                  <select className={`${selectCls} sm:w-72`} aria-label={L(`Remplaçant pour ${s.class} à ${s.start}`, `معوض ${s.class} على ${s.start}`, `Substitute for ${s.class} at ${s.start}`)} value={value} onChange={(e) => setPick({ ...pick, [s.id]: e.target.value })}>
                    <option value="" disabled>{L(`${list.length} professeurs libres…`, `${list.length} أستاذ متاح…`, `${list.length} free teachers…`)}</option>
                    {done?.substitute_id && !list.some((t) => t.id === done.substitute_id) && <option value={done.substitute_id}>{done.substitute}</option>}
                    {list.map((t) => <option key={t.id} value={t.id}>{t.name}{t.same ? ` · ${L("même matière", "نفس المادة", "same subject")}` : ""}{t.here ? ` · ${L("sur place", "موجود", "on site")}` : ""}{t.count ? ` · ${t.count} ${L("ce mois", "هذا الشهر", "this month")}` : ""}</option>)}
                    <option value="none">{L("Séance annulée", "إلغاء الحصة", "Cancel the lesson")}</option>
                  </select>
                </li>);
            })}</ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="outline" className="gap-1.5" disabled={busy || lessons.every((s) => saved(s))} onClick={suggest}><Wand2 className="h-4 w-4" />{L("Proposer pour toutes les séances", "اقتراح لكل الحصص", "Suggest for every lesson")}</Button>
              <Button disabled={busy || !Object.keys(pick).length} onClick={() => void save()}>{L("Enregistrer et prévenir", "حفظ وإشعار", "Save and notify")}</Button>
            </div>
          </Loadable>
        )}
      </Panel>
      <Panel title={L("Remplacements prévus", "التعويضات المبرمجة", "Planned substitutions")} actions={subs.some((s) => s.day === day && !s.stale) && <Button size="sm" variant="outline" className="gap-1.5" onClick={print}><Printer className="h-4 w-4" />{L("Imprimer ce jour", "طباعة هذا اليوم", "Print this day")}</Button>}>
        <Loadable q={q}>
          {!upcoming.length ? <p className="py-6 text-center text-sm text-muted-foreground">{L("Aucun remplacement à partir de ce jour.", "لا تعويضات ابتداء من هذا اليوم.", "No substitution from this day on.")}</p> : (
            <ul className="divide-y">{upcoming.map((s) => (
              <li key={s.id} className="flex items-center gap-2 py-2.5 text-sm first:pt-0">
                <div className="min-w-0 flex-1"><p className="font-medium">{s.substitute || L("Séance annulée", "حصة ملغاة", "Lesson cancelled")} <span className="font-normal text-muted-foreground">({s.absent})</span></p>
                  <p className="text-xs text-muted-foreground">{fmt(s.day)}, <span dir="ltr">{s.start} – {s.end}</span>, {s.class}, {s.subject}{s.grp ? ` (${out.group(s.grp)})` : ""}</p>
                  {s.stale && <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{L("L'emploi du temps a changé : supprimez-le et refaites-le.", "تغير استعمال الزمن: احذفه وأعد برمجته.", "The timetable changed: remove it and plan it again.")}</p>}</div>
                <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground" aria-label={L("Annuler ce remplacement", "إلغاء هذا التعويض", "Remove this substitution")} onClick={async () => { const { error } = await db.rpc("dir_tt_delete_sub", { p_id: s.id }); if (error) toast.error(error.message); void q.reload(); }}><Trash2 className="h-4 w-4" /></Button>
              </li>))}</ul>)}
        </Loadable>
      </Panel>
    </div>
  );
}
