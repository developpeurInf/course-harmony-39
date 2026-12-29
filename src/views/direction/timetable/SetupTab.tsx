import { useMemo, useRef, useState, type ReactNode } from "react";
import { Copy, Minus, Plus, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { DAYS } from "@/components/establishment/Timetable";
import { useT } from "@/views/admin/adminShared";
import { Empty, Field, Panel, selectCls } from "../dirShared";
import { KIND_LABEL, type Step } from "@/lib/timetable/check";
import { halfDays, loadHours, splitHours, subjectKind, suggestLoad, teacherHours, toMin, toTime, type Config, type Level, type Load, type PlaceKind, type Rules } from "@/lib/timetable/model";
import type { TimetableData } from "./useTimetable";

type Props = { data: TimetableData; cfg: Config };
const small = "h-9 rounded-md border bg-background px-2 text-sm";
const KINDS: PlaceKind[] = ["std", "lab", "info", "sport", "other"];

/** Les horaires sont-ils utilisables ? (début avant fin, dans l'ordre) */
export const periodsOk = (list: { s: string; e: string }[]) => list.every((p, i) => p.s && p.e && toMin(p.s) < toMin(p.e) && (!i || toMin(list[i - 1].e) <= toMin(p.s)));

export function SetupTab({ data, cfg, step, setStep }: Props & { step: Step | "rules"; setStep: (s: Step | "rules") => void }) {
  const { L } = useT();
  const steps: [Step | "rules", string][] = [
    ["hours", L("Horaires", "التوقيت", "Hours")], ["places", L("Salles", "القاعات", "Rooms")], ["loads", L("Matières et heures", "المواد والساعات", "Subjects and hours")],
    ["teachers", L("Professeurs", "الأساتذة", "Teachers")], ["classes", L("Classes", "الأقسام", "Classes")], ["rules", L("Règles", "القواعد", "Rules")],
  ];
  const Body = { hours: Hours, places: Places, loads: Loads, teachers: Teachers, classes: Classes, rules: RulesStep }[step];
  return (
    <div className="space-y-4">
      <nav className="flex gap-1.5 overflow-x-auto pb-1" aria-label={L("Étapes", "المراحل", "Steps")}>
        {steps.map(([k, label], i) => (
          <button key={k} type="button" aria-current={step === k ? "step" : undefined} onClick={() => setStep(k)}
            className={cn("flex h-9 flex-shrink-0 items-center gap-2 rounded-full border px-3 text-sm", step === k ? "border-primary bg-primary/10 font-semibold text-primary" : "bg-card text-muted-foreground hover:text-foreground")}>
            <span className={cn("grid h-5 w-5 place-items-center rounded-full text-2xs font-bold", step === k ? "bg-primary text-primary-foreground" : "bg-muted")}>{i + 1}</span>{label}
          </button>
        ))}
      </nav>
      <Body data={data} cfg={cfg} />
    </div>
  );
}

// --- grille jours × heures que l'on peint à la souris ou au doigt -----------------------

type Paint = "" | "off" | "avoid";
export function SlotGrid({ cfg, value, onChange, modes, label }: { cfg: Config; value: (k: string) => Paint | "closed"; onChange: (keys: string[], v: Paint) => void; modes: Paint[]; label: string }) {
  const { L } = useT();
  const { days, periods } = cfg.grid;
  const half = halfDays(periods);
  const paint = useRef<Paint | null>(null);
  const next = (v: Paint) => modes[(modes.indexOf(v) + 1) % modes.length];
  const text = { "": "", off: "✕", avoid: "~", closed: "" };
  const say = { "": L("disponible", "متاح", "available"), off: L("impossible", "غير ممكن", "impossible"), avoid: L("à éviter", "يستحسن تجنبه", "avoid"), closed: L("fermé", "مغلق", "closed") };
  const whole = (keys: string[]) => {
    const open = keys.filter((k) => value(k) !== "closed");
    if (open.length) onChange(open, open.every((k) => value(k) === "off") ? "" : "off");
  };
  return (
    <div className="overflow-x-auto" onPointerUp={() => { paint.current = null; }} onPointerLeave={() => { paint.current = null; }}>
      <table className="w-full min-w-[560px] border-separate border-spacing-1 text-xs" aria-label={label}>
        <thead><tr><th />{periods.map((p, i) => (
          <th key={i} className={cn("font-medium text-muted-foreground", i > 0 && half[i] !== half[i - 1] && "ps-3")}>
            <button type="button" dir="ltr" className="tabular-nums hover:text-primary" onClick={() => whole(days.map((d) => `${d}:${i}`))}>{p.s}</button>
          </th>
        ))}</tr></thead>
        <tbody>{days.map((d) => (
          <tr key={d}>
            <th className="w-20 pe-2 text-start font-medium"><button type="button" className="hover:text-primary" onClick={() => whole(periods.map((_, i) => `${d}:${i}`))}>{L(...DAYS[d - 1])}</button></th>
            {periods.map((p, i) => {
              const k = `${d}:${i}`, v = value(k);
              return (
                <td key={i} className={cn("p-0", i > 0 && half[i] !== half[i - 1] && "ps-3")}>
                  <button type="button" disabled={v === "closed"} aria-label={`${L(...DAYS[d - 1])} ${p.s} : ${say[v]}`}
                    onPointerDown={(e) => { if (v === "closed") return; (e.target as HTMLElement).releasePointerCapture?.(e.pointerId); paint.current = next(v); onChange([k], paint.current); }}
                    onPointerEnter={(e) => { if (paint.current !== null && e.buttons && v !== "closed" && v !== paint.current) onChange([k], paint.current); }}
                    onKeyDown={(e) => { if (v !== "closed" && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onChange([k], next(v)); } }}
                    className={cn("h-8 w-full select-none rounded font-semibold",
                      v === "" && "bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/40", v === "off" && "bg-red-200 text-red-900 dark:bg-red-900/60 dark:text-red-200",
                      v === "avoid" && "bg-amber-200 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200", v === "closed" && "bg-muted opacity-60")}>{text[v]}</button>
                </td>
              );
            })}
          </tr>
        ))}</tbody>
      </table>
      <p className="mt-1 text-xs text-muted-foreground">{modes.length === 3
        ? L("Cliquez une case : disponible, impossible (✕), à éviter (~). Cliquez un jour ou une heure pour toute la ligne.", "انقر على خانة: متاح، غير ممكن (✕)، يستحسن تجنبه (~). انقر على يوم أو ساعة لتحديد السطر كله.", "Click a cell: available, impossible (✕), avoid (~). Click a day or an hour for the whole line.")
        : L("Cliquez une case pour la fermer ou l'ouvrir. Cliquez un jour ou une heure pour toute la ligne.", "انقر على خانة لإغلاقها أو فتحها. انقر على يوم أو ساعة لتحديد السطر كله.", "Click a cell to close or open it. Click a day or an hour for the whole line.")}</p>
    </div>
  );
}
const setKeys = (list: string[] | undefined, keys: string[], on: boolean) => { const s = new Set(list); keys.forEach((k) => (on ? s.add(k) : s.delete(k))); return [...s]; };

// --- 1. horaires ------------------------------------------------------------------------

function Hours({ data, cfg }: Props) {
  const { L } = useT();
  const { grid } = cfg;
  const set = (g: Partial<Config["grid"]>) => data.update((c) => ({ ...c, grid: { ...c.grid, ...g } }));
  const time = (which: "periods" | "alt", i: number, k: "s" | "e", v: string) => set({ [which]: grid[which].map((p, j) => (j === i ? { ...p, [k]: v } : p)) });
  const add = () => {
    const nxt = (list: typeof grid.periods) => { const e = list[list.length - 1].e, len = toMin(e) - toMin(list[list.length - 1].s); return [...list, { s: e, e: toTime(Math.min(1439, toMin(e) + len)) }]; };
    set({ periods: nxt(grid.periods), ...(grid.alt.length ? { alt: nxt(grid.alt) } : {}) });
  };
  const preset = (a: string, b: string) => {
    const four = (t: string) => Array.from({ length: 4 }, (_, i) => ({ s: toTime(toMin(t) + i * 60), e: toTime(toMin(t) + (i + 1) * 60) }));
    set({ periods: [...four(a), ...four(b)], ...(grid.alt.length === 8 ? {} : { alt: [] }) });
  };
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel title={L("Heures de cours", "ساعات الدراسة", "Lesson hours")} hint={L("Les horaires du Ramadan servent à basculer tout l'emploi du temps en un clic.", "توقيت رمضان يسمح بتحويل استعمال الزمن كله بنقرة واحدة.", "The Ramadan times let you switch the whole timetable in one click.")}
        actions={<div className="flex gap-1.5"><Button size="sm" variant="outline" onClick={() => preset("08:30", "14:30")}><span dir="ltr">8:30 / 14:30</span></Button><Button size="sm" variant="outline" onClick={() => preset("08:00", "14:00")}><span dir="ltr">8:00 / 14:00</span></Button></div>}>
        <div className="overflow-x-auto">
          <table className="text-sm"><thead><tr className="text-xs text-muted-foreground"><th className="w-8" /><th className="pb-1 text-start font-medium">{L("Normal", "عادي", "Normal")}</th>
            <th className="pb-1 ps-4 text-start font-medium"><label className="flex items-center gap-2"><Switch checked={grid.alt.length > 0} onCheckedChange={(v) => set({ alt: v ? grid.periods.map((p) => ({ ...p })) : [] })} />{L("Ramadan", "رمضان", "Ramadan")}</label></th></tr></thead>
            <tbody>{grid.periods.map((p, i) => (
              <tr key={i}><td className="text-xs text-muted-foreground">{i + 1}</td>
                {(["periods", "alt"] as const).map((w) => (
                  <td key={w} className={cn("py-0.5", w === "alt" && "ps-4")}>{grid[w][i] && (
                    <span className="flex items-center gap-1" dir="ltr">
                      <input type="time" className={small} value={grid[w][i].s} aria-label={L(`Début de l'heure ${i + 1}`, `بداية الساعة ${i + 1}`, `Start of hour ${i + 1}`)} onChange={(e) => time(w, i, "s", e.target.value)} />–
                      <input type="time" className={small} value={grid[w][i].e} aria-label={L(`Fin de l'heure ${i + 1}`, `نهاية الساعة ${i + 1}`, `End of hour ${i + 1}`)} onChange={(e) => time(w, i, "e", e.target.value)} />
                    </span>)}</td>
                ))}</tr>
            ))}</tbody></table>
        </div>
        {(!periodsOk(grid.periods) || !periodsOk(grid.alt)) && <p role="alert" className="mt-2 text-sm font-medium text-destructive">{L("Les heures doivent se suivre, sans chevauchement.", "يجب أن تتوالى الساعات دون تداخل.", "Hours must follow each other without overlapping.")}</p>}
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="outline" className="gap-1.5" disabled={grid.periods.length >= 12} onClick={add}><Plus className="h-4 w-4" />{L("Ajouter une heure", "إضافة ساعة", "Add an hour")}</Button>
          <Button size="sm" variant="ghost" className="gap-1.5" disabled={grid.periods.length < 2} onClick={() => set({ periods: grid.periods.slice(0, -1), alt: grid.alt.slice(0, grid.periods.length - 1) })}><Minus className="h-4 w-4" />{L("Retirer la dernière", "حذف الأخيرة", "Remove the last")}</Button>
        </div>
      </Panel>
      <Panel title={L("Jours et demi-journées", "الأيام وأنصاف الأيام", "Days and half-days")} hint={L("Les cases fermées ne reçoivent aucun cours, pour toute l'école.", "الخانات المغلقة لا تستقبل أي حصة في المؤسسة كلها.", "Closed cells get no lesson, for the whole school.")}>
        <div className="mb-3 flex flex-wrap gap-1.5">{DAYS.map((d, i) => {
          const on = grid.days.includes(i + 1);
          return <button key={i} type="button" aria-pressed={on} disabled={on && grid.days.length === 1} onClick={() => set({ days: on ? grid.days.filter((x) => x !== i + 1) : [...grid.days, i + 1].sort() })} className={cn("h-8 rounded-md border px-2.5 text-xs font-medium", on ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground")}>{L(...d)}</button>;
        })}</div>
        <SlotGrid cfg={cfg} label={L("Ouverture de l'école", "فترات العمل", "School opening")} modes={["", "off"]} value={(k) => (grid.closed.includes(k) ? "off" : "")} onChange={(keys, v) => data.update((c) => ({ ...c, grid: { ...c.grid, closed: setKeys(c.grid.closed, keys, v === "off") } }))} />
      </Panel>
    </div>
  );
}

// --- 2. salles ----------------------------------------------------------------------------

function Places({ data, cfg }: Props) {
  const { L } = useT();
  const [kind, setKind] = useState<PlaceKind>("std");
  const [name, setName] = useState("");
  const [count, setCount] = useState("1");
  const add = () => {
    const n = Math.max(1, Math.min(60, Number(count) || 1)), base = name.trim() || L(...KIND_LABEL[kind]);
    data.update((c) => {
      const used = new Set(c.places.map((p) => p.name.toLowerCase())), out = [...c.places];
      for (let i = 1, made = 0; made < n; i++) {
        const nm = n === 1 && i === 1 ? base : `${base} ${i}`;
        if (used.has(nm.toLowerCase())) continue;
        used.add(nm.toLowerCase());
        out.push({ id: Math.random().toString(36).slice(2, 10), name: nm.slice(0, 60), kind }); made++;
      }
      return { ...c, places: out };
    });
    setName(""); setCount("1");
  };
  const same = new Set(cfg.places.map((p) => p.name.trim().toLowerCase())).size < cfg.places.length;
  return (
    <Panel title={L("Salles", "القاعات", "Rooms")} hint={L("Facultatif : sans salle, le calcul ne vérifie que les classes et les professeurs. Pour le sport, comptez une « salle » par classe acceptée en même temps.", "اختياري: بدون قاعات، يتم التحقق من الأقسام والأساتذة فقط. بالنسبة للرياضة، أضف «ملعبا» لكل قسم يمكن استقباله في نفس الوقت.", "Optional: without rooms, only classes and teachers are checked. For sports, add one “room” per class accepted at the same time.")}>
      <form className="mb-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Field id="tp-kind" label={L("Type", "النوع", "Type")}><select id="tp-kind" className={selectCls} value={kind} onChange={(e) => setKind(e.target.value as PlaceKind)}>{KINDS.map((k) => <option key={k} value={k}>{L(...KIND_LABEL[k])}</option>)}</select></Field>
        <Field id="tp-name" label={L("Nom", "الاسم", "Name")} className="min-w-40 flex-1"><Input id="tp-name" value={name} maxLength={50} placeholder={L(...KIND_LABEL[kind])} onChange={(e) => setName(e.target.value)} /></Field>
        <Field id="tp-count" label={L("Nombre", "العدد", "How many")}><Input id="tp-count" type="number" min={1} max={60} className="w-20" value={count} onChange={(e) => setCount(e.target.value)} /></Field>
        <Button type="submit" className="gap-1.5"><Plus className="h-4 w-4" />{L("Ajouter", "إضافة", "Add")}</Button>
      </form>
      {same && <p role="alert" className="mb-2 text-sm font-medium text-destructive">{L("Deux salles ont le même nom : la publication sera refusée.", "قاعتان لهما نفس الاسم: سيُرفض النشر.", "Two rooms share a name: publishing will be refused.")}</p>}
      <div className="space-y-4">{KINDS.map((k) => {
        const list = cfg.places.filter((p) => p.kind === k);
        return list.length > 0 && (
          <div key={k}><p className="mb-1.5 text-xs font-semibold text-muted-foreground">{L(...KIND_LABEL[k])} ({list.length})</p>
            <ul className="flex flex-wrap gap-2">{list.map((p) => (
              <li key={p.id} className="flex items-center rounded-md border">
                <input value={p.name} maxLength={60} aria-label={L("Nom de la salle", "اسم القاعة", "Room name")} className="h-9 w-32 rounded-md bg-transparent px-2 text-sm" onChange={(e) => data.update((c) => ({ ...c, places: c.places.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)) }))} />
                <button type="button" aria-label={L(`Supprimer ${p.name}`, `حذف ${p.name}`, `Delete ${p.name}`)} className="p-2 text-muted-foreground hover:text-destructive" onClick={() => data.update((c) => ({ ...c, places: c.places.filter((x) => x.id !== p.id) }))}><Trash2 className="h-3.5 w-3.5" /></button>
              </li>))}</ul></div>
        );
      })}</div>
    </Panel>
  );
}

