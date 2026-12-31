import { useEffect, useState } from "react";
import { ArrowLeft, Copy, KeyRound, Link2, Pencil, Plus, RotateCcw, ShieldOff, Trash2, Unlink, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate, useParams } from "@/lib/router";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type DirKey, establishmentInvoke } from "@/lib/establishment";
import { type Credential, CredentialsDialog, Empty, Field, FormDialog, Loadable, loginUrl, matches, Panel, selectCls, TextField, useRpc } from "@/views/direction/dirShared";
import { BrandPreview, ColorField } from "@/views/direction/DirSettings";
import { MemberStatus } from "@/views/direction/DirTeachers";
import { ImageField } from "./customization/shared";
import { copyWithToast, db, fmtDate, PageTitle, StatusBadge, useT } from "./adminShared";
import { useConfirm } from "./ConfirmDialog";
import { cleanSlug, ContactFields, DirectionRights, type EstForm, estPayload, estToForm, type Quotas, SubscriptionFields, TeacherFeatures, useFeatureKeys } from "./establishmentForm";

interface Member { id: string; name: string; email: string; role: "director" | "vice_director" | "teacher"; phone: string | null; status: string; last_sign_in_at: string | null; permissions: DirKey[] | null }

function SaveBar({ show, busy, onReset }: { show: boolean; busy: boolean; onReset: () => void }) {
  const { L } = useT();
  return <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={!show || busy} onClick={onReset}>{L("Annuler", "إلغاء", "Cancel")}</Button><Button type="submit" disabled={!show || busy}>{L("Enregistrer", "حفظ", "Save")}</Button></div>;
}

function Settings({ est, reload }: { est: any; reload: () => Promise<void> }) {
  const { L } = useT();
  const [f, setF] = useState<EstForm>(() => estToForm(est));
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<EstForm>) => setF((v) => ({ ...v, ...patch }));
  const before = estToForm(est);
  const changed = JSON.stringify(f) !== JSON.stringify(before);
  const save = async () => {
    setBusy(true);
    // seuls les champs modifiés partent : la direction a pu changer les autres entre-temps
    const now = estPayload(f) as Record<string, unknown>;
    const old = estPayload(before) as Record<string, unknown>;
    const { error } = await db.rpc("admin_save_establishment", { p_id: est.id, p: Object.fromEntries(Object.keys(now).filter((k) => JSON.stringify(now[k]) !== JSON.stringify(old[k])).map((k) => [k, now[k]])) });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Établissement enregistré", "تم حفظ المؤسسة", "School saved"));
    await reload();
  };
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <Panel title={L("Abonnement et limites", "الاشتراك والحدود", "Subscription and limits")}><SubscriptionFields id="ee" f={f} set={set} /></Panel>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Panel title={L("Identité", "الهوية", "Identity")}>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="ee-name" dir="auto" label={L("Nom de l'établissement", "اسم المؤسسة", "School name")} value={f.name} onChange={(v) => set({ name: v })} maxLength={120} required />
              <TextField id="ee-short" dir="auto" label={L("Nom court", "الاسم المختصر", "Short name")} value={f.short_name} onChange={(v) => set({ short_name: v })} maxLength={40} />
              <TextField id="ee-tag" dir="auto" label={L("Devise", "الشعار اللفظي", "Tagline")} value={f.tagline} onChange={(v) => set({ tagline: v })} maxLength={160} />
              <TextField id="ee-slug" dir="ltr" label={L("Adresse de connexion", "عنوان الدخول", "Login address")} value={f.slug} onChange={(v) => set({ slug: cleanSlug(v) })} pattern="[a-z0-9][a-z0-9\-]{1,48}[a-z0-9]" required hint={f.slug !== est.slug && L("L'ancienne adresse ne marchera plus.", "لن يعمل العنوان القديم.", "The old address will stop working.")} />
            </div>
            <ImageField id="ee-logo" label={L("Logo", "الشعار", "Logo")} value={f.logo_url || null} onChange={(v) => set({ logo_url: v || "" })} prefix={`est/${est.id}/logo`} maxBytes={1024 * 1024} />
            <ColorField id="ee-color" value={f.primary_color} onChange={(v) => set({ primary_color: v })} />
          </div>
        </Panel>
        <BrandPreview f={f} fallback={est.name} />
      </div>
      <Panel title={L("Coordonnées", "معلومات الاتصال", "Contact details")}>
        <ContactFields id="ee" f={f} set={set} />
        <Field id="ee-notes" className="mt-4" label={L("Notes internes (jamais montrées à l'établissement)", "ملاحظات داخلية (لا تظهر للمؤسسة)", "Internal notes (never shown to the school)")}>
          <textarea id="ee-notes" rows={3} className="w-full rounded-md border bg-background p-3 text-sm" value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
      </Panel>
      <SaveBar show={changed} busy={busy} onReset={() => setF(before)} />
    </form>
  );
}

