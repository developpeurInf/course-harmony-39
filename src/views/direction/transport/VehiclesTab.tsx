import { useState } from "react";
import { AlertTriangle, BusFront, Copy, Pencil, Plus, Satellite, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useConfirm } from "@/views/admin/ConfirmDialog";
import { copyWithToast, db, fmtDate, useT } from "@/views/admin/adminShared";
import { cn } from "@/lib/utils";
import { ago } from "@/lib/transport/format";
import type { Vehicle } from "@/lib/transport/types";
import type { TabProps } from "../DirTransport";
import { Empty, Field, FormDialog, TextField } from "../dirShared";

export const COLORS = ["#f59e0b", "#2563eb", "#dc2626", "#059669", "#7c3aed", "#db2777", "#0891b2", "#65a30d", "#ea580c", "#475569"];

export function ColorDots({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return <div className="flex flex-wrap gap-2">{COLORS.map((c) => <button key={c} type="button" aria-label={c} aria-pressed={c === value} onClick={() => onChange(c)} className="h-8 w-8 rounded-full border-2" style={{ background: c, borderColor: c === value ? "hsl(var(--foreground))" : "transparent" }} />)}</div>;
}

/** Date limite d'un document : rouge si dépassée, orange à moins de 30 jours */
export function Expiry({ label, date, today }: { label: string; date: string | null; today: string }) {
  const { L, lang } = useT();
  if (!date) return <span className="text-xs text-muted-foreground">{label} : {L("non renseigné", "غير محدد", "not set")}</span>;
  const days = Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs", days < 0 ? "font-semibold text-red-700 dark:text-red-400" : days <= 30 ? "font-semibold text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>
      {days <= 30 && <AlertTriangle className="h-3 w-3" />}{label} : {fmtDate(date, lang)}{days < 0 ? ` (${L("expiré", "منتهي", "expired")})` : days <= 30 ? ` (${L(`${days} j`, `${days} يوم`, `${days} d`)})` : ""}
    </span>);
}

type Form = { id: string | null; name: string; plate: string; brand: string; color: string; seats: string; insurance_until: string; inspection_until: string; note: string };

function DeviceDialog({ vehicle, onClose, reload }: { vehicle: Vehicle; onClose: () => void; reload: () => Promise<void> }) {
  const { L, rtl } = useT();
  const [key, setKey] = useState(vehicle.device_key);
  const [busy, setBusy] = useState(false);
  const url = `${window.location.origin}/api/gps`;
  const set = async (on: boolean) => {
    setBusy(true);
    const { data, error } = await db.rpc("dir_transport_device", { p_vehicle: vehicle.id, p_on: on });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setKey(data);
    await reload();
  };
  const line = (label: string, value: string) => (
    <div className="rounded-md border bg-muted/40 p-2.5"><p className="text-xs text-muted-foreground">{label}</p><div className="flex items-center gap-2"><code dir="ltr" className="min-w-0 flex-1 break-all text-xs">{value}</code><Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label={L("Copier", "نسخ", "Copy")} onClick={() => void copyWithToast(value, L)}><Copy className="h-3.5 w-3.5" /></Button></div></div>);
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent dir={rtl ? "rtl" : "ltr"} className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>{L("Suivi GPS", "تتبع GPS", "GPS tracking")} · {vehicle.name}</DialogTitle>
          <DialogDescription>{L("Sans rien acheter, le téléphone du chauffeur envoie la position pendant ses trajets, écran allumé. Un boîtier GPS suit aussi le véhicule en dehors des trajets.", "بدون شراء أي شيء، يرسل هاتف السائق الموقع خلال رحلاته والشاشة مضاءة. أما جهاز GPS فيتتبع المركبة خارج الرحلات أيضا.", "With nothing to buy, the driver's phone sends its position during trips, with the screen on. A GPS unit also tracks the vehicle between trips.")}</DialogDescription></DialogHeader>
        {key ? (
          <div className="space-y-3 text-sm">
            {line(L("Adresse du serveur", "عنوان الخادم", "Server address"), url)}
            {line(L("Identifiant de l'appareil (secret)", "معرف الجهاز (سري)", "Device identifier (secret)"), key)}
            <div className="space-y-2 text-muted-foreground">
              <p><b className="text-foreground">{L("Boîtier GPS", "جهاز GPS", "GPS unit")}</b><br />{L("Donnez ces deux informations à l'installateur. Le boîtier doit savoir envoyer sa position par HTTP au format « OsmAnd ». Demandez-le avant l'achat.", "أعط هاتين المعلومتين للمركب. يجب أن يدعم الجهاز إرسال الموقع عبر HTTP بصيغة «OsmAnd». اسأل عن ذلك قبل الشراء.", "Give both to the installer. The unit must be able to send its position over HTTP in \"OsmAnd\" format. Ask before you buy.")}</p>
              <p><b className="text-foreground">{L("Ou un téléphone laissé dans le véhicule", "أو هاتف يترك في المركبة", "Or a phone left in the vehicle")}</b><br />{L("Installez l'application gratuite Traccar Client, collez l'adresse et l'identifiant, puis activez le suivi. Elle marche écran éteint.", "ثبت التطبيق المجاني Traccar Client، والصق العنوان والمعرف، ثم فعل التتبع. يعمل والشاشة مطفأة.", "Install the free Traccar Client app, paste the address and identifier, then turn tracking on. It works with the screen off.")}</p>
            </div>
            <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={busy} onClick={() => void set(true)}>{L("Nouvelle clé", "مفتاح جديد", "New key")}</Button><Button variant="outline" size="sm" className="text-destructive" disabled={busy} onClick={() => void set(false)}>{L("Retirer le boîtier", "إزالة الجهاز", "Remove the unit")}</Button></div>
          </div>
        ) : <Button disabled={busy} className="gap-1.5" onClick={() => void set(true)}><Satellite className="h-4 w-4" />{L("Relier un boîtier GPS", "ربط جهاز GPS", "Connect a GPS unit")}</Button>}
      </DialogContent>
    </Dialog>
  );
}

