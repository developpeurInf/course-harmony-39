import { useState } from "react";
import { CalendarCheck, Download } from "lucide-react";
import { Link } from "@/lib/router";
import { useAccess } from "@/contexts/AccessContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { fmtDate, localDateStr, PageTitle, useT } from "@/views/admin/adminShared";
import { downloadCsv, Empty, HBars, Loadable, Panel, selectCls, useRpc, VBars } from "./dirShared";
import type { DirClasses } from "./DirClasses";

const STATUS: Record<string, { label: [string, string, string]; cls: string }> = {
  absent: { label: ["Absent", "غائب", "Absent"], cls: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300" },
  late: { label: ["Retard", "متأخر", "Late"], cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300" },
  excused: { label: ["Excusé", "مبرر", "Excused"], cls: "bg-muted text-foreground" },
};
export function AttendanceStatus({ status }: { status: string }) {
  const { L } = useT();
  const s = STATUS[status];
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${s?.cls || "bg-muted"}`}>{s ? L(...s.label) : status}</span>;
}

const ago = (days: number) => { const d = new Date(); d.setDate(d.getDate() - days); return localDateStr(d); };

export default function DirAttendance() {
  const { L, lang } = useT();
  const { dirCan } = useAccess();
  const [from, setFrom] = useState(() => ago(29));
  const [to, setTo] = useState(() => ago(0));
  const [cls, setCls] = useState("");
  const classes = useRpc<DirClasses>("dir_classes", {}, dirCan("dir.classes.view"));
  const q = useRpc<any>("dir_attendance", { p_from: from || ago(29), p_to: to || ago(0), p_class: cls || null });
  const d = q.data;
  const pct = (n: number) => (d?.total ? `${((n / d.total) * 100).toLocaleString(lang === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: 1 })} %` : "—");
  const students = dirCan("dir.students.view");
  const exportCsv = () => downloadCsv(L("absences", "الغياب", "absences"), [L("Date", "التاريخ", "Date"), L("Élève", "التلميذ", "Student"), L("Classe", "القسم", "Class"), L("Matière", "المادة", "Subject"), L("Professeur", "الأستاذ", "Teacher"), L("Séance", "الحصة", "Session"), L("Statut", "الحالة", "Status"), L("Remarque", "ملاحظة", "Note")],
    d.rows.map((r: any) => [r.date, r.name, r.class, r.subject, r.teacher, r.slot, STATUS[r.status] ? L(...STATUS[r.status].label) : r.status, r.note]));

  return (
    <div>
      <PageTitle title={L("Absences", "الغياب", "Absences")} subtitle={L("D'après les appels faits par les professeurs.", "حسب المناداة التي يقوم بها الأساتذة.", "From the roll calls taken by teachers.")}
        actions={d?.rows.length > 0 && <Button variant="outline" className="gap-1.5" onClick={exportCsv}><Download className="h-4 w-4" />CSV</Button>} />
      <div className="mb-4 flex flex-wrap items-end gap-2">
        {[[6, L("7 jours", "7 أيام", "7 days")], [29, L("30 jours", "30 يوما", "30 days")], [89, L("90 jours", "90 يوما", "90 days")]].map(([n, label]) => <Button key={n} size="sm" variant={from === ago(Number(n)) && to === ago(0) ? "default" : "outline"} onClick={() => { setFrom(ago(Number(n))); setTo(ago(0)); }}>{label}</Button>)}
        <Input type="date" className="w-auto" value={from} max={to} onChange={(e) => setFrom(e.target.value)} aria-label={L("Du", "من", "From")} />
        <Input type="date" className="w-auto" value={to} min={from} onChange={(e) => setTo(e.target.value)} aria-label={L("Au", "إلى", "To")} />
        {classes.data && <select value={cls} onChange={(e) => setCls(e.target.value)} className={`${selectCls} !w-auto`} aria-label={L("Classe", "القسم", "Class")}><option value="">{L("Toutes les classes", "كل الأقسام", "All classes")}</option>{classes.data.classes.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
      </div>
      <Loadable q={q}>
        {d && (d.total === 0 ? <Empty icon={CalendarCheck}>{L("Aucun appel sur cette période.", "لا توجد مناداة في هذه الفترة.", "No roll call in this period.")}</Empty> : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard icon={null} label={L("Absences", "الغياب", "Absences")} value={d.absent} hint={pct(d.absent)} />
              <StatCard icon={null} label={L("Retards", "التأخر", "Late arrivals")} value={d.late} hint={pct(d.late)} />
              <StatCard icon={null} label={L("Absences excusées", "الغياب المبرر", "Excused")} value={d.excused} hint={pct(d.excused)} />
              <StatCard icon={null} label={L("Présences pointées", "عدد التسجيلات", "Entries recorded")} value={d.total} />
            </div>
            <div className="grid gap-5 lg:grid-cols-2">
              <Panel title={L("Absences par jour d'appel", "الغياب حسب يوم المناداة", "Absences per roll-call day")}><VBars format={String} labelEvery={Math.ceil(d.days.length / 8)} rows={d.days.map((x: any) => ({ key: x.day, label: `${x.day.slice(8, 10)}/${x.day.slice(5, 7)}`, value: x.absent }))} /></Panel>
              <Panel title={L("Absences par classe", "الغياب حسب القسم", "Absences per class")}><HBars max={Math.max(1, ...d.classes.map((c: any) => c.absent))} format={String} rows={d.classes.map((c: any) => ({ key: c.class, label: c.class, value: c.absent, hint: L(`${c.late} retard(s), ${c.total} présences pointées`, `${c.late} تأخر، ${c.total} تسجيل`, `${c.late} late, ${c.total} entries`) }))} /></Panel>
              <Panel title={L("Élèves les plus absents", "التلاميذ الأكثر غيابا", "Most absent students")}>
                {d.students.length ? <ul className="max-h-80 divide-y overflow-auto text-sm">{d.students.map((s: any) => <li key={s.id + s.class} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0">{students ? <Link to={`/direction/students/${s.id}`} className="block truncate font-medium hover:text-primary">{s.name}</Link> : <span className="block truncate font-medium">{s.name}</span>}<span className="text-xs text-muted-foreground">{s.class}</span></span><span className="whitespace-nowrap tabular-nums">{L(`${s.absent} abs. · ${s.late} ret.`, `${s.absent} غياب · ${s.late} تأخر`, `${s.absent} abs. · ${s.late} late`)}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">{L("Aucune absence.", "لا غياب.", "No absence.")}</p>}
              </Panel>
              <Panel title={L("Détail", "التفاصيل", "Details")}>
                {d.rows.length ? <ul className="max-h-80 divide-y overflow-auto text-sm">{d.rows.map((r: any, i: number) => <li key={i} className="flex items-center gap-3 py-2"><AttendanceStatus status={r.status} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.name}</span><span className="block truncate text-xs text-muted-foreground">{r.class} · {r.subject} · {fmtDate(r.date, lang)}{r.note ? ` · ${r.note}` : ""}</span></span></li>)}</ul> : <p className="text-sm text-muted-foreground">{L("Aucune absence.", "لا غياب.", "No absence.")}</p>}
              </Panel>
            </div>
          </div>
        ))}
      </Loadable>
    </div>
  );
}
