import { useMemo, useState } from "react";
import { Download, Loader2, Plus, Search, SlidersHorizontal, Users } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@/lib/router";
import { useAccess } from "@/contexts/AccessContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FeaturePicker } from "@/components/establishment/Pickers";
import { EST_SUBJECTS, establishmentInvoke } from "@/lib/establishment";
import { db, fmtDate, PageTitle, useT } from "@/views/admin/adminShared";
import { type Credential, CredentialsDialog, downloadCsv, Empty, Field, FormDialog, Loadable, matches, selectCls, TextField, useRpc } from "./dirShared";

export interface DirTeacher {
  id: string; name: string; email: string; avatar_url: string | null; phone: string | null; subject: string | null;
  status: string; suspended_reason: string | null; last_sign_in_at: string | null; created_at: string; denied: number;
  rooms: { id: string; name: string; class_id: string | null; subject: string | null; archived: boolean }[];
  students: number; courses: number; exercises: number; quizzes: number; documents: number; to_grade: number;
}

export function MemberStatus({ status }: { status: string }) {
  const { L } = useT();
  if (status === "active") return null;
  return (
    <span className="whitespace-nowrap rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800 dark:bg-red-900/40 dark:text-red-300">
      {status === "deleted" ? L("Retiré, classes à réaffecter", "محذوف، أقسام يجب إسنادها", "Removed, classes to reassign") : L("Suspendu", "موقوف", "Suspended")}
    </span>
  );
}

/** Matière : liste proposée, ou saisie libre */
export function SubjectInput({ id, value, onChange, label, required }: { id: string; value: string; onChange: (v: string) => void; label?: string; required?: boolean }) {
  const { L } = useT();
  return (
    <Field id={id} label={label || L("Matière", "المادة", "Subject")}>
      <Input id={id} list={`${id}-list`} value={value} required={required} maxLength={60} onChange={(e) => onChange(e.target.value)} placeholder={L("Nom de la matière", "اسم المادة", "Subject name")} />
      <datalist id={`${id}-list`}>{EST_SUBJECTS.map((s) => <option key={s.label[0]} value={L(...s.label)} />)}</datalist>
    </Field>
  );
}

