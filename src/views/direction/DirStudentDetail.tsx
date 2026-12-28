import { useState } from "react";
import { ArrowLeft, GraduationCap, KeyRound, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Link, useParams } from "@/lib/router";
import { useAccess } from "@/contexts/AccessContext";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { establishmentInvoke } from "@/lib/establishment";
import { useConfirm } from "@/views/admin/ConfirmDialog";
import { db, fmtDate, PageTitle, useT } from "@/views/admin/adminShared";
import { type Credential, CredentialsDialog, Empty, HBars, Loadable, mark, Panel, useRpc } from "./dirShared";
import { AttendanceStatus } from "./DirAttendance";

/** Dossier d'un élève : activité, résultats par matière, exercices rendus et absences */
export default function DirStudentDetail() {
  const { id = "" } = useParams<{ id: string }>();
  const { L, lang, rtl } = useT();
  const { dirCan } = useAccess();
  const q = useRpc<any>("dir_student_detail", { p_student: id });
  const { ask, dialog } = useConfirm();
  const [creds, setCreds] = useState<Credential[] | null>(null);
  const s = q.data;
  const manage = dirCan("dir.students.manage");
  const averages = (s?.subjects || []) as { subject: string; teacher: string; average: number; marks: number }[];
  const overall = averages.length ? averages.reduce((a, x) => a + Number(x.average) * x.marks, 0) / averages.reduce((a, x) => a + x.marks, 0) : null;

  return (
    <div>
      <Link to="/direction/students" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className={`h-4 w-4 ${rtl ? "rotate-180" : ""}`} />{L("Élèves", "التلاميذ", "Students")}</Link>
      <Loadable q={q}>
        {!s?.id ? <Empty icon={GraduationCap}>{L("Élève introuvable.", "التلميذ غير موجود.", "Student not found.")}</Empty> : (
          <div className="space-y-5">
            <PageTitle title={s.name} subtitle={[s.class, s.username].filter(Boolean).join(" · ")} actions={manage && <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => ask({
                title: L("Modifier le nom", "تعديل الاسم", "Edit name"), confirmLabel: L("Enregistrer", "حفظ", "Save"), input: { label: L("Nom complet", "الاسم الكامل", "Full name"), defaultValue: s.name, required: true },
                onConfirm: async (name) => { const { error } = await db.rpc("dir_update_student", { p_student: id, p_name: name }); if (error) { toast.error(error.message); return false; } await q.reload(); },
              })}><Pencil className="h-4 w-4" />{L("Nom", "الاسم", "Name")}</Button>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => ask({
                title: L("Créer un nouveau mot de passe ?", "إنشاء كلمة مرور جديدة؟", "Create a new password?"), confirmLabel: L("Créer", "إنشاء", "Create"),
                onConfirm: async () => { const { data, error } = await establishmentInvoke("reset_student_passwords", { student_ids: [id] }); if (error || !data.reset?.length) { toast.error(error || data.errors?.[0]?.error || ""); return false; } setCreds([{ name: s.name, login: s.username || "", password: data.reset[0].password }]); },
              })}><KeyRound className="h-4 w-4" />{L("Mot de passe", "كلمة المرور", "Password")}</Button>
            </div>} />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {s.subjects && <StatCard icon={null} label={L("Moyenne générale", "المعدل العام", "Overall average")} value={overall === null ? "—" : `${mark(overall, lang)} / 20`} />}
              {s.absences && <StatCard icon={null} label={L("Absences et retards", "الغياب والتأخر", "Absences & late")} value={s.absences.length} />}
              <StatCard icon={null} label={L("Connexions (30 jours)", "عدد مرات الدخول (30 يوما)", "Sessions (30 days)")} value={s.sessions_30d} hint={L(`${s.minutes_30d} min`, `${s.minutes_30d} دقيقة`, `${s.minutes_30d} min`)} />
              <StatCard icon={null} label={L("Dernière connexion", "آخر دخول", "Last login")} value={<span className="text-base">{s.last_sign_in_at ? fmtDate(s.last_sign_in_at, lang) : L("Jamais", "أبدا", "Never")}</span>} />
            </div>
            {s.subjects && (
              <div className="grid gap-5 lg:grid-cols-2">
                <Panel title={L("Moyenne par matière", "المعدل حسب المادة", "Average per subject")} hint={L("Quiz et examens en ligne, sur 20", "الاختبارات والامتحانات عبر الإنترنت، على 20", "Online quizzes and exams, out of 20")}>
                  {averages.length ? <HBars max={20} format={(n) => mark(n, lang)} rows={averages.map((x, i) => ({ key: String(i), label: x.subject, value: Number(x.average), hint: `${x.teacher} · ${L(`${x.marks} notes`, `${x.marks} نقطة`, `${x.marks} marks`)}` }))} /> : <p className="text-sm text-muted-foreground">{L("Aucune note pour le moment.", "لا نقط بعد.", "No marks yet.")}</p>}
                </Panel>
                <Panel title={L("Dernières notes", "آخر النقط", "Latest marks")}>
                  {s.marks.length ? <ul className="max-h-72 divide-y overflow-auto text-sm">{s.marks.map((m: any, i: number) => (
                    <li key={i} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0"><span className="block truncate">{m.title}</span><span className="text-xs text-muted-foreground">{m.subject} · {fmtDate(m.at, lang)}</span></span><b className="tabular-nums">{mark(m.mark, lang)}</b></li>
                  ))}</ul> : <p className="text-sm text-muted-foreground">{L("Aucune note pour le moment.", "لا نقط بعد.", "No marks yet.")}</p>}
                </Panel>
                <Panel title={L("Exercices rendus", "التمارين المسلمة", "Submitted exercises")}>
                  {s.exercises.length ? <ul className="max-h-72 divide-y overflow-auto text-sm">{s.exercises.map((x: any, i: number) => (
                    <li key={i} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0"><span className="block truncate">{x.title}</span><span className="text-xs text-muted-foreground">{fmtDate(x.at, lang)}{x.late ? ` · ${L("en retard", "متأخر", "late")}` : ""}</span></span><span className="whitespace-nowrap tabular-nums">{x.grade !== null ? `${x.grade}/${x.max ?? 20}` : L("À corriger", "للتصحيح", "To grade")}</span></li>
                  ))}</ul> : <p className="text-sm text-muted-foreground">{L("Aucun exercice rendu.", "لا تمارين مسلمة.", "No submitted exercise.")}</p>}
                </Panel>
              </div>
            )}
            {s.absences && (
              <Panel title={L("Absences et retards", "الغياب والتأخر", "Absences & late arrivals")}>
                {s.absences.length ? <ul className="divide-y text-sm">{s.absences.map((a: any, i: number) => (
                  <li key={i} className="flex flex-wrap items-center gap-3 py-2"><AttendanceStatus status={a.status} /><span>{fmtDate(a.date, lang)}{a.slot ? ` · ${a.slot}` : ""}</span><span className="text-muted-foreground">{a.subject}</span>{a.note && <span className="text-xs text-muted-foreground">{a.note}</span>}</li>
                ))}</ul> : <p className="text-sm text-muted-foreground">{L("Aucune absence.", "لا غياب.", "No absence.")}</p>}
              </Panel>
            )}
          </div>
        )}
      </Loadable>
      <CredentialsDialog items={creds} onClose={() => setCreds(null)} />
      {dialog}
    </div>
  );
}