// --- 3. matières et heures ------------------------------------------------------------------

const parse = (v: string): number[] => {
  const n = v.split(/[^0-9]+/).filter(Boolean).map(Number).filter((x) => x > 0 && x <= 12);
  // « 5 » seul = 5 heures à découper ; « 2+2+1 » = séances choisies
  return n.length === 1 && n[0] > 2 ? splitHours(n[0]) : n.filter((x) => x <= 4).slice(0, 12);
};
function Blocks({ value, onChange, label }: { value: number[]; onChange: (v: number[]) => void; label: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const done = () => { if (draft !== null) { const v = parse(draft); if (v.join() !== value.join()) onChange(v); setDraft(null); } };
  return <input dir="ltr" inputMode="text" aria-label={label} className={cn(small, "w-24 text-center tabular-nums")} value={draft ?? value.join("+")} onChange={(e) => setDraft(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === "Enter") done(); }} />;
}

function Loads({ data, cfg }: Props) {
  const { L } = useT();
  const classes = data.classes;
  const [id, setId] = useState(classes[0]?.id || "");
  const c = classes.find((x) => x.id === id) || classes[0];
  if (!c) return <Empty icon={Wand2}>{L("Créez d'abord vos classes et affectez-y les professeurs.", "أنشئ أولا الأقسام وأسند إليها الأساتذة.", "Create your classes and assign teachers first.")}</Empty>;
  const set = (room: string, patch: Partial<Load>) => data.update((k) => ({ ...k, loads: { ...k.loads, [room]: { ...(k.loads[room] || { blocks: [], half: [] }), ...patch } } }));
  const total = (cl: typeof c) => cl.rooms.reduce((n, r) => n + loadHours(cfg.loads[r.id]), 0);
  const missing = classes.reduce((n, x) => n + x.rooms.filter((r) => !loadHours(cfg.loads[r.id])).length, 0);
  const suggest = () => { data.update((k) => { const loads = { ...k.loads }; for (const x of classes) for (const r of x.rooms) if (!loadHours(loads[r.id])) loads[r.id] = suggestLoad(r.subject, x.level); return { ...k, loads }; }); toast.success(L("Heures proposées : vérifiez-les avant de générer.", "تم اقتراح الساعات: راجعها قبل الإنشاء.", "Hours suggested: check them before generating.")); };
  const twins = classes.filter((x) => x.id !== c.id && x.level && x.level === c.level && (x.branch || "") === (c.branch || ""));
  const copy = () => {
    let n = 0;
    data.update((k) => {
      const loads = { ...k.loads };
      for (const x of twins) for (const r of x.rooms) { const from = c.rooms.find((q) => q.subject === r.subject); if (from && loads[from.id]) { loads[r.id] = { ...loads[from.id] }; n++; } }
      return { ...k, loads };
    });
    toast.success(L(`Copié dans ${twins.length} classe(s), ${n} matières.`, `تم النسخ إلى ${twins.length} أقسام، ${n} مواد.`, `Copied to ${twins.length} class(es), ${n} subjects.`));
  };
  return (
    <Panel title={L("Heures par semaine", "الساعات الأسبوعية", "Weekly hours")}
      hint={L("Écrivez les séances : « 2+2+1 » donne deux séances de 2 h et une de 1 h. « 5 » est découpé tout seul.", "اكتب الحصص: «2+2+1» تعني حصتين من ساعتين وحصة من ساعة. «5» تقسم تلقائيا.", "Type the lessons: “2+2+1” gives two 2 h lessons and one 1 h lesson. “5” is split for you.")}
      actions={<div className="flex flex-wrap gap-2">
        {missing > 0 && <Button size="sm" className="gap-1.5" onClick={suggest}><Wand2 className="h-4 w-4" />{L(`Proposer les heures vides (${missing})`, `اقتراح الساعات الفارغة (${missing})`, `Suggest missing hours (${missing})`)}</Button>}
        {twins.length > 0 && <Button size="sm" variant="outline" className="gap-1.5" onClick={copy}><Copy className="h-4 w-4" />{L("Copier aux classes du même niveau", "نسخ إلى أقسام نفس المستوى", "Copy to same-level classes")}</Button>}
      </div>}>
      <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{L("Les heures proposées sont indicatives. Vérifiez-les avec les volumes officiels de votre cycle et de votre filière.", "الساعات المقترحة تقريبية. راجعها مع الغلاف الزمني الرسمي للسلك والشعبة.", "Suggested hours are indicative. Check them against the official volumes for your level and stream.")}</p>
      <div className="grid gap-4 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <Picker items={classes.map((x) => ({ id: x.id, name: x.name, note: `${total(x)} ${L("h", "س", "h")}`, warn: x.rooms.some((r) => !loadHours(cfg.loads[r.id])) }))} value={c.id} onChange={setId} label={L("Classe", "القسم", "Class")} />
        <div className="overflow-x-auto">
          {c.rooms.length === 0 ? <p className="p-6 text-center text-sm text-muted-foreground">{L("Aucun professeur affecté à cette classe.", "لا أستاذ مسند لهذا القسم.", "No teacher assigned to this class.")}</p> : (
            <table className="w-full min-w-[680px] text-sm"><thead><tr className="border-b text-start text-xs text-muted-foreground">
              <th className="pb-2 text-start font-medium">{L("Matière", "المادة", "Subject")}</th><th className="pb-2 font-medium">{L("Classe entière", "القسم كاملا", "Whole class")}</th><th className="pb-2 font-medium" title={L("Chaque groupe reçoit ces séances", "كل فوج يتلقى هذه الحصص", "Each group gets these lessons")}>{L("Par demi-groupe", "بالأفواج", "Half groups")}</th>
              <th className="pb-2 font-medium">{L("Salle", "القاعة", "Room")}</th><th className="pb-2 font-medium">{L("Matin", "صباحا", "Morning")}</th><th className="pb-2 text-end font-medium">{L("Élève / prof", "تلميذ / أستاذ", "Student / teacher")}</th></tr></thead>
              <tbody>{c.rooms.map((r) => {
                const l = cfg.loads[r.id] || { blocks: [], half: [] }, nm = r.subject || "";
                return (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="py-2 pe-2"><span className="block font-medium">{r.subject}</span><span className="block text-xs text-muted-foreground">{r.teacher}</span></td>
                    <td className="px-1 text-center"><Blocks value={l.blocks} label={L(`${nm}, séances en classe entière`, `${nm}، حصص القسم كاملا`, `${nm}, whole-class lessons`)} onChange={(v) => set(r.id, { blocks: v })} /></td>
                    <td className="px-1 text-center"><Blocks value={l.half} label={L(`${nm}, séances en demi-groupe`, `${nm}، حصص الأفواج`, `${nm}, half-group lessons`)} onChange={(v) => set(r.id, { half: v })} /></td>
                    <td className="px-1"><select className={cn(small, "w-52")} aria-label={L(`${nm}, salle`, `${nm}، القاعة`, `${nm}, room`)} value={l.place ? `p:${l.place}` : l.kind ? `k:${l.kind}` : ""} onChange={(e) => { const v = e.target.value; set(r.id, { kind: v.startsWith("k:") ? (v.slice(2) as PlaceKind) : undefined, place: v.startsWith("p:") ? v.slice(2) : undefined }); }}>
                      <option value="">{L("Auto", "تلقائي", "Auto")} : {L(...KIND_LABEL[subjectKind(r.subject)])}</option>
                      <optgroup label={L("Type", "النوع", "Type")}>{KINDS.map((k) => <option key={k} value={`k:${k}`}>{L(...KIND_LABEL[k])}</option>)}</optgroup>
                      {cfg.places.length > 0 && <optgroup label={L("Toujours cette salle", "هذه القاعة دائما", "Always this room")}>{cfg.places.map((p) => <option key={p.id} value={`p:${p.id}`}>{p.name}</option>)}</optgroup>}
                    </select></td>
                    <td className="text-center"><input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={!!l.morning} aria-label={L(`${nm} de préférence le matin`, `${nm} صباحا إن أمكن`, `${nm} preferably in the morning`)} onChange={(e) => set(r.id, { morning: e.target.checked })} /></td>
                    <td className="text-end tabular-nums" dir="ltr">{loadHours(l)} / {teacherHours(l)}</td>
                  </tr>);
              })}</tbody>
              <tfoot><tr className="font-semibold"><td className="pt-2" colSpan={5}>{L("Total par élève", "المجموع لكل تلميذ", "Total per student")}</td><td className="pt-2 text-end tabular-nums">{total(c)} {L("h", "س", "h")}</td></tr></tfoot></table>)}
        </div>
      </div>
    </Panel>
  );
}

