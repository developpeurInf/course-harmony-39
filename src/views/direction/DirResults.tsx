import { useState } from "react";
import { BarChart3, Download } from "lucide-react";
import { Link, useSearchParams } from "@/lib/router";
import { useAccess } from "@/contexts/AccessContext";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { LazyChart } from "@/components/charts/LazyChart";
import { PageTitle, useT } from "@/views/admin/adminShared";
import { downloadCsv, Empty, Loadable, mark, Panel, selectCls, useRpc, VBars } from "./dirShared";
import type { DirClasses } from "./DirClasses";
import type { DirTeacher } from "./DirTeachers";

function StudentList({ rows, empty, link }: { rows: any[]; empty: string; link: boolean }) {
  const { lang } = useT();
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ol className="divide-y text-sm">
      {rows.map((s) => (
        <li key={s.id} className="flex items-center justify-between gap-3 py-2">
          <span className="min-w-0">{link ? <Link to={`/direction/students/${s.id}`} className="block truncate font-medium hover:text-primary">{s.name}</Link> : <span className="block truncate font-medium">{s.name}</span>}<bdi className="text-xs text-muted-foreground">{s.class}</bdi></span>
          <b className="tabular-nums">{mark(s.average, lang)}</b>
        </li>
      ))}
    </ol>
  );
}

