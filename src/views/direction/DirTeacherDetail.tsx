import { useState } from "react";
import { ArrowLeft, BookOpen, KeyRound, Pencil, RotateCcw, ShieldOff, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate, useParams } from "@/lib/router";
import { useAccess } from "@/contexts/AccessContext";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { FeaturePicker } from "@/components/establishment/Pickers";
import { establishmentInvoke } from "@/lib/establishment";
import { useConfirm } from "@/views/admin/ConfirmDialog";
import { db, fmtDate, PageTitle, useT } from "@/views/admin/adminShared";
import { type Credential, CredentialsDialog, Empty, FormDialog, Loadable, Panel, TextField, useRpc } from "./dirShared";
import { type DirTeacher, MemberStatus, SubjectInput } from "./DirTeachers";

function Permissions({ id, editable }: { id: string; editable: boolean }) {
  const { L } = useT();
  const q = useRpc<{ available: string[]; denied: string[]; locked: Record<string, string> }>("dir_teacher_permissions", { p_teacher: id });
  const [draft, setDraft] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const saved = q.data ? q.data.available.filter((k) => !q.data!.denied.includes(k)) : [];
  const value = draft ?? saved;
  const changed = !!draft && (draft.length !== saved.length || draft.some((k) => !saved.includes(k)));
  const save = async () => {
    setBusy(true);
    const { error } = await db.rpc("dir_set_teacher_permissions", { p_teachers: [id], p_denied: q.data!.available.filter((k) => !value.includes(k)) });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Habilitations enregistrées", "تم حفظ الصلاحيات", "Permissions saved"));
    await q.reload();
    setDraft(null);
  };
  return (
    <Panel title={L("Habilitations", "الصلاحيات", "Permissions")} hint={L("Une fonction décochée disparaît de l'espace du professeur.", "الوظيفة غير المحددة تختفي من فضاء الأستاذ.", "An unchecked feature disappears from the teacher's space.")}
      actions={editable && <Button size="sm" disabled={!changed || busy} onClick={() => void save()}>{L("Enregistrer", "حفظ", "Save")}</Button>}>
      <Loadable q={q}>{q.data && <FeaturePicker id="perm" available={q.data.available} value={value} locked={q.data.locked} onChange={setDraft} disabled={!editable || busy} />}</Loadable>
    </Panel>
  );
}

