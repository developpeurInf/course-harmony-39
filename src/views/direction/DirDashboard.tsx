import { AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
import { Link, useNavigate } from "@/lib/router";
import { useAuth } from "@/contexts/AuthContext";
import { useAccess } from "@/contexts/AccessContext";
import { StatCard } from "@/components/ui/stat-card";
import { fmtDate, PageTitle, StatusBadge, useT } from "@/views/admin/adminShared";
import { HBars, Loadable, mark, Panel, useRpc, VBars } from "./dirShared";
import { KindBadge } from "./DirContents";

/** Vue d'ensemble : chiffres, points à régler, activité des élèves et des professeurs */
export default function DirDashboard() {
  const { L, lang } = useT();
  const { user } = useAuth();
  const { dirCan } = useAccess();
  const navigate = useNavigate();
  const q = useRpc<any>("dir_dashboard");
  const d = q.data;

  const quota = (used: number, max: number | null) => (max ? { hint: L(`sur ${max} autorisés`, `من أصل ${max}`, `of ${max} allowed`), progress: (used / max) * 100 } : {});
  const todo: { text: string; to: string }[] = [];
  if (d) {
    const n = (v: number, fr: string, ar: string, en: string, to: string) => v > 0 && todo.push({ text: L(fr, ar, en), to });
    n(d.classes_without_teacher?.length || 0, `${d.classes_without_teacher?.length} classe(s) sans professeur : ${(d.classes_without_teacher || []).slice(0, 4).map((c: any) => c.name).join(", ")}`,
      `${d.classes_without_teacher?.length} قسم بدون أستاذ`, `${d.classes_without_teacher?.length} class(es) without a teacher`, "/direction/classes");
    n(d.rooms_to_reassign, `${d.rooms_to_reassign} classe(s) d'un professeur retiré à réaffecter`, `${d.rooms_to_reassign} قسم لأستاذ محذوف يجب إسناده`, `${d.rooms_to_reassign} class(es) of a removed teacher to reassign`, "/direction/classes");
    n(d.students_without_class, `${d.students_without_class} élève(s) sans classe`, `${d.students_without_class} تلميذ بدون قسم`, `${d.students_without_class} student(s) without a class`, "/direction/students?class=none");
    n(d.students_never_connected, `${d.students_never_connected} élève(s) ne se sont jamais connectés`, `${d.students_never_connected} تلميذ لم يتصلوا قط`, `${d.students_never_connected} student(s) never logged in`, "/direction/students?state=never");
    const idle = (d.teachers || []).filter((t: any) => t.rooms > 0 && (!t.last_sign_in_at || Date.now() - new Date(t.last_sign_in_at).getTime() > 14 * 864e5));
    n(idle.length, `${idle.length} professeur(s) sans connexion depuis 14 jours : ${idle.slice(0, 3).map((t: any) => t.name).join(", ")}`,
      `${idle.length} أستاذ بدون اتصال منذ 14 يوما`, `${idle.length} teacher(s) inactive for 14 days`, "/direction/teachers");
  }
  const empty = d && d.used.teachers === 0 && d.used.classes === 0;

  return (
    <div>
      <PageTitle
        title={L(`Bonjour ${user?.name || ""}`, `مرحبا ${user?.name || ""}`, `Hello ${user?.name || ""}`)}
        subtitle={d ? [d.name, d.school_year].filter(Boolean).join(" · ") : undefined}
        actions={d && <span className="inline-flex items-center gap-2 text-xs text-muted-foreground"><StatusBadge status={d.status} />{d.ends_at && L(`jusqu'au ${fmtDate(d.ends_at, lang)}`, `إلى غاية ${fmtDate(d.ends_at, lang)}`, `until ${fmtDate(d.ends_at, lang)}`)}</span>}
      />
      <Loadable q={q} className="h-96">
        {d && (
          <div className="space-y-5">
            {empty && (
              <Panel title={L("Pour commencer", "للبدء", "Getting started")}>
                <ol className="space-y-2 text-sm">
                  {[
                    ["dir.settings.manage", "/direction/settings", L("Choisir le nom, le logo et la couleur de l'établissement", "اختيار اسم المؤسسة وشعارها ولونها", "Choose the school's name, logo and colour")],
                    ["dir.teachers.manage", "/direction/teachers", L("Créer les comptes des professeurs", "إنشاء حسابات الأساتذة", "Create the teachers' accounts")],
                    ["dir.classes.manage", "/direction/classes", L("Créer les classes et y affecter les professeurs", "إنشاء الأقسام وإسناد الأساتذة", "Create the classes and assign teachers")],
                    ["dir.students.manage", "/direction/students", L("Inscrire les élèves, un par un ou depuis Excel", "تسجيل التلاميذ واحدا واحدا أو من Excel", "Enrol students, one by one or from Excel")],
                  ].filter(([k]) => dirCan(k as any)).map(([, to, text], i) => (
                    <li key={to}><Link to={to} className="flex items-center gap-3 rounded-md border px-3 py-2.5 hover:bg-muted/50">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{i + 1}</span>
                      <span className="flex-1">{text}</span><ArrowRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
                    </Link></li>
                  ))}
                </ol>
              </Panel>
            )}

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard icon={null} label={L("Professeurs", "الأساتذة", "Teachers")} value={d.used.teachers} {...quota(d.used.teachers, d.limits.teachers)} />
              <StatCard icon={null} label={L("Classes", "الأقسام", "Classes")} value={d.used.classes} {...quota(d.used.classes, d.limits.classes)} />
              <StatCard icon={null} label={L("Élèves inscrits", "التلاميذ المسجلون", "Enrolled students")} value={d.used.students} {...quota(d.used.students, d.limits.students)} />
              {d.active_students !== undefined && <StatCard icon={null} label={L("Élèves actifs (7 jours)", "التلاميذ النشطون (7 أيام)", "Active students (7 days)")} value={d.active_students}
                hint={d.used.students ? `${Math.round((d.active_students / d.used.students) * 100)} %` : undefined} />}
              <StatCard icon={null} label={L("Cours", "الدروس", "Courses")} value={d.counts?.courses ?? 0} />
              <StatCard icon={null} label={L("Exercices", "التمارين", "Exercises")} value={d.counts?.exercises ?? 0} />
              <StatCard icon={null} label={L("Quiz et examens", "الاختبارات والامتحانات", "Quizzes & exams")} value={d.counts?.quizzes ?? 0} />
              {d.average !== undefined
                ? <StatCard icon={null} label={L("Moyenne générale", "المعدل العام", "Overall average")} value={d.average === null ? "—" : `${mark(d.average, lang)} / 20`} />
                : <StatCard icon={null} label={L("Devoirs et exemples", "الفروض والنماذج", "Homework & samples")} value={d.counts?.documents ?? 0} />}
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <Panel title={L("À régler", "للمعالجة", "Needs attention")}>
                {todo.length === 0 ? (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground"><CheckCircle2 className="h-4 w-4 text-emerald-600" />{L("Rien à signaler.", "لا شيء للإشارة إليه.", "Nothing to report.")}</p>
                ) : (
                  <ul className="space-y-1.5">
                    {todo.map((t) => (
                      <li key={t.text}><Link to={t.to} className="flex items-start gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/60">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" /><span className="flex-1">{t.text}</span><ArrowRight className="mt-0.5 h-4 w-4 text-muted-foreground rtl:rotate-180" />
                      </Link></li>
                    ))}
                  </ul>
                )}
                {d.absences_week && (
                  <Link to="/direction/attendance" className="mt-3 block border-t pt-3 text-sm text-muted-foreground hover:text-foreground">
                    {L(`Cette semaine : ${d.absences_week.absent} absence(s) et ${d.absences_week.late} retard(s).`, `هذا الأسبوع: ${d.absences_week.absent} غياب و${d.absences_week.late} تأخر.`, `This week: ${d.absences_week.absent} absence(s) and ${d.absences_week.late} late arrival(s).`)}
                  </Link>
                )}
              </Panel>

              {d.activity && (
                <Panel title={L("Élèves connectés par jour", "التلاميذ المتصلون يوميا", "Students online per day")} hint={L("14 derniers jours", "آخر 14 يوما", "Last 14 days")}>
                  <VBars rows={d.activity.map((a: any) => ({ key: a.day, label: `${a.day.slice(8, 10)}/${a.day.slice(5, 7)}`, value: a.students }))} labelEvery={2} format={(n) => String(n)} />
                </Panel>
              )}

              {d.class_averages?.length > 0 && (
                <Panel title={L("Moyenne par classe", "المعدل حسب القسم", "Average per class")} hint={L("Quiz et examens en ligne, sur 20", "الاختبارات والامتحانات عبر الإنترنت، على 20", "Online quizzes and exams, out of 20")}>
                  <HBars max={20} format={(n) => mark(n, lang)} rows={d.class_averages.map((c: any) => ({ key: c.id, label: c.name, value: Number(c.average), hint: L(`${c.marks} notes`, `${c.marks} نقطة`, `${c.marks} marks`), onClick: () => navigate(`/direction/results?class=${c.id}`) }))} />
                </Panel>
              )}

              {d.teachers?.length > 0 && (
                <Panel title={L("Activité des professeurs", "نشاط الأساتذة", "Teacher activity")} hint={L("Contenus ajoutés sur 30 jours", "المحتويات المضافة خلال 30 يوما", "Items added over 30 days")}>
                  <HBars max={Math.max(...d.teachers.map((t: any) => t.recent), 1)} format={(n) => String(n)} rows={d.teachers.slice(0, 8).map((t: any) => ({
                    key: t.id, label: t.name, value: t.recent, onClick: () => navigate(`/direction/teachers/${t.id}`),
                    hint: t.last_sign_in_at ? L(`Dernière connexion : ${fmtDate(t.last_sign_in_at, lang)}`, `آخر دخول: ${fmtDate(t.last_sign_in_at, lang)}`, `Last login: ${fmtDate(t.last_sign_in_at, lang)}`) : L("Jamais connecté", "لم يتصل قط", "Never logged in"),
                  }))} />
                </Panel>
              )}
            </div>

            {d.recent?.length > 0 && (
              <Panel title={L("Derniers contenus publiés", "آخر المحتويات", "Latest content")} actions={<Link to="/direction/contents" className="text-xs font-semibold text-primary">{L("Tout voir", "عرض الكل", "See all")}</Link>}>
                <ul className="divide-y">
                  {d.recent.map((r: any) => (
                    <li key={r.kind + r.id}><Link to={`/direction/contents?open=${r.kind}:${r.id}`} className="flex items-center gap-3 py-2.5 text-sm hover:text-primary">
                      <KindBadge kind={r.kind} />
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.title}</span><span className="block truncate text-xs text-muted-foreground">{r.teacher} · {r.room}</span></span>
                      <span className="text-xs text-muted-foreground">{fmtDate(r.created_at, lang)}</span>
                    </Link></li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>
        )}
      </Loadable>
    </div>
  );
}
