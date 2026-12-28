import { useState } from "react";
import { KeyRound, Plus, RotateCcw, ShieldOff, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@/lib/router";
import { useAuth } from "@/contexts/AuthContext";
import { useAccess } from "@/contexts/AccessContext";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DirectionPicker, FeaturePicker, ModulesPicker } from "@/components/establishment/Pickers";
import { type DirKey, establishmentInvoke } from "@/lib/establishment";
import type { StudentModules } from "@/lib/classModules";
import { useConfirm } from "@/views/admin/ConfirmDialog";
import { db, fmtDate, PageTitle, useT } from "@/views/admin/adminShared";
import { type Credential, CredentialsDialog, FormDialog, Loadable, Panel, TextField, useRpc } from "./dirShared";
import { MemberStatus } from "./DirTeachers";

/** Direction → professeurs : ce que reçoit chaque nouveau professeur */
function TeacherDefaults({ est, reload }: { est: any; reload: () => Promise<void> }) {
  const { L } = useT();
  const { dirCan } = useAccess();
  const saved = (est.features as string[]).filter((k) => !est.default_denied.includes(k));
  const [draft, setDraft] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const editable = dirCan("dir.settings.manage");
  const save = async () => {
    setBusy(true);
    const { error } = await db.rpc("dir_update_settings", { p: { default_denied: est.features.filter((k: string) => !draft!.includes(k)) } });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Modèle enregistré", "تم حفظ النموذج", "Template saved"));
    await reload();
    setDraft(null);
  };
  return (
    <Panel title={L("Modèle pour les nouveaux professeurs", "نموذج الأساتذة الجدد", "Template for new teachers")}
      hint={<>{L("Appliqué à chaque nouveau compte. Pour un professeur existant, ouvrez sa fiche dans ", "يطبق على كل حساب جديد. لأستاذ موجود، افتح بطاقته في ", "Applied to each new account. For an existing teacher, open their page in ")}<Link className="font-semibold text-primary" to="/direction/teachers">{L("Professeurs", "الأساتذة", "Teachers")}</Link>.</>}
      actions={editable && <Button size="sm" disabled={!draft || busy} onClick={() => void save()}>{L("Enregistrer", "حفظ", "Save")}</Button>}>
      <FeaturePicker id="def" available={est.features} value={draft ?? saved} onChange={setDraft} disabled={!editable || busy} />
    </Panel>
  );
}

/** Direction → élèves : modules ouverts dans tout l'établissement */
function StudentModulesTab({ est, reload }: { est: any; reload: () => Promise<void> }) {
  const { L } = useT();
  const [draft, setDraft] = useState<StudentModules | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const { error } = await db.rpc("dir_set_modules", { p_class: null, p_modules: draft });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Modules enregistrés", "تم حفظ الوحدات", "Modules saved"));
    await reload();
    setDraft(null);
  };
  return (
    <Panel title={L("Modules ouverts à tous les élèves", "الوحدات المفتوحة لكل التلاميذ", "Modules open to all students")} hint={L("Un module fermé ici l'est dans toutes les classes. Le réglage d'une seule classe se fait dans sa fiche.", "الوحدة المغلقة هنا مغلقة في كل الأقسام. ضبط قسم واحد يتم من بطاقته.", "A module closed here is closed in every class. A single class is set from its own page.")}
      actions={<Button size="sm" disabled={!draft || busy} onClick={() => void save()}>{L("Enregistrer", "حفظ", "Save")}</Button>}>
      <ModulesPicker value={draft ?? est.student_modules} onChange={setDraft} disabled={busy} />
    </Panel>
  );
}

interface Member { id: string; name: string; email: string; role: string; phone: string | null; status: string; last_sign_in_at: string | null; permissions: DirKey[] | null }