export default function DirResults() {
  const { L, lang } = useT();
  const { dirCan } = useAccess();
  const params = useSearchParams();
  const [cls, setCls] = useState(params.get("class") || "");
  const [teacher, setTeacher] = useState("");
  const teachers = useRpc<DirTeacher[]>("dir_teachers", {}, dirCan("dir.teachers.view"));
  const classes = useRpc<DirClasses>("dir_classes", {}, dirCan("dir.classes.view"));
  const q = useRpc<any>("dir_results", { p_class: cls || null, p_teacher: teacher || null });
  const d = q.data;
  const monthLabel = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString(lang === "ar" ? "ar-MA" : lang === "en" ? "en-GB" : "fr-FR", { month: "short", year: "2-digit" });
  const exportCsv = () => downloadCsv(L("resultats", "النتائج", "results"), [L("Classe", "القسم", "Class"), L("Matière", "المادة", "Subject"), L("Professeur", "الأستاذ", "Teacher"), L("Moyenne /20", "المعدل /20", "Average /20"), L("Réussite %", "النجاح %", "Pass %"), L("Élèves notés", "التلاميذ", "Students"), L("Notes", "النقط", "Marks")],
    d.rooms.map((r: any) => [r.class || r.name, r.subject, r.teacher, mark(r.average, lang), r.success, r.students, r.marks]));

  return (
    <div>
      <PageTitle title={L("Résultats", "النتائج", "Results")} subtitle={L("Quiz et examens passés en ligne, ramenés sur 20 (dernière tentative).", "الاختبارات والامتحانات عبر الإنترنت على 20 (آخر محاولة).", "Online quizzes and exams, out of 20 (last attempt).")}
        actions={d?.marks > 0 && <Button variant="outline" className="gap-1.5" onClick={exportCsv}><Download className="h-4 w-4" />CSV</Button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        {classes.data && <select value={cls} onChange={(e) => setCls(e.target.value)} className={`${selectCls} !w-auto`} aria-label={L("Classe", "القسم", "Class")}><option value="">{L("Toutes les classes", "كل الأقسام", "All classes")}</option>{classes.data.classes.filter((c) => !c.archived).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
        {teachers.data && <select value={teacher} onChange={(e) => setTeacher(e.target.value)} className={`${selectCls} !w-auto`} aria-label={L("Professeur", "الأستاذ", "Teacher")}><option value="">{L("Tous les professeurs", "كل الأساتذة", "All teachers")}</option>{teachers.data.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
      </div>
      <Loadable q={q}>
        {d && (d.marks === 0 ? <Empty icon={BarChart3}>{L("Aucune note pour ce choix.", "لا نقط لهذا الاختيار.", "No marks for this selection.")}</Empty> : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard icon={null} label={L("Moyenne", "المعدل", "Average")} value={`${mark(d.average, lang)} / 20`} />
              <StatCard icon={null} label={L("Élèves à 10 ou plus", "تلاميذ بمعدل 10 فأكثر", "Students at 10 or above")} value={`${d.success ?? 0} %`} progress={Number(d.success) || 0} />
              <StatCard icon={null} label={L("Élèves notés", "التلاميذ المنقطون", "Students with marks")} value={d.students} />
              <StatCard icon={null} label={L("Notes", "النقط", "Marks")} value={d.marks} />
            </div>
            <div className="grid gap-5 lg:grid-cols-2">
              <Panel title={L("Répartition des moyennes", "توزيع المعدلات", "Spread of averages")} hint={L("Nombre d'élèves par tranche", "عدد التلاميذ حسب الفئة", "Number of students per range")}>
                <VBars showValues height={140} format={String} rows={(d.distribution || []).map((n: number, i: number) => ({ key: String(i), label: `${i * 4}–${i * 4 + 4}`, value: n }))} />
              </Panel>
              <Panel title={L("Évolution de la moyenne", "تطور المعدل", "Average over time")} hint={L("Par mois, sur 20", "حسب الشهر، على 20", "Per month, out of 20")}>
                {d.trend.length < 2 ? <p className="text-sm text-muted-foreground">{L("Il faut des notes sur au moins deux mois.", "يلزم توفر نقط لشهرين على الأقل.", "Marks over at least two months are needed.")}</p> : (
                  <div className="h-[180px]" dir="ltr"><LazyChart>{(R) => (
                    <R.ResponsiveContainer width="100%" height="100%">
                      <R.LineChart data={d.trend.map((x: any) => ({ ...x, average: Number(x.average), label: monthLabel(x.month) }))} margin={{ top: 8, right: 12, bottom: 0, left: -22 }}>
                        <R.CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                        <R.XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                        <R.YAxis domain={[0, 20]} ticks={[0, 5, 10, 15, 20]} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                        <R.Tooltip formatter={(v: any) => [`${mark(v, lang)} / 20`, L("Moyenne", "المعدل", "Average")]} contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 6, fontSize: 12, color: "hsl(var(--popover-foreground))" }} />
                        <R.Line type="monotone" dataKey="average" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />
                      </R.LineChart>
                    </R.ResponsiveContainer>
                  )}</LazyChart></div>
                )}
              </Panel>
              <Panel title={L("Meilleurs résultats", "أفضل النتائج", "Top results")}><StudentList rows={d.top.filter((s: any) => Number(s.average) >= 10)} empty="—" link={dirCan("dir.students.view")} /></Panel>
              <Panel title={L("Élèves à soutenir", "تلاميذ في حاجة للدعم", "Students needing support")} hint={L("Moyenne sous 10", "معدل أقل من 10", "Average under 10")}><StudentList rows={d.support} empty={L("Aucun élève sous 10.", "لا تلميذ تحت 10.", "No student under 10.")} link={dirCan("dir.students.view")} /></Panel>
            </div>
            <Panel title={L("Par classe et matière", "حسب القسم والمادة", "By class and subject")}>
              <div className="-m-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b bg-muted/50 text-xs text-muted-foreground"><tr>
                    <th className="px-4 py-2 text-start font-medium">{L("Classe", "القسم", "Class")}</th><th className="px-4 py-2 text-start font-medium">{L("Professeur", "الأستاذ", "Teacher")}</th>
                    <th className="px-4 py-2 text-end font-medium">{L("Moyenne", "المعدل", "Average")}</th><th className="px-4 py-2 text-end font-medium">{L("Réussite", "النجاح", "Pass rate")}</th><th className="px-4 py-2 text-end font-medium">{L("Notes", "النقط", "Marks")}</th>
                  </tr></thead>
                  <tbody className="divide-y">{d.rooms.map((r: any) => <tr key={r.id}><td className="px-4 py-2 font-medium">{r.name}</td><td className="px-4 py-2">{r.teacher}</td><td className="px-4 py-2 text-end tabular-nums">{mark(r.average, lang)}</td><td className="px-4 py-2 text-end tabular-nums">{r.success === null ? "—" : `${r.success} %`}</td><td className="px-4 py-2 text-end tabular-nums">{r.marks}</td></tr>)}</tbody>
                </table>
              </div>
            </Panel>
          </div>
        ))}
      </Loadable>
    </div>
  );
}