/** Création d'un professeur, ou de plusieurs à la fois (une ligne par professeur) */
function CreateTeachers({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (c: Credential[]) => void }) {
  const { L, rtl } = useT();
  const empty = { name: "", email: "", phone: "", subject: "", password: "" };
  const [tab, setTab] = useState("one");
  const [f, setF] = useState(empty);
  const [bulk, setBulk] = useState("");
  const [busy, setBusy] = useState(false);
  const lines = useMemo(() => bulk.split("\n").map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((l) => l.some(Boolean))
    .map(([name = "", email = "", subject = "", phone = ""]) => ({ name, email, subject, phone, ok: !!name && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) })), [bulk]);
  const bad = lines.filter((l) => !l.ok).length;

  const submit = async () => {
    const members = tab === "one" ? [f] : lines;
    if (tab !== "one" && (!lines.length || bad)) { toast.error(L("Vérifiez chaque ligne : nom et e-mail obligatoires.", "تحقق من كل سطر: الاسم والبريد إلزاميان.", "Check every line: name and email are required.")); return; }
    setBusy(true);
    const done: Credential[] = [];
    const errors: { name: string; error: string }[] = [];
    for (let i = 0; i < members.length; i += 20) {
      const { data, error } = await establishmentInvoke("create_members", { role: "teacher", members: members.slice(i, i + 20) });
      if (error) { errors.push({ name: "", error }); break; }
      (data.created || []).forEach((c: any) => done.push({ name: c.name, login: c.email, password: c.password, phone: members.find((m) => m.email.toLowerCase() === c.email)?.phone }));
      errors.push(...(data.errors || []));
    }
    setBusy(false);
    errors.slice(0, 5).forEach((e) => toast.error([e.name, e.error].filter(Boolean).join(" : ")));
    if (done.length) {
      setF(empty);
      setBulk("");
      onDone(done);
    }
  };

  return (
    <FormDialog open={open} onClose={onClose} busy={busy} onSubmit={() => void submit()}
      title={L("Nouveau professeur", "أستاذ جديد", "New teacher")}
      description={L("Un mot de passe provisoire est créé ; le professeur le change à sa première connexion.", "يتم إنشاء كلمة مرور مؤقتة يغيرها الأستاذ عند أول دخول.", "A temporary password is created; the teacher changes it at first login.")}
      submitLabel={tab === "one" || !lines.length ? L("Créer le compte", "إنشاء الحساب", "Create account") : L(`Créer ${lines.length} comptes`, `إنشاء ${lines.length} حسابات`, `Create ${lines.length} accounts`)}>
      <Tabs dir={rtl ? "rtl" : "ltr"} value={tab} onValueChange={setTab}>
        <TabsList className="w-full"><TabsTrigger className="flex-1" value="one">{L("Un professeur", "أستاذ واحد", "One teacher")}</TabsTrigger><TabsTrigger className="flex-1" value="many">{L("Plusieurs", "عدة أساتذة", "Several")}</TabsTrigger></TabsList>
        <TabsContent value="one" className="grid gap-4 pt-3 sm:grid-cols-2">
          <TextField id="t-name" label={L("Nom complet", "الاسم الكامل", "Full name")} value={f.name} onChange={(v) => setF({ ...f, name: v })} required={tab === "one"} />
          <TextField id="t-email" type="email" dir="ltr" label={L("E-mail (identifiant)", "البريد الإلكتروني (المعرف)", "Email (login)")} value={f.email} onChange={(v) => setF({ ...f, email: v })} required={tab === "one"} />
          <SubjectInput id="t-subject" value={f.subject} onChange={(v) => setF({ ...f, subject: v })} />
          <TextField id="t-phone" type="tel" dir="ltr" label={L("Téléphone", "الهاتف", "Phone")} value={f.phone} onChange={(v) => setF({ ...f, phone: v })} />
          <TextField id="t-pass" className="sm:col-span-2" dir="ltr" autoComplete="off" label={L("Mot de passe provisoire (facultatif)", "كلمة المرور المؤقتة (اختياري)", "Temporary password (optional)")} hint={L("Laissez vide pour le générer.", "اتركه فارغا لتوليده.", "Leave empty to generate it.")} value={f.password} onChange={(v) => setF({ ...f, password: v })} />
        </TabsContent>
        <TabsContent value="many" className="pt-3">
          <Field id="t-bulk" label={L("Un professeur par ligne : nom ; e-mail ; matière ; téléphone", "أستاذ في كل سطر: الاسم ; البريد ; المادة ; الهاتف", "One teacher per line: name ; email ; subject ; phone")}
            hint={lines.length ? L(`${lines.length} ligne(s) lue(s)${bad ? `, ${bad} à corriger` : ""}`, `${lines.length} سطر${bad ? `، ${bad} للتصحيح` : ""}`, `${lines.length} line(s) read${bad ? `, ${bad} to fix` : ""}`) : L("Vous pouvez coller les colonnes directement depuis Excel.", "يمكنك لصق الأعمدة مباشرة من Excel.", "You can paste columns straight from Excel.")}>
            <Textarea id="t-bulk" dir="ltr" rows={8} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={"Amina Idrissi ; amina@ecole.ma ; Français ; 0600000000"} />
          </Field>
        </TabsContent>
      </Tabs>
    </FormDialog>
  );
}

/** Mêmes habilitations pour plusieurs professeurs */
function BulkPermissions({ teachers, onClose, onDone }: { teachers: DirTeacher[]; onClose: () => void; onDone: () => void }) {
  const { L } = useT();
  const est = useRpc<any>("dir_establishment");
  const [open, setOpen] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const available: string[] = est.data?.features || [];
  const value = open ?? available.filter((k) => !(est.data?.default_denied || []).includes(k));
  const submit = async () => {
    setBusy(true);
    const { error } = await db.rpc("dir_set_teacher_permissions", { p_teachers: teachers.map((t) => t.id), p_denied: available.filter((k) => !value.includes(k)) });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Habilitations enregistrées", "تم حفظ الصلاحيات", "Permissions saved"));
    onDone();
  };
  return (
    <FormDialog wide open onClose={onClose} busy={busy} disabled={!est.data} onSubmit={() => void submit()} submitLabel={L("Appliquer", "تطبيق", "Apply")}
      title={L(`Habilitations de ${teachers.length} professeur(s)`, `صلاحيات ${teachers.length} أستاذ`, `Permissions of ${teachers.length} teacher(s)`)}
      description={L("Ce choix remplace les réglages actuels des professeurs sélectionnés.", "يعوض هذا الاختيار الإعدادات الحالية للأساتذة المحددين.", "This replaces the current settings of the selected teachers.")}>
      <Loadable q={est}><FeaturePicker id="bulk" available={available} value={value} onChange={setOpen} /></Loadable>
    </FormDialog>
  );
}