/** Directeur → vice-directeurs */
function Team() {
  const { L, lang } = useT();
  const { user } = useAuth();
  const q = useRpc<{ grantable: DirKey[]; members: Member[] }>("dir_team");
  const { ask, dialog } = useConfirm();
  const [add, setAdd] = useState(false);
  const [f, setF] = useState({ name: "", email: "", phone: "" });
  const [perms, setPerms] = useState<DirKey[]>([]);
  const [edit, setEdit] = useState<Member | null>(null);
  const [busy, setBusy] = useState(false);
  const [creds, setCreds] = useState<Credential[] | null>(null);
  const grantable = q.data?.grantable || [];

  const create = async () => {
    setBusy(true);
    const { data, error } = await establishmentInvoke("create_members", { role: "vice_director", members: [f], permissions: perms });
    setBusy(false);
    const problem = error || data?.errors?.[0]?.error;
    if (problem) { toast.error(problem); return; }
    setAdd(false);
    setF({ name: "", email: "", phone: "" });
    setCreds(data.created.map((c: any) => ({ name: c.name, login: c.email, password: c.password, phone: f.phone })));
    void q.reload();
  };
  const savePerms = async () => {
    setBusy(true);
    const { error } = await db.rpc("dir_set_member_permissions", { p_user: edit!.id, p_permissions: perms });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Droits enregistrés", "تم حفظ الصلاحيات", "Rights saved"));
    setEdit(null);
    void q.reload();
  };
  const run = async (action: string, m: Member, body: Record<string, unknown>, ok: string) => {
    const { data, error } = await establishmentInvoke(action, { user_id: m.id, ...body });
    if (error) { toast.error(error); return null; }
    toast.success(ok);
    void q.reload();
    return data;
  };

  return (
    <Panel title={L("Équipe de direction", "فريق الإدارة", "Management team")} hint={L("Un vice-directeur n'a que les droits cochés, jamais plus que les vôtres.", "نائب المدير له فقط الصلاحيات المحددة، ولا تتجاوز صلاحياتك.", "A deputy head only has the checked rights, never more than yours.")}
      actions={<Button size="sm" className="gap-1.5" onClick={() => { setPerms(grantable.filter((k) => k !== "dir.team.manage")); setAdd(true); }} disabled={!q.data}><Plus className="h-4 w-4" />{L("Ajouter un vice-directeur", "إضافة نائب المدير", "Add a deputy head")}</Button>}>
      <Loadable q={q}>
        <ul className="divide-y">
          {q.data?.members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 font-semibold">{m.name}<span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{m.role === "director" ? L("Directeur", "المدير", "Head") : L("Vice-directeur", "نائب المدير", "Deputy head")}</span><MemberStatus status={m.status} /></span>
                <span className="block truncate text-xs text-muted-foreground">{m.email} · {m.permissions === null ? L("Tous les droits", "كل الصلاحيات", "All rights") : L(`${m.permissions.length} droit(s)`, `${m.permissions.length} صلاحية`, `${m.permissions.length} right(s)`)} · {m.last_sign_in_at ? fmtDate(m.last_sign_in_at, lang) : L("Jamais connecté", "لم يتصل قط", "Never logged in")}</span>
              </span>
              {m.role === "vice_director" && m.id !== user?.id && (
                <span className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => { setPerms(m.permissions === null ? grantable : m.permissions); setEdit(m); }}>{L("Droits", "الصلاحيات", "Rights")}</Button>
                  <Button size="sm" variant="outline" aria-label={L("Nouveau mot de passe", "كلمة مرور جديدة", "New password")} title={L("Nouveau mot de passe", "كلمة مرور جديدة", "New password")} onClick={() => ask({ title: L("Créer un nouveau mot de passe ?", "إنشاء كلمة مرور جديدة؟", "Create a new password?"), confirmLabel: L("Créer", "إنشاء", "Create"), onConfirm: async () => { const d = await run("reset_password", m, {}, L("Mot de passe changé", "تم تغيير كلمة المرور", "Password changed")); if (d) setCreds([{ name: m.name, login: m.email, password: d.password, phone: m.phone }]); } })}><KeyRound className="h-4 w-4" /></Button>
                  <Button size="sm" variant="outline" aria-label={m.status === "suspended" ? L("Réactiver", "إعادة التفعيل", "Reactivate") : L("Suspendre", "توقيف", "Suspend")} title={m.status === "suspended" ? L("Réactiver", "إعادة التفعيل", "Reactivate") : L("Suspendre", "توقيف", "Suspend")}
                    onClick={() => void run("set_status", m, { status: m.status === "suspended" ? "active" : "suspended" }, L("Compte mis à jour", "تم تحديث الحساب", "Account updated"))}>{m.status === "suspended" ? <RotateCcw className="h-4 w-4" /> : <ShieldOff className="h-4 w-4" />}</Button>
                  <Button size="sm" variant="outline" className="text-destructive" aria-label={L("Retirer", "حذف", "Remove")} title={L("Retirer", "حذف", "Remove")} onClick={() => ask({ title: L(`Retirer ${m.name} ?`, `حذف ${m.name}؟`, `Remove ${m.name}?`), description: L("Son compte est fermé définitivement.", "يغلق حسابه نهائيا.", "The account is closed for good."), destructive: true, confirmLabel: L("Retirer", "حذف", "Remove"), onConfirm: async () => !!(await run("remove_member", m, {}, L("Compte retiré", "تم حذف الحساب", "Account removed"))) })}><UserMinus className="h-4 w-4" /></Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      </Loadable>
      <FormDialog wide open={add} onClose={() => setAdd(false)} busy={busy} onSubmit={() => void create()} title={L("Nouveau vice-directeur", "نائب مدير جديد", "New deputy head")} submitLabel={L("Créer le compte", "إنشاء الحساب", "Create account")}>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField id="v-name" label={L("Nom complet", "الاسم الكامل", "Full name")} value={f.name} onChange={(v) => setF({ ...f, name: v })} required />
          <TextField id="v-email" type="email" dir="ltr" label={L("E-mail (identifiant)", "البريد الإلكتروني (المعرف)", "Email (login)")} value={f.email} onChange={(v) => setF({ ...f, email: v })} required />
          <TextField id="v-phone" type="tel" dir="ltr" label={L("Téléphone", "الهاتف", "Phone")} value={f.phone} onChange={(v) => setF({ ...f, phone: v })} />
        </div>
        <DirectionPicker id="add" value={perms} onChange={setPerms} grantable={grantable} />
      </FormDialog>
      <FormDialog wide open={!!edit} onClose={() => setEdit(null)} busy={busy} onSubmit={() => void savePerms()} title={L(`Droits de ${edit?.name || ""}`, `صلاحيات ${edit?.name || ""}`, `Rights of ${edit?.name || ""}`)} submitLabel={L("Enregistrer", "حفظ", "Save")}>
        <DirectionPicker id="edit" value={perms} onChange={setPerms} grantable={grantable} />
      </FormDialog>
      <CredentialsDialog items={creds} onClose={() => setCreds(null)} />
      {dialog}
    </Panel>
  );
}

export default function DirPermissions() {
  const { L, rtl } = useT();
  const { dirCan } = useAccess();
  const est = useRpc<any>("dir_establishment");
  const tabs = [
    dirCan("dir.teachers.permissions") && { id: "teachers", label: L("Professeurs", "الأساتذة", "Teachers") },
    dirCan("dir.students.modules") && { id: "students", label: L("Élèves", "التلاميذ", "Students") },
    dirCan("dir.team.manage") && { id: "team", label: L("Direction", "الإدارة", "Management") },
  ].filter(Boolean) as { id: string; label: string }[];
  const [tab, setTab] = useState(tabs[0]?.id || "teachers");
  return (
    <div>
      <PageTitle title={L("Habilitations", "الصلاحيات", "Permissions")} subtitle={L("L'administration décide pour la direction, la direction pour les professeurs et les élèves.", "الإدارة العامة تحدد صلاحيات المؤسسة، والمؤسسة تحدد صلاحيات الأساتذة والتلاميذ.", "The administration decides for the school, the school decides for teachers and students.")} />
      <Loadable q={est}>
        {est.data && (
          <Tabs dir={rtl ? "rtl" : "ltr"} value={tab} onValueChange={setTab}>
            <TabsList className="mb-4">{tabs.map((t) => <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>)}</TabsList>
            <TabsContent value="teachers"><TeacherDefaults est={est.data} reload={est.reload} /></TabsContent>
            <TabsContent value="students"><StudentModulesTab est={est.data} reload={est.reload} /></TabsContent>
            <TabsContent value="team"><Team /></TabsContent>
          </Tabs>
        )}
      </Loadable>
    </div>
  );
}
