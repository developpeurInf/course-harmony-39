import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { LocationPicker } from "@/components/transport/LocationPicker";
import { db, useT } from "@/views/admin/adminShared";
import type { TabProps } from "../DirTransport";
import { Panel, TextField } from "../dirShared";

export function SettingsTab({ data, reload }: TabProps) {
  const { L } = useT();
  const [s, setS] = useState(data.settings);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const { error } = await db.rpc("dir_transport_save_settings", { p: s });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Réglages enregistrés", "تم حفظ الإعدادات", "Settings saved"));
    await reload();
  };
  const num = (k: "near_min" | "margin_min" | "speed_limit" | "wait_min" | "late_alert", min: number, max: number, label: string, hint: string) => (
    <TextField id={`ts-${k}`} type="number" min={min} max={max} required label={label} hint={hint} value={String(s[k])} onChange={(v) => setS({ ...s, [k]: Number(v) })} />);
  const toggle = (k: "parent_tracking" | "parent_locate", label: string, hint: string) => (
    <label className="flex items-start justify-between gap-4 rounded-md border p-3 text-sm"><span><b className="font-medium">{label}</b><span className="block text-xs text-muted-foreground">{hint}</span></span><Switch checked={s[k]} onCheckedChange={(v) => setS({ ...s, [k]: v })} aria-label={label} /></label>);
  return (
    <form className="grid gap-4 lg:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <Panel title={L("Position de l'école", "موقع المدرسة", "School location")} hint={L("Placez le repère sur le portail où s'arrêtent les véhicules.", "ضع العلامة عند الباب حيث تقف المركبات.", "Place the pin on the gate where vehicles stop.")}>
        <LocationPicker height="h-80" value={s.school_lat !== null && s.school_lng !== null ? { lat: s.school_lat, lng: s.school_lng } : null} onChange={(p) => setS({ ...s, school_lat: p.lat, school_lng: p.lng })} />
      </Panel>
      <div className="space-y-4">
        <Panel title={L("Horaires et sécurité", "التوقيت والسلامة", "Times and safety")}>
          <div className="space-y-4">
            {num("margin_min", 0, 60, L("Arriver à l'école en avance (minutes)", "الوصول إلى المدرسة قبل الموعد (دقائق)", "Arrive at school early (minutes)"), L("L'itinéraire de l'aller vise l'heure d'entrée moins cette avance.", "يستهدف مسار الذهاب وقت الدخول ناقص هذه المدة.", "The way to school aims for the start time minus this margin."))}
            {num("near_min", 1, 30, L("Prévenir les parents (minutes avant)", "تنبيه الآباء (دقائق قبل الوصول)", "Alert parents (minutes before)"), L("Les parents abonnés reçoivent une notification, même page fermée.", "يتوصل الآباء المشتركون بإشعار حتى عند إغلاق الصفحة.", "Subscribed parents get a notification, even with the page closed."))}
            {num("wait_min", 1, 15, L("Attente devant une maison (minutes)", "الانتظار أمام المنزل (دقائق)", "Wait at a home (minutes)"), L("Au-delà, le chauffeur peut noter l'élève absent et repartir.", "بعد ذلك يمكن للسائق تسجيل التلميذ غائبا والمغادرة.", "After that, the driver can mark the student absent and leave."))}
            {num("late_alert", 1, 20, L("Me prévenir après (retards en 30 jours)", "تنبيهي بعد (تأخرات خلال 30 يوما)", "Alert me after (late times in 30 days)"), L("Vous recevez une notification quand un élève atteint ce nombre.", "تتوصلون بإشعار عندما يبلغ تلميذ هذا العدد.", "You get a notification when a student reaches this number."))}
            {num("speed_limit", 20, 130, L("Alerte de vitesse (km/h)", "تنبيه السرعة (كم/س)", "Speed alert (km/h)"), L("Au-dessus, la direction reçoit une alerte. Ce n'est pas la limite légale de chaque route.", "عند تجاوزها تتوصل الإدارة بتنبيه. ليست الحد القانوني لكل طريق.", "Above it, you get an alert. This is not the legal limit of each road."))}
          </div>
        </Panel>
        <Panel title={L("Parents", "الآباء", "Parents")}>
          <div className="space-y-2">
            {toggle("parent_tracking", L("Suivi par les parents", "تتبع الآباء", "Parent tracking"), L("Chaque parent voit seulement le véhicule de son enfant, pendant son trajet.", "يرى كل ولي مركبة ابنه فقط، خلال رحلته.", "Each parent only sees their child's vehicle, during the trip."))}
            {toggle("parent_locate", L("Les parents proposent leur adresse", "اقتراح العنوان من طرف الآباء", "Parents suggest their address"), L("Ils placent leur maison sur la carte ; vous validez avant tout changement.", "يحددون منزلهم على الخريطة؛ وأنتم تصادقون قبل أي تغيير.", "They place their home on the map; you approve before anything changes."))}
          </div>
        </Panel>
        <p className="text-xs text-muted-foreground">{L("Les positions des véhicules sont effacées après 30 jours. Informez les chauffeurs et les parents de ce suivi, et vérifiez vos obligations auprès de la CNDP (loi 09-08).", "تحذف مواقع المركبات بعد 30 يوما. أخبروا السائقين والآباء بهذا التتبع، وتحققوا من التزاماتكم لدى اللجنة الوطنية لحماية المعطيات (القانون 09-08).", "Vehicle positions are erased after 30 days. Tell drivers and parents about this tracking, and check your obligations with the CNDP (law 09-08).")}</p>
        <Button type="submit" disabled={busy}>{L("Enregistrer", "حفظ", "Save")}</Button>
      </div>
    </form>
  );
}