function Rights({ est, reload }: { est: any; reload: () => Promise<void> }) {
  const { L } = useT();
  const known = useFeatureKeys();
  const all = [...new Set([...known, ...(est.features as string[])])];
  const [dir, setDir] = useState<DirKey[] | null | undefined>();
  const [feat, setFeat] = useState<string[] | null>(null);
  const [quotas, setQuotas] = useState<Quotas | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (name: string, args: Record<string, unknown>) => {
    setBusy(true);
    const { error } = await db.rpc(name, { p_id: est.id, ...args });
    setBusy(false);
    if (error) { toast.error(error.message); return false; }
    toast.success(L("Droits enregistrés", "تم حفظ الصلاحيات", "Rights saved"));
    await reload();
    return true;
  };
  return (
    <div className="space-y-5">
      <Panel title={L("Droits de la direction", "صلاحيات الإدارة", "Management rights")} hint={L("Le directeur ne peut pas dépasser ces droits, ses vice-directeurs non plus.", "لا يمكن للمدير ولا لنوابه تجاوز هذه الصلاحيات.", "Neither the head nor the deputies can exceed these rights.")}>
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await save("admin_save_establishment", { p: { direction_permissions: dir } })) setDir(undefined); }}>
          <DirectionRights id="er-d" value={dir === undefined ? est.direction_permissions : dir} onChange={setDir} />
          <SaveBar show={dir !== undefined} busy={busy} onReset={() => setDir(undefined)} />
        </form>
      </Panel>
      <Panel title={L("Fonctions ouvertes aux professeurs", "الوظائف المفتوحة للأساتذة", "Features open to teachers")} hint={L("La direction peut encore en retirer à un professeur, jamais en ajouter.", "يمكن للإدارة سحب وظيفة من أستاذ، لا إضافتها.", "The school can remove features from a teacher, never add any.")}>
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await save("admin_set_establishment_features", { p_features: feat ?? est.features, p_quotas: quotas ?? est.quotas })) { setFeat(null); setQuotas(null); } }}>
          <TeacherFeatures id="er-f" all={all} value={feat ?? est.features} onChange={setFeat} quotas={quotas ?? est.quotas} onQuotas={setQuotas} disabled={busy} />
          <SaveBar show={!!feat || !!quotas} busy={busy} onReset={() => { setFeat(null); setQuotas(null); }} />
        </form>
      </Panel>
    </div>
  );
}