/** Liste à gauche sur ordinateur, menu déroulant sur téléphone */
function Picker({ items, value, onChange, label }: { items: { id: string; name: string; note?: string; warn?: boolean }[]; value: string; onChange: (id: string) => void; label: string }) {
  return (
    <>
      <select className={cn(selectCls, "lg:hidden")} value={value} aria-label={label} onChange={(e) => onChange(e.target.value)}>{items.map((x) => <option key={x.id} value={x.id}>{x.name}{x.note ? ` (${x.note})` : ""}</option>)}</select>
      <ul className="hidden max-h-[60vh] space-y-0.5 overflow-y-auto lg:block" aria-label={label}>{items.map((x) => (
        <li key={x.id}><button type="button" aria-current={x.id === value || undefined} onClick={() => onChange(x.id)} className={cn("flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-start text-sm", x.id === value ? "bg-primary/10 font-semibold text-primary" : "hover:bg-muted")}>
          <span className="truncate">{x.name}</span><span className={cn("flex-shrink-0 text-xs tabular-nums", x.warn ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>{x.note}</span></button></li>))}</ul>
    </>
  );
}

// --- 4. professeurs -------------------------------------------------------------------------

function NumberSelect({ id, label, value, from, to, none, onChange, hint }: { id: string; label: string; value: number | undefined; from: number; to: number; none?: string; onChange: (v: number | undefined) => void; hint?: ReactNode }) {
  return <Field id={id} label={label} hint={hint}><select id={id} className={selectCls} value={value || ""} onChange={(e) => onChange(Number(e.target.value) || undefined)}>{none && <option value="">{none}</option>}{Array.from({ length: to - from + 1 }, (_, i) => <option key={i} value={from + i}>{from + i}</option>)}</select></Field>;
}

function Teachers({ data, cfg }: Props) {
  const { L } = useT();
  const list = useMemo(() => {
    const h = new Map<string, number>();
    for (const c of data.classes) for (const r of c.rooms) if (r.teacher_id) h.set(r.teacher_id, (h.get(r.teacher_id) || 0) + teacherHours(cfg.loads[r.id]));
    return data.teachers.map((t) => ({ ...t, hours: h.get(t.id) || 0 }));
  }, [data.classes, data.teachers, cfg.loads]);
  const [id, setId] = useState("");
  const t = list.find((x) => x.id === id) || list[0];
  if (!t) return <Empty icon={Wand2}>{L("Aucun professeur pour le moment.", "لا يوجد أستاذ بعد.", "No teacher yet.")}</Empty>;
  const rule = cfg.teachers[t.id] || {};
  const set = (patch: (r: typeof rule) => typeof rule) => data.update((c) => ({ ...c, teachers: { ...c.teachers, [t.id]: patch(c.teachers[t.id] || {}) } }));
  return (
    <Panel title={L("Disponibilités des professeurs", "توفر الأساتذة", "Teacher availability")} hint={L("Le total compte deux fois les séances en demi-groupe.", "تحتسب حصص الأفواج مرتين في المجموع.", "Half-group lessons count twice in the total.")}>
      <div className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <Picker label={L("Professeur", "الأستاذ", "Teacher")} items={list.map((x) => ({ id: x.id, name: x.name, note: `${x.hours} ${L("h", "س", "h")}` }))} value={t.id} onChange={setId} />
        <div className="space-y-4">
          <div><p className="font-semibold">{t.name}</p><p className="text-sm text-muted-foreground">{[t.subjects.join(", "), `${t.hours} ${L("h par semaine", "س في الأسبوع", "h per week")}`].filter(Boolean).join(" · ")}</p></div>
          <SlotGrid cfg={cfg} label={L(`Disponibilités de ${t.name}`, `توفر ${t.name}`, `Availability of ${t.name}`)} modes={["", "off", "avoid"]}
            value={(k) => (cfg.grid.closed.includes(k) ? "closed" : rule.off?.includes(k) ? "off" : rule.avoid?.includes(k) ? "avoid" : "")}
            onChange={(keys, v) => set((r) => ({ ...r, off: setKeys(r.off, keys, v === "off"), avoid: setKeys(r.avoid, keys, v === "avoid") }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberSelect id="tt-tmax" label={L("Maximum d'heures par jour", "أقصى عدد ساعات في اليوم", "Maximum hours per day")} value={rule.maxDay} from={2} to={10} none={L(`Règle générale (${cfg.rules.teacherMaxDay} h)`, `القاعدة العامة (${cfg.rules.teacherMaxDay} س)`, `General rule (${cfg.rules.teacherMaxDay} h)`)} onChange={(v) => set((r) => ({ ...r, maxDay: v }))} />
            <NumberSelect id="tt-tfree" label={L("Demi-journées libres souhaitées", "أنصاف أيام فارغة مرغوبة", "Free half-days wanted")} value={rule.freeHalf} from={1} to={8} none={L("Aucune demande", "لا طلب", "No request")} onChange={(v) => set((r) => ({ ...r, freeHalf: v }))} hint={L("Respectées si possible, en plus des cases impossibles.", "تحترم إن أمكن، إضافة إلى الخانات غير الممكنة.", "Respected if possible, on top of impossible cells.")} />
          </div>
        </div>
      </div>
    </Panel>
  );
}

// --- 5. classes --------------------------------------------------------------------------------

function Classes({ data, cfg }: Props) {
  const { L } = useT();
  const [id, setId] = useState("");
  const c = data.classes.find((x) => x.id === id) || data.classes[0];
  if (!c) return <Empty icon={Wand2}>{L("Aucune classe pour le moment.", "لا يوجد قسم بعد.", "No class yet.")}</Empty>;
  const rule = cfg.classes[c.id] || {};
  const set = (patch: (r: typeof rule) => typeof rule) => data.update((k) => ({ ...k, classes: { ...k.classes, [c.id]: patch(k.classes[c.id] || {}) } }));
  return (
    <Panel title={L("Créneaux des classes", "فترات الأقسام", "Class slots")} hint={L("Facultatif : une demi-journée libre pour une classe, ou sa salle habituelle.", "اختياري: نصف يوم فارغ لقسم، أو قاعته المعتادة.", "Optional: a free half-day for a class, or its usual room.")}>
      <div className="grid gap-4 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <Picker label={L("Classe", "القسم", "Class")} items={data.classes.map((x) => ({ id: x.id, name: x.name, note: cfg.places.find((p) => p.id === cfg.classes[x.id]?.place)?.name }))} value={c.id} onChange={setId} />
        <div className="space-y-4">
          <SlotGrid cfg={cfg} label={c.name} modes={["", "off"]} value={(k) => (cfg.grid.closed.includes(k) ? "closed" : rule.off?.includes(k) ? "off" : "")} onChange={(keys, v) => set((r) => ({ ...r, off: setKeys(r.off, keys, v === "off") }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="tt-cplace" label={L("Salle habituelle", "القاعة المعتادة", "Usual room")}><select id="tt-cplace" className={selectCls} value={rule.place || ""} onChange={(e) => set((r) => ({ ...r, place: e.target.value || undefined }))}><option value="">{L("Aucune", "بدون", "None")}</option>{cfg.places.filter((p) => p.kind === "std").map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <NumberSelect id="tt-cmax" label={L("Maximum d'heures par jour", "أقصى عدد ساعات في اليوم", "Maximum hours per day")} value={rule.maxDay} from={3} to={12} none={L(`Règle générale (${cfg.rules.classMaxDay} h)`, `القاعدة العامة (${cfg.rules.classMaxDay} س)`, `General rule (${cfg.rules.classMaxDay} h)`)} onChange={(v) => set((r) => ({ ...r, maxDay: v }))} />
          </div>
        </div>
      </div>
    </Panel>
  );
}

// --- 6. règles ------------------------------------------------------------------------------------

function RulesStep({ data, cfg }: Props) {
  const { L } = useT();
  const set = (p: Partial<Rules>) => data.update((c) => ({ ...c, rules: { ...c.rules, ...p } }));
  const levels = [L("Ignorer", "تجاهل", "Ignore"), L("Si possible", "إن أمكن", "If possible"), L("Important", "مهم", "Important"), L("Très important", "مهم جدا", "Very important")];
  const rows: [keyof Rules, string, string][] = [
    ["classGaps", L("Pas de trou pour les élèves", "لا ساعات فارغة للتلاميذ", "No gaps for students"), L("Pas d'heure vide entre deux cours d'une même demi-journée", "لا ساعة فارغة بين حصتين في نفس نصف اليوم", "No empty hour between two lessons in a half-day")],
    ["teacherGaps", L("Peu de trous pour les professeurs", "تقليل الساعات الفارغة للأساتذة", "Few gaps for teachers"), L("Les cours d'un professeur se suivent", "تتوالى حصص الأستاذ", "A teacher's lessons follow each other")],
    ["spread", L("Une matière une seule fois par jour", "المادة مرة واحدة في اليوم", "A subject once a day"), L("Les séances d'une matière sont réparties sur la semaine", "توزع حصص المادة على الأسبوع", "A subject's lessons are spread over the week")],
    ["morning", L("Matières cochées « Matin »", "المواد المحددة «صباحا»", "Subjects ticked “Morning”"), L("Placées avant la pause de midi", "توضع قبل استراحة الزوال", "Placed before the midday break")],
    ["balance", L("Journées équilibrées", "أيام متوازنة", "Balanced days"), L("Pas de journée très chargée à côté d'une journée vide", "لا يوم مثقل بجانب يوم فارغ", "No very heavy day next to an empty one")],
    ["lonely", L("Pas de déplacement pour une seule heure", "لا تنقل من أجل ساعة واحدة", "No trip for a single hour"), L("Au moins deux heures dans une demi-journée", "ساعتان على الأقل في نصف اليوم", "At least two hours in a half-day")],
  ];
  return (
    <Panel title={L("Règles de qualité", "قواعد الجودة", "Quality rules")} hint={L("Un professeur, une classe ou une salle n'a jamais deux séances en même temps : cette règle est toujours respectée.", "لا يكون للأستاذ أو القسم أو القاعة حصتان في نفس الوقت: هذه القاعدة محترمة دائما.", "A teacher, class or room never has two lessons at once: this rule always holds.")}>
      <ul className="divide-y">{rows.map(([k, name, hint]) => (
        <li key={k} className="flex flex-col gap-2 py-3 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="text-sm font-medium">{name}</p><p className="text-xs text-muted-foreground">{hint}</p></div>
          <select className={cn(small, "sm:w-44")} aria-label={name} value={cfg.rules[k]} onChange={(e) => set({ [k]: Number(e.target.value) as Level })}>{levels.map((x, i) => <option key={i} value={i}>{x}</option>)}</select>
        </li>))}</ul>
      <div className="mt-2 grid gap-4 border-t pt-4 sm:grid-cols-2">
        <NumberSelect id="tt-rt" label={L("Maximum par jour pour un professeur", "أقصى عدد ساعات يوميا للأستاذ", "Daily maximum for a teacher")} value={cfg.rules.teacherMaxDay} from={2} to={10} onChange={(v) => v && set({ teacherMaxDay: v })} />
        <NumberSelect id="tt-rc" label={L("Maximum par jour pour une classe", "أقصى عدد ساعات يوميا للقسم", "Daily maximum for a class")} value={cfg.rules.classMaxDay} from={3} to={12} onChange={(v) => v && set({ classMaxDay: v })} />
      </div>
    </Panel>
  );
}
