import { useState } from "react";
import { KeyRound, Pencil, Phone, Plus, ShieldOff, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { establishmentInvoke } from "@/lib/establishment";
import { useConfirm } from "@/views/admin/ConfirmDialog";
import { db, fmtDate, useT } from "@/views/admin/adminShared";
import { dayMonth, WEEKDAYS } from "@/lib/transport/format";
import type { Driver } from "@/lib/transport/types";
import type { TabProps } from "../DirTransport";
import { type Credential, CredentialsDialog, Empty, FormDialog, TextField } from "../dirShared";
import { MemberStatus } from "../DirTeachers";
import { Expiry } from "./VehiclesTab";

type Form = { id: string | null; name: string; username: string; phone: string; licence_no: string; licence_until: string };
const suggest = (name: string) => name.toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]/g, "").trim().split(/\s+/).filter(Boolean).slice(0, 2).join(".");

/** Comptes des chauffeurs, ou des accompagnateurs et accompagnatrices */
export function DriversTab({ data, manage, reload, escort = false }: TabProps & { escort?: boolean }) {
  const { L, lang } = useT();
  const people = escort ? data.escorts || [] : data.drivers;
  const T = <X,>(driver: X, other: X) => (escort ? other : driver);
  const { ask, dialog } = useConfirm();
  const [f, setF] = useState<Form | null>(null);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [creds, setCreds] = useState<Credential[] | null>(null);
  const url = `${window.location.origin}/driver`;

  const save = async () => {
    if (!f) return;
    setBusy(true);
    const r = f.id ? await establishmentInvoke("update_member", { user_id: f.id, name: f.name, phone: f.phone }) : await establishmentInvoke("create_driver", { name: f.name, username: f.username, phone: f.phone, role: escort ? "escort" : "driver" });
    if (r.error) { setBusy(false); toast.error(r.error); return; }
    const id = f.id || r.data.created.user_id;
    const { error } = escort ? { error: null } : await db.rpc("dir_transport_save_driver", { p_user: id, p: { licence_no: f.licence_no, licence_until: f.licence_until } });
    setBusy(false);
    if (error) toast.error(error.message);
    if (!f.id) setCreds([{ name: f.name, login: r.data.created.username, password: r.data.created.password, phone: f.phone }]);
    setF(null);
    await reload();
  };
  const call = async (action: string, body: Record<string, unknown>, done: string) => {
    const { data: d, error } = await establishmentInvoke(action, body);
    if (error) { toast.error(error); return null; }
    toast.success(done);
    await reload();
    return d;
  };
  const add = manage && <Button className="gap-1.5" onClick={() => { setTouched(false); setF({ id: null, name: "", username: "", phone: "", licence_no: "", licence_until: "" }); }}><Plus className="h-4 w-4" />{T(L("Nouveau chauffeur", "سائق جديد", "New driver"), L("Nouvel accompagnateur", "مرافق جديد", "New escort"))}</Button>;
  const reset = (d: Driver) => ask({ title: L(`Nouveau mot de passe pour ${d.name} ?`, `كلمة مرور جديدة لـ ${d.name}؟`, `New password for ${d.name}?`), description: L("L'ancien ne marchera plus.", "لن تعمل القديمة بعد الآن.", "The old one will stop working."), confirmLabel: L("Créer", "إنشاء", "Create"),
    onConfirm: async () => { const r = await call("reset_password", { user_id: d.id }, L("Mot de passe changé", "تم تغيير كلمة المرور", "Password changed")); if (r) setCreds([{ name: d.name, login: d.username, password: r.password, phone: d.phone }]); return !!r; } });
  return (
    <div>
      {people.length > 0 && <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-muted-foreground">{T(L("Les chauffeurs se connectent sur", "يتصل السائقون عبر", "Drivers log in at"), L("Les accompagnateurs se connectent sur", "يتصل المرافقون عبر", "Escorts log in at"))} <b dir="ltr" className="text-foreground">{url}</b></p>{add}</div>}
      {people.length === 0 ? <Empty icon={UserRound} action={add}>{T(L("Chaque chauffeur reçoit un identifiant simple, sans adresse e-mail.", "يتوصل كل سائق بمعرف بسيط دون بريد إلكتروني.", "Each driver gets a simple login, no email needed."), L("L'accompagnateur ou l'accompagnatrice voit ses jours de travail, ses circuits et ses élèves, et coche les montées pendant le trajet.", "يرى المرافق أو المرافقة أيام العمل والمسارات والتلاميذ، ويسجل الصعود خلال الرحلة.", "The escort sees their working days, routes and students, and ticks boardings during the trip."))}</Empty> : (
        <ul className="divide-y rounded-lg border bg-card">
          {people.map((d) => {
            const circuits = data.circuits.filter((c) => (escort ? c.escort_id : c.driver_id) === d.id);
            const days = Array.from(new Set(circuits.flatMap((c) => c.runs.flatMap((x) => x.weekdays)))).sort();
            const away = (data.staff_absences || []).filter((a) => a.user_id === d.id);
            const vehicles = Array.from(new Set(circuits.map((c) => data.vehicles.find((v) => v.id === c.vehicle_id)?.name).filter(Boolean)));
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-[12rem] flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">{d.name}<MemberStatus status={d.status} /></p>
                  <p className="text-xs text-muted-foreground"><span dir="ltr">{d.username}</span> · {d.last_sign_in_at ? `${L("Dernière connexion", "آخر دخول", "Last login")} ${fmtDate(d.last_sign_in_at, lang)}` : L("Jamais connecté", "لم يتصل قط", "Never logged in")}</p>
                  {away.length > 0 && <p className="mt-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">{L("Absence signalée :", "غياب مصرح به:", "Absence reported:")} {away.map((a) => dayMonth(`${a.day}T12:00:00Z`) + (a.note ? ` (${a.note})` : "")).join(", ")}</p>}
                  {!escort && <Expiry label={L("Permis", "رخصة السياقة", "Licence")} date={d.licence_until} today={data.today} />}
                </div>
                <p className="min-w-[10rem] flex-1 text-xs text-muted-foreground">{circuits.length ? <>{circuits.map((c) => c.name).join(", ")}<span className="block">{vehicles.join(", ") || L("sans véhicule", "بدون مركبة", "no vehicle")}</span><span className="block">{days.map((x) => L(...WEEKDAYS[x - 1])).join(", ")}</span></> : L("Aucun circuit", "لا مسار", "No route")}</p>
                <div className="flex items-center">
                  {d.phone && <Button asChild size="icon" variant="ghost" className="h-9 w-9"><a href={`tel:${d.phone}`} aria-label={L(`Appeler ${d.name}`, `اتصل بـ ${d.name}`, `Call ${d.name}`)}><Phone className="h-4 w-4" /></a></Button>}
                  {manage && <>
                    <Button size="icon" variant="ghost" className="h-9 w-9" title={L("Modifier", "تعديل", "Edit")} aria-label={L("Modifier", "تعديل", "Edit")} onClick={() => setF({ id: d.id, name: d.name, username: d.username, phone: d.phone || "", licence_no: d.licence_no || "", licence_until: d.licence_until || "" })}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" className="h-9 w-9" title={L("Nouveau mot de passe", "كلمة مرور جديدة", "New password")} aria-label={L("Nouveau mot de passe", "كلمة مرور جديدة", "New password")} onClick={() => reset(d)}><KeyRound className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" className="h-9 w-9" title={d.status === "active" ? L("Suspendre", "توقيف", "Suspend") : L("Réactiver", "إعادة التفعيل", "Reactivate")} aria-label={d.status === "active" ? L("Suspendre", "توقيف", "Suspend") : L("Réactiver", "إعادة التفعيل", "Reactivate")}
                      onClick={() => void call("set_status", { user_id: d.id, status: d.status === "active" ? "suspended" : "active" }, L("Enregistré", "تم الحفظ", "Saved"))}>{d.status === "active" ? <ShieldOff className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}</Button>
                    <Button size="icon" variant="ghost" className="h-9 w-9 text-destructive" title={L("Retirer", "حذف", "Remove")} aria-label={L("Retirer", "حذف", "Remove")} onClick={() => ask({ title: L(`Retirer ${d.name} ?`, `حذف ${d.name}؟`, `Remove ${d.name}?`), description: L("Son compte est fermé définitivement. L'historique de ses trajets est gardé.", "يغلق حسابه نهائيا. يحتفظ بسجل رحلاته.", "The account is closed for good. The trip history is kept."), destructive: true, confirmLabel: L("Retirer", "حذف", "Remove"),
                      onConfirm: async () => !!(await call("remove_member", { user_id: d.id }, L("Compte retiré", "تم حذف الحساب", "Account removed"))) })}><Trash2 className="h-4 w-4" /></Button>
                  </>}
                </div>
              </li>);
          })}
        </ul>)}
      <FormDialog open={!!f} onClose={() => setF(null)} busy={busy} onSubmit={() => void save()} submitLabel={f?.id ? L("Enregistrer", "حفظ", "Save") : L("Créer le compte", "إنشاء الحساب", "Create account")} title={f?.id ? T(L("Modifier le chauffeur", "تعديل السائق", "Edit driver"), L("Modifier l'accompagnateur", "تعديل المرافق", "Edit escort")) : T(L("Nouveau chauffeur", "سائق جديد", "New driver"), L("Nouvel accompagnateur ou accompagnatrice", "مرافق أو مرافقة جديدة", "New escort"))}
        description={f?.id ? undefined : L("Un mot de passe provisoire est créé ; il est changé à la première connexion.", "يتم إنشاء كلمة مرور مؤقتة تُغير عند أول دخول.", "A temporary password is created; it is changed at first login.")}>
        {f && <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="d-n" label={L("Nom complet", "الاسم الكامل", "Full name")} required maxLength={120} value={f.name} onChange={(v) => setF({ ...f, name: v, username: f.id || touched ? f.username : suggest(v) })} />
          <TextField id="d-u" dir="ltr" label={L("Identifiant", "المعرف", "Login")} required disabled={!!f.id} pattern="[a-z0-9][a-z0-9._\-]{2,39}" hint={f.id ? undefined : L("Lettres sans accent, chiffres, point ou tiret.", "حروف لاتينية وأرقام ونقطة أو شرطة.", "Plain letters, digits, dot or dash.")} value={f.username} onChange={(v) => { setTouched(true); setF({ ...f, username: v.toLowerCase() }); }} />
          <TextField id="d-p" type="tel" dir="ltr" label={L("Téléphone", "الهاتف", "Phone")} value={f.phone} onChange={(v) => setF({ ...f, phone: v })} />
          {!escort && <><TextField id="d-l" dir="ltr" label={L("Numéro du permis", "رقم رخصة السياقة", "Licence number")} value={f.licence_no} onChange={(v) => setF({ ...f, licence_no: v })} />
          <TextField id="d-e" type="date" label={L("Permis valable jusqu'au", "الرخصة صالحة إلى", "Licence valid until")} value={f.licence_until} onChange={(v) => setF({ ...f, licence_until: v })} /></>}
        </div>}
      </FormDialog>
      <CredentialsDialog items={creds} url={url} onClose={() => setCreds(null)} />
      {dialog}
    </div>
  );
}