function AttachDialog({ est, open, onClose, onDone }: { est: any; open: boolean; onClose: () => void; onDone: () => void }) {
  const { L } = useT();
  const [list, setList] = useState<any[] | null>(null);
  const [q, setQ] = useState("");
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setPick(""); setQ("");
    void Promise.all([db.rpc("admin_teachers"), db.from("establishment_members").select("user_id")]).then(([{ data: t }, { data: m }]) => {
      const taken = new Set((m || []).map((x: any) => x.user_id));
      setList((t || []).filter((x: any) => !taken.has(x.user_id)));
    });
  }, [open]);
  const shown = (list || []).filter((t) => matches(q, t.name, t.email, t.school)).slice(0, 100);
  const submit = async () => {
    setBusy(true);
    const { error } = await db.rpc("admin_attach_teacher", { p_id: est.id, p_teacher: pick });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Professeur rattaché", "تم إلحاق الأستاذ", "Teacher attached"));
    onDone();
    onClose();
  };
  return (
    <FormDialog open={open} onClose={onClose} busy={busy} disabled={!pick} onSubmit={() => void submit()} title={L("Rattacher un professeur déjà inscrit", "إلحاق أستاذ مسجل", "Attach an existing teacher")} submitLabel={L("Rattacher", "إلحاق", "Attach")}
      description={L("Ses classes, ses cours et ses élèves le suivent. La direction pourra les voir.", "تتبعه أقسامه ودروسه وتلاميذه، ويمكن للإدارة الاطلاع عليها.", "Their classes, courses and students come along. The school's management will see them.")}>
      <TextField id="at-q" label={L("Rechercher", "بحث", "Search")} value={q} onChange={setQ} />
      <Field id="at-t" label={L("Professeur", "الأستاذ", "Teacher")}>
        <select id="at-t" className={selectCls} value={pick} onChange={(e) => setPick(e.target.value)} required><option value="">{list ? L("Choisir", "اختيار", "Choose") : L("Chargement…", "جار التحميل…", "Loading…")}</option>{shown.map((t) => <option key={t.user_id} value={t.user_id}>{t.name} ({t.email})</option>)}</select>
      </Field>
    </FormDialog>
  );
}