export function VehiclesTab({ data, manage, reload, now }: TabProps & { now: number }) {
  const { L } = useT();
  const { ask, dialog } = useConfirm();
  const [f, setF] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [device, setDevice] = useState<Vehicle | null>(null);
  const blank = () => setF({ id: null, name: "", plate: "", brand: "", color: COLORS[data.vehicles.length % COLORS.length], seats: "20", insurance_until: "", inspection_until: "", note: "" });
  const save = async () => {
    if (!f) return;
    setBusy(true);
    const { error } = await db.rpc("dir_transport_save_vehicle", { p_id: f.id, p: { ...f, seats: Number(f.seats) } });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setF(null);
    await reload();
  };
  const remove = (v: Vehicle) => ask({ title: L(`Retirer ${v.name} ?`, `حذف ${v.name}؟`, `Remove ${v.name}?`), description: L("Ses circuits restent, sans véhicule. L'historique de ses trajets est gardé.", "تبقى مساراته بدون مركبة. يحتفظ بسجل رحلاته.", "Its routes stay, without a vehicle. Its trip history is kept."), destructive: true, confirmLabel: L("Retirer", "حذف", "Remove"),
    onConfirm: async () => { const { error } = await db.rpc("dir_transport_delete_vehicle", { p_id: v.id }); if (error) toast.error(error.message); await reload(); return !error; } });
  const add = manage && <Button className="gap-1.5" onClick={blank}><Plus className="h-4 w-4" />{L("Nouveau véhicule", "مركبة جديدة", "New vehicle")}</Button>;
  return (
    <div>
      {data.vehicles.length > 0 && <div className="mb-3 flex justify-end">{add}</div>}
      {data.vehicles.length === 0 ? <Empty icon={BusFront} action={add}>{L("Ajoutez vos bus et minibus : places, assurance et visite technique.", "أضف الحافلات والحافلات الصغيرة: المقاعد والتأمين والفحص التقني.", "Add your buses and minibuses: seats, insurance and inspection.")}</Empty> : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.vehicles.map((v) => {
            const circuits = data.circuits.filter((c) => c.vehicle_id === v.id);
            const drivers = Array.from(new Set(circuits.map((c) => data.drivers.find((d) => d.id === c.driver_id)?.name).filter(Boolean)));
            return (
              <li key={v.id} className="flex flex-col rounded-lg border bg-card p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white" style={{ background: v.color }}><BusFront className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1"><p className="truncate font-semibold">{v.name}</p><p className="truncate text-xs text-muted-foreground" dir="auto">{[v.plate, v.brand].filter(Boolean).join(" · ") || "—"}</p></div>
                  <span className="text-sm"><b className="tabular-nums">{v.seats}</b> <span className="text-xs text-muted-foreground">{L("places", "مقعد", "seats")}</span></span>
                </div>
                <div className="mt-3 flex flex-1 flex-col gap-1">
                  <Expiry label={L("Assurance", "التأمين", "Insurance")} date={v.insurance_until} today={data.today} />
                  <Expiry label={L("Visite technique", "الفحص التقني", "Inspection")} date={v.inspection_until} today={data.today} />
                  <span className="text-xs text-muted-foreground">{L("Circuits", "المسارات", "Routes")} : {circuits.map((c) => c.name).join(", ") || "—"}</span>
                  <span className="text-xs text-muted-foreground">{L("Chauffeurs", "السائقون", "Drivers")} : {drivers.join(", ") || "—"}</span>
                  <span className="text-xs text-muted-foreground">{v.device ? L("Boîtier GPS relié", "جهاز GPS مرتبط", "GPS unit connected") : L("Suivi par le téléphone du chauffeur", "التتبع عبر هاتف السائق", "Tracked by the driver's phone")} · {ago(v.at, now, L)}</span>
                </div>
                {manage && <div className="mt-3 flex gap-1 border-t pt-2">
                  <Button size="sm" variant="ghost" className="gap-1.5" onClick={() => setF({ id: v.id, name: v.name, plate: v.plate || "", brand: v.brand || "", color: v.color, seats: String(v.seats), insurance_until: v.insurance_until || "", inspection_until: v.inspection_until || "", note: v.note || "" })}><Pencil className="h-3.5 w-3.5" />{L("Modifier", "تعديل", "Edit")}</Button>
                  <Button size="sm" variant="ghost" className="gap-1.5" onClick={() => setDevice(v)}><Satellite className="h-3.5 w-3.5" />GPS</Button>
                  <Button size="icon" variant="ghost" className="ms-auto h-9 w-9 text-destructive" aria-label={L(`Retirer ${v.name}`, `حذف ${v.name}`, `Remove ${v.name}`)} onClick={() => remove(v)}><Trash2 className="h-4 w-4" /></Button>
                </div>}
              </li>);
          })}
        </ul>)}
      <FormDialog open={!!f} onClose={() => setF(null)} busy={busy} onSubmit={() => void save()} submitLabel={L("Enregistrer", "حفظ", "Save")} title={f?.id ? L("Modifier le véhicule", "تعديل المركبة", "Edit vehicle") : L("Nouveau véhicule", "مركبة جديدة", "New vehicle")}>
        {f && <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="v-n" label={L("Nom", "الاسم", "Name")} placeholder={L("Bus 1", "حافلة 1", "Bus 1")} required maxLength={60} value={f.name} onChange={(v) => setF({ ...f, name: v })} />
          <TextField id="v-s" type="number" min={1} max={120} required label={L("Places pour les élèves", "المقاعد المخصصة للتلاميذ", "Seats for students")} value={f.seats} onChange={(v) => setF({ ...f, seats: v })} />
          <TextField id="v-p" label={L("Immatriculation", "رقم التسجيل", "Plate number")} dir="auto" value={f.plate} onChange={(v) => setF({ ...f, plate: v })} />
          <TextField id="v-b" label={L("Marque et modèle", "النوع والطراز", "Make and model")} value={f.brand} onChange={(v) => setF({ ...f, brand: v })} />
          <TextField id="v-i" type="date" label={L("Assurance valable jusqu'au", "التأمين صالح إلى", "Insurance valid until")} value={f.insurance_until} onChange={(v) => setF({ ...f, insurance_until: v })} />
          <TextField id="v-t" type="date" label={L("Visite technique valable jusqu'au", "الفحص التقني صالح إلى", "Inspection valid until")} value={f.inspection_until} onChange={(v) => setF({ ...f, inspection_until: v })} />
          <Field id="v-c" className="sm:col-span-2" label={L("Couleur sur la carte", "اللون على الخريطة", "Colour on the map")}><ColorDots value={f.color} onChange={(c) => setF({ ...f, color: c })} /></Field>
        </div>}
      </FormDialog>
      {device && <DeviceDialog vehicle={device} onClose={() => setDevice(null)} reload={reload} />}
      {dialog}
    </div>
  );
}