export default function DirTeachers() {
  const { L, lang } = useT();
  const { dirCan } = useAccess();
  const q = useRpc<DirTeacher[]>("dir_teachers");
  const [search, setSearch] = useState("");
  const [state, setState] = useState("");
  const [create, setCreate] = useState(false);
  const [creds, setCreds] = useState<Credential[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [bulk, setBulk] = useState(false);
  const canManage = dirCan("dir.teachers.manage");
  const canPerms = dirCan("dir.teachers.permissions");

  const all = q.data || [];
  const rows = all.filter((t) => matches(search, t.name, t.email, t.subject) && (!state
    || (state === "suspended" && t.status !== "active") || (state === "never" && !t.last_sign_in_at)
    || (state === "noclass" && !t.rooms.some((r) => !r.archived)) || (state === "tograde" && t.to_grade > 0)));
  const selected = all.filter((t) => picked.includes(t.id));

  const exportCsv = () => downloadCsv(L("professeurs", "الأساتذة", "teachers"),
    [L("Nom", "الاسم", "Name"), "E-mail", L("Matière", "المادة", "Subject"), L("Téléphone", "الهاتف", "Phone"), L("Classes", "الأقسام", "Classes"), L("Élèves", "التلاميذ", "Students"), L("Cours", "الدروس", "Courses"), L("Exercices", "التمارين", "Exercises"), L("Quiz et examens", "الاختبارات", "Quizzes & exams"), L("Dernière connexion", "آخر دخول", "Last login")],
    rows.map((t) => [t.name, t.email, t.subject, t.phone, t.rooms.filter((r) => !r.archived).map((r) => r.name).join(", "), t.students, t.courses, t.exercises, t.quizzes, t.last_sign_in_at ? fmtDate(t.last_sign_in_at, lang) : ""]));

  return (
    <div>
      <PageTitle title={L("Professeurs", "الأساتذة", "Teachers")} subtitle={L("Comptes, activité et habilitations.", "الحسابات والنشاط والصلاحيات.", "Accounts, activity and permissions.")}
        actions={canManage && <Button className="gap-1.5" onClick={() => setCreate(true)}><Plus className="h-4 w-4" />{L("Nouveau professeur", "أستاذ جديد", "New teacher")}</Button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-3 h-4 w-4 text-muted-foreground ltr:left-3 rtl:right-3" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} className="ps-9" aria-label={L("Rechercher", "بحث", "Search")} placeholder={L("Nom, e-mail ou matière", "الاسم أو البريد أو المادة", "Name, email or subject")} />
        </div>
        <select value={state} onChange={(e) => setState(e.target.value)} className={`${selectCls} !w-auto`} aria-label={L("Filtre", "تصفية", "Filter")}>
          <option value="">{L("Tous", "الكل", "All")}</option>
          <option value="noclass">{L("Sans classe", "بدون قسم", "Without a class")}</option>
          <option value="never">{L("Jamais connectés", "لم يتصلوا قط", "Never logged in")}</option>
          <option value="tograde">{L("Copies à corriger", "أوراق للتصحيح", "Work to grade")}</option>
          <option value="suspended">{L("Suspendus ou retirés", "موقوفون أو محذوفون", "Suspended or removed")}</option>
        </select>
        <Button variant="outline" className="gap-1.5" disabled={!rows.length} onClick={exportCsv}><Download className="h-4 w-4" />CSV</Button>
      </div>
      {picked.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-accent/50 px-3 py-2 text-sm">
          <span className="font-medium">{L(`${picked.length} sélectionné(s)`, `${picked.length} محدد`, `${picked.length} selected`)}</span>
          <Button size="sm" className="gap-1.5" onClick={() => setBulk(true)}><SlidersHorizontal className="h-4 w-4" />{L("Régler les habilitations", "ضبط الصلاحيات", "Set permissions")}</Button>
          <Button size="sm" variant="ghost" onClick={() => setPicked([])}>{L("Annuler", "إلغاء", "Clear")}</Button>
        </div>
      )}
      <Loadable q={q}>
        {rows.length === 0 ? (
          <Empty icon={Users} action={canManage && !all.length && <Button onClick={() => setCreate(true)}>{L("Créer le premier professeur", "إنشاء أول أستاذ", "Create the first teacher")}</Button>}>
            {all.length ? L("Aucun professeur ne correspond.", "لا يوجد أستاذ مطابق.", "No matching teacher.") : L("Aucun professeur pour le moment.", "لا يوجد أساتذة بعد.", "No teachers yet.")}
          </Empty>
        ) : (
          <ul className="divide-y rounded-lg border bg-card">
            {rows.map((t) => {
              const rooms = t.rooms.filter((r) => !r.archived);
              return (
                <li key={t.id} className="flex items-start gap-3 px-4 py-3">
                  {canPerms && <input type="checkbox" disabled={t.status === "deleted"} className="mt-1 h-5 w-5 flex-shrink-0 accent-primary" checked={picked.includes(t.id)} aria-label={L(`Sélectionner ${t.name}`, `تحديد ${t.name}`, `Select ${t.name}`)}
                    onChange={(e) => setPicked(e.target.checked ? [...picked, t.id] : picked.filter((x) => x !== t.id))} />}
                  <Link to={`/direction/teachers/${t.id}`} className="group grid min-w-0 flex-1 gap-x-4 gap-y-1 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]">
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-semibold group-hover:text-primary">{t.name}<MemberStatus status={t.status} /></span>
                      <span className="block truncate text-xs text-muted-foreground">{[t.subject, t.email].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="min-w-0 text-xs text-muted-foreground">
                      <span className="block truncate">{rooms.length ? <bdi>{rooms.map((r) => r.name).join(", ")}</bdi> : L("Aucune classe", "بدون قسم", "No class")}</span>
                      <span>{t.last_sign_in_at ? L(`Connexion : ${fmtDate(t.last_sign_in_at, lang)}`, `الدخول: ${fmtDate(t.last_sign_in_at, lang)}`, `Login: ${fmtDate(t.last_sign_in_at, lang)}`) : L("Jamais connecté", "لم يتصل قط", "Never logged in")}</span>
                    </span>
                    <span className="flex flex-wrap gap-x-3 text-xs tabular-nums text-muted-foreground md:justify-end md:text-end">
                      <span><b className="text-foreground">{t.courses}</b> {L("cours", "درس", "courses")}</span>
                      <span><b className="text-foreground">{t.exercises}</b> {L("exercices", "تمرين", "exercises")}</span>
                      <span><b className="text-foreground">{t.quizzes}</b> {L("quiz", "اختبار", "quizzes")}</span>
                      <span><b className="text-foreground">{t.students}</b> {L("élèves", "تلميذ", "students")}</span>
                      {t.to_grade > 0 && <span className="font-semibold text-amber-700 dark:text-amber-400">{t.to_grade} {L("à corriger", "للتصحيح", "to grade")}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Loadable>
      {q.loading && q.data && <Loader2 className="mx-auto mt-4 h-4 w-4 animate-spin text-muted-foreground" />}
      <CreateTeachers open={create} onClose={() => setCreate(false)} onDone={(c) => { setCreate(false); setCreds(c); void q.reload(); }} />
      <CredentialsDialog items={creds} onClose={() => setCreds(null)} />
      {bulk && <BulkPermissions teachers={selected} onClose={() => setBulk(false)} onDone={() => { setBulk(false); setPicked([]); void q.reload(); }} />}
    </div>
  );
}