export default function DirTeacherDetail() {
  const { id = "" } = useParams<{ id: string }>();
  const { L, lang, rtl } = useT();
  const { dirCan } = useAccess();
  const navigate = useNavigate();
  const q = useRpc<DirTeacher[]>("dir_teachers");
  const { ask, dialog } = useConfirm();
  const [edit, setEdit] = useState<{ name: string; email: string; phone: string; subject: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [creds, setCreds] = useState<Credential[] | null>(null);
  const t = q.data?.find((x) => x.id === id);
  const canManage = dirCan("dir.teachers.manage") && t?.status !== "deleted";

  const run = async (action: string, body: Record<string, unknown>, ok: string) => {
    const { data, error } = await establishmentInvoke(action, { user_id: id, ...body });
    if (error) { toast.error(error); return null; }
    toast.success(ok);
    await q.reload();
    return data;
  };
  const save = async () => {
    if (!edit || !t) return;
    setBusy(true);
    const ok = await run("update_member", { ...edit, email: edit.email.trim().toLowerCase() === t.email.toLowerCase() ? "" : edit.email }, L("Fiche enregistrée", "تم حفظ البطاقة", "Profile saved"));
    setBusy(false);
    if (ok) setEdit(null);
  };

  return (
    <div>
      <Link to="/direction/teachers" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className={`h-4 w-4 ${rtl ? "rotate-180" : ""}`} />{L("Professeurs", "الأساتذة", "Teachers")}</Link>
      <Loadable q={q}>
        {!t ? <Empty icon={UserMinus}>{L("Professeur introuvable.", "الأستاذ غير موجود.", "Teacher not found.")}</Empty> : (
          <div className="space-y-5">
            <PageTitle title={t.name} subtitle={[t.subject, t.email, t.phone].filter(Boolean).join(" · ")}
              actions={<div className="flex flex-wrap items-center gap-2">
                <MemberStatus status={t.status} />
                {canManage && <>
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setEdit({ name: t.name, email: t.email, phone: t.phone || "", subject: t.subject || "" })}><Pencil className="h-4 w-4" />{L("Modifier", "تعديل", "Edit")}</Button>
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={() => ask({
                    title: L("Créer un nouveau mot de passe ?", "إنشاء كلمة مرور جديدة؟", "Create a new password?"), description: L("L'ancien ne marchera plus.", "لن تعمل القديمة بعد الآن.", "The old one will stop working."), confirmLabel: L("Créer", "إنشاء", "Create"),
                    onConfirm: async () => { const d = await run("reset_password", {}, L("Mot de passe changé", "تم تغيير كلمة المرور", "Password changed")); if (d) setCreds([{ name: t.name, login: t.email, password: d.password, phone: t.phone }]); },
                  })}><KeyRound className="h-4 w-4" />{L("Mot de passe", "كلمة المرور", "Password")}</Button>
                  {t.status === "suspended" ? (
                    <Button variant="outline" size="sm" className="gap-1.5" onClick={() => void run("set_status", { status: "active" }, L("Compte réactivé", "تم تفعيل الحساب", "Account reactivated"))}><RotateCcw className="h-4 w-4" />{L("Réactiver", "إعادة التفعيل", "Reactivate")}</Button>
                  ) : (
                    <Button variant="outline" size="sm" className="gap-1.5" onClick={() => ask({
                      title: L(`Suspendre ${t.name} ?`, `توقيف ${t.name}؟`, `Suspend ${t.name}?`), description: L("La connexion est bloquée. Les cours et les classes sont conservés.", "يتم منع الدخول مع الاحتفاظ بالدروس والأقسام.", "Login is blocked. Courses and classes are kept."),
                      destructive: true, confirmLabel: L("Suspendre", "توقيف", "Suspend"), input: { label: L("Motif (facultatif)", "السبب (اختياري)", "Reason (optional)") },
                      onConfirm: async (reason) => !!(await run("set_status", { status: "suspended", reason }, L("Compte suspendu", "تم توقيف الحساب", "Account suspended"))),
                    })}><ShieldOff className="h-4 w-4" />{L("Suspendre", "توقيف", "Suspend")}</Button>
                  )}
                  <Button variant="outline" size="sm" className="gap-1.5 text-destructive" onClick={() => ask({
                    title: L(`Retirer ${t.name} de l'établissement ?`, `حذف ${t.name} من المؤسسة؟`, `Remove ${t.name} from the school?`), description: L("Son compte est fermé définitivement. Ses classes et ses cours restent, à réaffecter à un autre professeur.", "يغلق حسابه نهائيا وتبقى أقسامه ودروسه لإسنادها لأستاذ آخر.", "The account is closed for good. Classes and courses stay, to be reassigned to another teacher."),
                    destructive: true, confirmLabel: L("Retirer", "حذف", "Remove"),
                    onConfirm: async () => { const d = await run("remove_member", {}, L("Professeur retiré", "تم حذف الأستاذ", "Teacher removed")); if (d) navigate("/direction/teachers"); return !!d; },
                  })}><UserMinus className="h-4 w-4" />{L("Retirer", "حذف", "Remove")}</Button>
                </>}
              </div>} />
            {t.suspended_reason && t.status === "suspended" && <p className="text-sm text-muted-foreground">{L("Motif", "السبب", "Reason")} : {t.suspended_reason}</p>}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
              <StatCard icon={null} label={L("Élèves", "التلاميذ", "Students")} value={t.students} />
              <StatCard icon={null} label={L("Cours", "الدروس", "Courses")} value={t.courses} />
              <StatCard icon={null} label={L("Exercices", "التمارين", "Exercises")} value={t.exercises} />
              <StatCard icon={null} label={L("Quiz et examens", "الاختبارات", "Quizzes & exams")} value={t.quizzes} />
              <StatCard icon={null} label={L("Copies à corriger", "أوراق للتصحيح", "Work to grade")} value={t.to_grade} />
              <StatCard icon={null} label={L("Dernière connexion", "آخر دخول", "Last login")} value={<span className="text-base">{t.last_sign_in_at ? fmtDate(t.last_sign_in_at, lang) : L("Jamais", "أبدا", "Never")}</span>} />
            </div>
            <Panel title={L("Classes", "الأقسام", "Classes")} actions={dirCan("dir.content.view") && <Link to={`/direction/contents?teacher=${t.id}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary"><BookOpen className="h-3.5 w-3.5" />{L("Voir ses cours, exercices et quiz", "عرض دروسه وتمارينه واختباراته", "See courses, exercises and quizzes")}</Link>}>
              {t.rooms.length === 0 ? <p className="text-sm text-muted-foreground">{L("Aucune classe affectée.", "لا قسم مسند.", "No class assigned.")}</p> : (
                <div className="flex flex-wrap gap-2">
                  {t.rooms.map((r) => {
                    const cls = "rounded-full border px-3 py-1 text-sm";
                    const text = `${r.name}${r.archived ? ` (${L("archivée", "مؤرشف", "archived")})` : ""}`;
                    return r.class_id && dirCan("dir.classes.view") ? <Link key={r.id} to={`/direction/classes/${r.class_id}`} className={`${cls} hover:border-primary hover:text-primary`}><bdi>{text}</bdi></Link> : <span key={r.id} className={cls}><bdi>{text}</bdi></span>;
                  })}
                </div>
              )}
            </Panel>
            {t.status !== "deleted" && <Permissions id={t.id} editable={dirCan("dir.teachers.permissions")} />}
          </div>
        )}
      </Loadable>
      {edit && (
        <FormDialog open onClose={() => setEdit(null)} busy={busy} onSubmit={() => void save()} title={L("Modifier le professeur", "تعديل الأستاذ", "Edit teacher")} submitLabel={L("Enregistrer", "حفظ", "Save")}>
          <TextField id="e-name" label={L("Nom complet", "الاسم الكامل", "Full name")} value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} required />
          <TextField id="e-email" type="email" dir="ltr" label={L("E-mail (identifiant)", "البريد الإلكتروني (المعرف)", "Email (login)")} value={edit.email} onChange={(v) => setEdit({ ...edit, email: v })} required />
          <SubjectInput id="e-subject" value={edit.subject} onChange={(v) => setEdit({ ...edit, subject: v })} />
          <TextField id="e-phone" type="tel" dir="ltr" label={L("Téléphone", "الهاتف", "Phone")} value={edit.phone} onChange={(v) => setEdit({ ...edit, phone: v })} />
        </FormDialog>
      )}
      <CredentialsDialog items={creds} onClose={() => setCreds(null)} />
      {dialog}
    </div>
  );
}