function Members({ est, reload }: { est: any; reload: () => Promise<void> }) {
  const { L, lang } = useT();
  const { ask, dialog } = useConfirm();
  const [form, setForm] = useState<{ id?: string; role: Member["role"]; name: string; email: string; phone: string; was?: string } | null>(null);
  const [attach, setAttach] = useState(false);
  const [busy, setBusy] = useState(false);
  const [creds, setCreds] = useState<Credential[] | null>(null);
  const members = est.members as Member[];
  const roleLabel = (r: string) => (r === "director" ? L("Directeur", "المدير", "Head") : r === "vice_director" ? L("Vice-directeur", "نائب المدير", "Deputy head") : L("Professeur", "الأستاذ", "Teacher"));
  const call = async (action: string, body: Record<string, unknown>, ok: string) => {
    const { data, error } = await establishmentInvoke(action, { establishment_id: est.id, ...body });
    const problem = error || data?.errors?.[0]?.error;
    if (problem) { toast.error(problem); return null; }
    toast.success(ok);
    await reload();
    return data;
  };
  const save = async () => {
    if (!form) return;
    setBusy(true);
    if (form.id) {
      const ok = await call("update_member", { user_id: form.id, name: form.name, phone: form.phone, ...(form.email !== form.was ? { email: form.email } : {}) }, L("Compte enregistré", "تم حفظ الحساب", "Account saved"));
      if (ok) setForm(null);
    } else {
      const d = await call("create_members", { role: form.role, members: [form] }, L("Compte créé", "تم إنشاء الحساب", "Account created"));
      if (d) { setForm(null); setCreds(d.created.map((c: any) => ({ name: c.name, login: c.email, password: c.password, phone: form.phone }))); }
    }
    setBusy(false);
  };
  const icon = (label: string, I: React.ElementType, onClick: () => void, danger = false) => <Button size="sm" variant="outline" className={danger ? "text-destructive" : undefined} title={label} aria-label={label} onClick={onClick}><I className="h-4 w-4" /></Button>;
  const row = (m: Member) => (
    <li key={m.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2 font-semibold">{m.role === "teacher" ? <Link className="hover:text-primary hover:underline" to={`/admin/teachers/${m.id}`}>{m.name}</Link> : m.name}{m.role !== "teacher" && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{roleLabel(m.role)}</span>}<MemberStatus status={m.status} /></span>
        <span className="block truncate text-xs text-muted-foreground">{m.email} · {m.last_sign_in_at ? fmtDate(m.last_sign_in_at, lang) : L("Jamais connecté", "لم يتصل قط", "Never logged in")}</span>
      </span>
      <span className="flex flex-wrap gap-1.5">
        {icon(L("Modifier", "تعديل", "Edit"), Pencil, () => setForm({ id: m.id, role: m.role, name: m.name, email: m.email, was: m.email, phone: m.phone || "" }))}
        {icon(L("Nouveau mot de passe", "كلمة مرور جديدة", "New password"), KeyRound, () => ask({ title: L("Créer un nouveau mot de passe ?", "إنشاء كلمة مرور جديدة؟", "Create a new password?"), description: m.name, confirmLabel: L("Créer", "إنشاء", "Create"), onConfirm: async () => { const d = await call("reset_password", { user_id: m.id }, L("Mot de passe changé", "تم تغيير كلمة المرور", "Password changed")); if (d) setCreds([{ name: m.name, login: m.email, password: d.password, phone: m.phone }]); return !!d; } }))}
        {m.status === "suspended"
          ? icon(L("Réactiver", "إعادة التفعيل", "Reactivate"), RotateCcw, () => void call("set_status", { user_id: m.id, status: "active" }, L("Compte réactivé", "تمت إعادة تفعيل الحساب", "Account reactivated")))
          : icon(L("Suspendre", "توقيف", "Suspend"), ShieldOff, () => ask({ title: L(`Suspendre ${m.name} ?`, `توقيف ${m.name}؟`, `Suspend ${m.name}?`), destructive: true, confirmLabel: L("Suspendre", "توقيف", "Suspend"), input: { label: L("Motif (facultatif)", "السبب (اختياري)", "Reason (optional)") }, onConfirm: async (reason) => !!(await call("set_status", { user_id: m.id, status: "suspended", reason }, L("Compte suspendu", "تم توقيف الحساب", "Account suspended"))) }))}
        {m.role === "teacher" && icon(L("Rendre indépendant", "جعله مستقلا", "Make independent"), Unlink, () => ask({ title: L(`Détacher ${m.name} ?`, `فصل ${m.name}؟`, `Detach ${m.name}?`), description: L("Il redevient un professeur indépendant, avec ses propres classes. Il lui faudra un abonnement personnel.", "يعود أستاذا مستقلا بأقسامه الخاصة، ويحتاج إلى اشتراك شخصي.", "They become an independent teacher again, with their own classes. They will need a personal subscription."), confirmLabel: L("Détacher", "فصل", "Detach"), onConfirm: async () => {
          const { error } = await db.rpc("admin_detach_teacher", { p_teacher: m.id });
          if (error) { toast.error(error.message); return false; }
          await reload();
        } }))}
        {icon(L("Retirer", "حذف", "Remove"), UserMinus, () => ask({ title: L(`Retirer ${m.name} ?`, `حذف ${m.name}؟`, `Remove ${m.name}?`), description: L("Son compte est fermé définitivement. Ses classes et ses cours restent dans l'établissement.", "يغلق حسابه نهائيا. تبقى أقسامه ودروسه في المؤسسة.", "The account is closed for good. Classes and courses stay in the school."), destructive: true, confirmLabel: L("Retirer", "حذف", "Remove"), onConfirm: async () => !!(await call("remove_member", { user_id: m.id }, L("Compte retiré", "تم حذف الحساب", "Account removed"))) }), true)}
      </span>
    </li>
  );
  const blank = (role: Member["role"]) => setForm({ role, name: "", email: "", phone: "" });
  const team = members.filter((m) => m.role === "director" || m.role === "vice_director");
  const teachers = members.filter((m) => m.role === "teacher");
  return (
    <div className="space-y-5">
      <Panel title={L("Direction", "الإدارة", "Management")} actions={<div className="flex flex-wrap gap-2"><Button size="sm" className="gap-1.5" onClick={() => blank("director")}><Plus className="h-4 w-4" />{L("Directeur", "مدير", "Head")}</Button><Button size="sm" variant="outline" className="gap-1.5" onClick={() => blank("vice_director")}><Plus className="h-4 w-4" />{L("Vice-directeur", "نائب المدير", "Deputy head")}</Button></div>}>
        {team.length ? <ul className="-my-3 divide-y">{team.map(row)}</ul> : <p className="text-sm text-amber-700 dark:text-amber-400">{L("Personne ne peut encore ouvrir cet espace : ajoutez un directeur.", "لا يمكن لأحد فتح هذا الفضاء بعد: أضف مديرا.", "Nobody can open this space yet: add a head.")}</p>}
      </Panel>
      <Panel title={`${L("Professeurs", "الأساتذة", "Teachers")} (${teachers.length})`} actions={<div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" className="gap-1.5" onClick={() => blank("teacher")}><Plus className="h-4 w-4" />{L("Créer", "إنشاء", "Create")}</Button><Button size="sm" variant="outline" className="gap-1.5" onClick={() => setAttach(true)}><Link2 className="h-4 w-4" />{L("Rattacher", "إلحاق", "Attach")}</Button></div>}>
        {teachers.length ? <ul className="-my-3 divide-y">{teachers.map(row)}</ul> : <p className="text-sm text-muted-foreground">{L("Aucun professeur. La direction les crée depuis son espace.", "لا يوجد أستاذ. تنشئهم الإدارة من فضائها.", "No teacher. The school creates them from its own space.")}</p>}
      </Panel>
      <FormDialog open={!!form} onClose={() => setForm(null)} busy={busy} onSubmit={() => void save()} title={form?.id ? L(`Modifier ${form.name}`, `تعديل ${form.name}`, `Edit ${form.name}`) : `${L("Nouveau compte", "حساب جديد", "New account")} : ${roleLabel(form?.role || "")}`} submitLabel={form?.id ? L("Enregistrer", "حفظ", "Save") : L("Créer le compte", "إنشاء الحساب", "Create account")}>
        {form && <>
          <TextField id="mb-n" label={L("Nom complet", "الاسم الكامل", "Full name")} value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
          <TextField id="mb-e" type="email" dir="ltr" label={L("E-mail (identifiant)", "البريد الإلكتروني (المعرف)", "Email (login)")} value={form.email} onChange={(v) => setForm({ ...form, email: v })} required />
          <TextField id="mb-p" type="tel" dir="ltr" label={L("Téléphone", "الهاتف", "Phone")} value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
        </>}
      </FormDialog>
      <AttachDialog est={est} open={attach} onClose={() => setAttach(false)} onDone={() => void reload()} />
      <CredentialsDialog items={creds} url={loginUrl(est.slug)} onClose={() => setCreds(null)} />
      {dialog}
    </div>
  );
}

export default function AdminEstablishmentDetail() {
  const { L, lang, rtl } = useT();
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const q = useRpc<any>("admin_establishment", { p_id: id });
  const { ask, dialog } = useConfirm();
  const est = q.data;
  const url = est ? loginUrl(est.slug) : "";
  const setStatus = async (p: Record<string, unknown>, ok: string) => {
    const { error } = await db.rpc("admin_save_establishment", { p_id: id, p });
    if (error) { toast.error(error.message); return false; }
    toast.success(ok);
    await q.reload();
    return true;
  };
  return (
    <div>
      <Link to="/admin/establishments" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4 rtl:rotate-180" />{L("Établissements", "المؤسسات", "Schools")}</Link>
      <Loadable q={q}>
        {est && (
          <>
            <PageTitle title={est.name} subtitle={[est.city, est.ends_at ? L(`jusqu'au ${fmtDate(est.ends_at, lang)}`, `إلى غاية ${fmtDate(est.ends_at, lang)}`, `until ${fmtDate(est.ends_at, lang)}`) : L("sans date de fin", "بدون تاريخ نهاية", "no end date")].filter(Boolean).join(" · ")}
              actions={est.status === "suspended"
                ? <Button className="gap-1.5" onClick={() => void setStatus({ status: "active", suspended_reason: null }, L("Établissement réactivé", "تمت إعادة تفعيل المؤسسة", "School reactivated"))}><RotateCcw className="h-4 w-4" />{L("Réactiver", "إعادة التفعيل", "Reactivate")}</Button>
                : <>
                  <Button variant="outline" className="gap-1.5" onClick={() => ask({ title: L(`Suspendre ${est.name} ?`, `توقيف ${est.name}؟`, `Suspend ${est.name}?`), description: L("La direction et les professeurs perdent l'accès à leurs outils. Rien n'est supprimé.", "تفقد الإدارة والأساتذة الوصول إلى أدواتهم. لا يحذف شيء.", "Management and teachers lose access to their tools. Nothing is deleted."), destructive: true, confirmLabel: L("Suspendre", "توقيف", "Suspend"), input: { label: L("Motif montré à la direction (facultatif)", "السبب الظاهر للإدارة (اختياري)", "Reason shown to the school (optional)") }, onConfirm: (reason) => setStatus({ status: "suspended", suspended_reason: reason }, L("Établissement suspendu", "تم توقيف المؤسسة", "School suspended")) })}><ShieldOff className="h-4 w-4" />{L("Suspendre", "توقيف", "Suspend")}</Button>
                  {!est.teachers && !est.students && !est.classes && <Button variant="outline" size="icon" className="text-destructive" aria-label={L("Supprimer", "حذف", "Delete")} title={L("Supprimer", "حذف", "Delete")} onClick={() => ask({ title: L(`Supprimer ${est.name} ?`, `حذف ${est.name}؟`, `Delete ${est.name}?`), description: L("L'établissement est vide : il sera supprimé définitivement.", "المؤسسة فارغة: ستحذف نهائيا.", "The school is empty: it will be deleted for good."), destructive: true, confirmLabel: L("Supprimer", "حذف", "Delete"), onConfirm: async () => {
                    // les comptes de direction n'ont plus d'espace : ils sont fermés avec l'établissement
                    for (const m of est.members as Member[]) { const { error } = await establishmentInvoke("remove_member", { establishment_id: id, user_id: m.id }); if (error) { toast.error(error); return false; } }
                    const { error } = await db.rpc("admin_delete_establishment", { p_id: id });
                    if (error) { toast.error(error.message); return false; }
                    navigate("/admin/establishments");
                  } })}><Trash2 className="h-4 w-4" /></Button>}
                </>} />
            <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg border bg-card px-4 py-3 text-sm">
              <StatusBadge status={est.live_status} />
              {[[L("Professeurs", "الأساتذة", "Teachers"), est.teachers, est.max_teachers], [L("Élèves", "التلاميذ", "Students"), est.students, est.max_students], [L("Classes", "الأقسام", "Classes"), est.classes, est.max_classes]].map(([k, n, max]) => <span key={k}><b className="tabular-nums">{n}{max ? ` / ${max}` : ""}</b> <span className="text-muted-foreground">{k}</span></span>)}
              <span className="flex min-w-0 items-center gap-1.5 sm:ms-auto"><code dir="ltr" className="min-w-0 truncate rounded bg-muted px-2 py-1 text-xs">{url}</code><Button type="button" variant="ghost" size="icon" className="h-8 w-8 flex-shrink-0" aria-label={L("Copier l'adresse", "نسخ العنوان", "Copy address")} onClick={() => void copyWithToast(url, L)}><Copy className="h-4 w-4" /></Button></span>
            </div>
            <Tabs dir={rtl ? "rtl" : "ltr"} defaultValue="members">
              <TabsList className="mb-4"><TabsTrigger value="members">{L("Comptes", "الحسابات", "Accounts")}</TabsTrigger><TabsTrigger value="rights">{L("Droits", "الصلاحيات", "Rights")}</TabsTrigger><TabsTrigger value="settings">{L("Réglages", "الإعدادات", "Settings")}</TabsTrigger></TabsList>
              <TabsContent value="members"><Members est={est} reload={q.reload} /></TabsContent>
              <TabsContent value="rights"><Rights est={est} reload={q.reload} /></TabsContent>
              <TabsContent value="settings"><Settings key={est.updated_at} est={est} reload={q.reload} /></TabsContent>
            </Tabs>
          </>
        )}
      </Loadable>
      {dialog}
    </div>
  );
}
