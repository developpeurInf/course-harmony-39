import { useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "@/components/AppBrand";
import { Button } from "@/components/ui/button";
import { ImageField } from "@/views/admin/customization/shared";
import { copyWithToast, db, PageTitle, useT } from "@/views/admin/adminShared";
import { setBrand } from "@/lib/establishment";
import { contrastRatio, readableOn } from "@/lib/appSettings";
import { Field, Loadable, loginUrl, Panel, TextField, useRpc } from "./dirShared";

const COLORS = ["#2563eb", "#0f766e", "#15803d", "#b45309", "#be123c", "#7c3aed", "#0e7490", "#334155"];
const KEYS = ["name", "short_name", "tagline", "logo_url", "primary_color", "slug", "city", "address", "phone", "email", "school_year"] as const;
type Form = Record<(typeof KEYS)[number], string>;

/** Aperçu de la page de connexion et de la barre latérale avec l'identité choisie */
export function BrandPreview({ f, fallback }: { f: Pick<Form, "name" | "tagline" | "logo_url" | "primary_color">; fallback: string }) {
  const { L } = useT();
  const color = /^#[0-9a-f]{6}$/i.test(f.primary_color) ? f.primary_color : "hsl(var(--primary))";
  const on = color.startsWith("#") ? `hsl(${readableOn(color)})` : "hsl(var(--primary-foreground))";
  return (
    <div className="overflow-hidden rounded-lg border bg-muted/40 p-6" aria-label={L("Aperçu", "معاينة", "Preview")}>
      <div className="mx-auto max-w-[260px] rounded-lg border bg-card p-5 text-center shadow-sm">
        <div className="flex justify-center"><BrandMark logoUrl={f.logo_url || null} alt="" size="lg" /></div>
        <p className="mt-3 break-words font-semibold" dir="auto">{f.name || fallback}</p>
        {f.tagline && <p className="text-xs text-muted-foreground" dir="auto">{f.tagline}</p>}
        <div className="mt-4 h-8 rounded-md border bg-background" /><div className="mt-2 h-8 rounded-md border bg-background" />
        <div className="mt-3 rounded-md py-2 text-xs font-semibold" style={{ background: color, color: on }}>{L("Se connecter", "تسجيل الدخول", "Log in")}</div>
      </div>
    </div>
  );
}

/** Couleur principale : palette conseillée ou choix libre */
export function ColorField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const { L } = useT();
  const weak = /^#[0-9a-f]{6}$/i.test(value) && contrastRatio(value, "#ffffff") < 3;
  return (
    <Field id={id} label={L("Couleur principale", "اللون الرئيسي", "Main colour")} hint={weak ? <span className="text-amber-700 dark:text-amber-400">{L("Couleur très claire : les liens seront peu lisibles.", "لون فاتح جدا: ستكون الروابط صعبة القراءة.", "Very light colour: links will be hard to read.")}</span> : undefined}>
      <div className="flex flex-wrap items-center gap-2">
        {COLORS.map((c) => <button key={c} type="button" aria-label={c} aria-pressed={value === c} onClick={() => onChange(c)} className="h-8 w-8 rounded-full border-2" style={{ background: c, borderColor: value === c ? "hsl(var(--foreground))" : "transparent" }} />)}
        <input id={id} type="color" className="h-9 w-12 cursor-pointer rounded border bg-background" value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#2563eb"} onChange={(e) => onChange(e.target.value)} />
        {value && <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")}>{L("Couleur d'origine", "اللون الأصلي", "Default colour")}</Button>}
      </div>
    </Field>
  );
}

function SettingsForm({ est, reload }: { est: any; reload: () => Promise<void> }) {
  const { L } = useT();
  const initial = () => Object.fromEntries(KEYS.map((k) => [k, est[k] || ""])) as Form;
  const [f, setF] = useState<Form>(initial);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Form) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const changed = KEYS.filter((k) => f[k] !== (est[k] || ""));
  const url = loginUrl(est.slug);
  const save = async () => {
    setBusy(true);
    const { data, error } = await db.rpc("dir_update_settings", { p: Object.fromEntries(changed.map((k) => [k, f[k]])) });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setBrand({ id: data.id, slug: data.slug, name: data.name, short_name: data.short_name, tagline: data.tagline, logo_url: data.logo_url, primary_color: data.primary_color });
    toast.success(L("Réglages enregistrés", "تم حفظ الإعدادات", "Settings saved"));
    await reload();
  };
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title={L("Identité", "الهوية", "Identity")} hint={L("Remplace le nom et le logo de l'application pour la direction, les professeurs et les élèves.", "تعوض اسم التطبيق وشعاره للإدارة والأساتذة والتلاميذ.", "Replaces the app's name and logo for management, teachers and students.")}>
          <div className="space-y-4">
            <TextField id="es-name" dir="auto" label={L("Nom de l'établissement", "اسم المؤسسة", "School name")} value={f.name} onChange={set("name")} maxLength={120} required />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="es-short" dir="auto" label={L("Nom court", "الاسم المختصر", "Short name")} value={f.short_name} onChange={set("short_name")} maxLength={40} />
              <TextField id="es-tag" dir="auto" label={L("Devise", "الشعار اللفظي", "Tagline")} value={f.tagline} onChange={set("tagline")} maxLength={160} />
            </div>
            <ImageField id="es-logo" label={L("Logo", "الشعار", "Logo")} value={f.logo_url || null} onChange={(v) => set("logo_url")(v || "")} prefix={`est/${est.id}/logo`} maxBytes={1024 * 1024} />
            <ColorField id="es-color" value={f.primary_color} onChange={set("primary_color")} />
          </div>
        </Panel>
        <BrandPreview f={f} fallback={est.name} />
      </div>
      <Panel title={L("Adresse de connexion", "عنوان الدخول", "Login address")} hint={L("À donner aux professeurs et aux élèves : la page porte votre nom et votre logo.", "أعطه للأساتذة والتلاميذ: تحمل الصفحة اسمكم وشعاركم.", "Give it to teachers and students: the page carries your name and logo.")}>
        <div className="grid items-end gap-4 sm:grid-cols-2">
          <TextField id="es-slug" dir="ltr" label={L("Fin de l'adresse", "نهاية العنوان", "End of the address")} value={f.slug} onChange={(v) => set("slug")(v.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} pattern="[a-z0-9][a-z0-9\-]{1,48}[a-z0-9]" required hint={f.slug !== est.slug && L("L'ancienne adresse ne marchera plus.", "لن يعمل العنوان القديم.", "The old address will stop working.")} />
          <div className="flex min-w-0 items-center gap-2 pb-1 text-sm"><code dir="ltr" className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-2">{url}</code><Button type="button" variant="outline" size="icon" aria-label={L("Copier l'adresse", "نسخ العنوان", "Copy address")} onClick={() => void copyWithToast(url, L)}><Copy className="h-4 w-4" /></Button></div>
        </div>
      </Panel>
      <Panel title={L("Coordonnées", "معلومات الاتصال", "Contact details")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="es-year" label={L("Année scolaire", "السنة الدراسية", "School year")} value={f.school_year} onChange={set("school_year")} placeholder="2026-2027" maxLength={20} />
          <TextField id="es-city" label={L("Ville", "المدينة", "City")} value={f.city} onChange={set("city")} maxLength={80} />
          <TextField id="es-phone" type="tel" dir="ltr" label={L("Téléphone", "الهاتف", "Phone")} value={f.phone} onChange={set("phone")} maxLength={40} />
          <TextField id="es-email" type="email" dir="ltr" label={L("E-mail", "البريد الإلكتروني", "Email")} value={f.email} onChange={set("email")} maxLength={120} />
          <TextField id="es-address" className="sm:col-span-2" label={L("Adresse", "العنوان", "Address")} value={f.address} onChange={set("address")} maxLength={200} />
        </div>
      </Panel>
      <div className="sticky bottom-3 flex justify-end gap-2"><Button type="button" variant="outline" disabled={!changed.length || busy} onClick={() => setF(initial())}>{L("Annuler", "إلغاء", "Cancel")}</Button><Button type="submit" disabled={!changed.length || busy}>{L("Enregistrer", "حفظ", "Save")}</Button></div>
    </form>
  );
}

export default function DirSettings() {
  const { L } = useT();
  const q = useRpc<any>("dir_establishment");
  return (
    <div>
      <PageTitle title={L("Identité et réglages", "الهوية والإعدادات", "Identity & settings")} />
      <Loadable q={q}>{q.data && <SettingsForm est={q.data} reload={q.reload} />}</Loadable>
    </div>
  );
}
