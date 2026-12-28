import { useEffect, useMemo, useState } from "react";
import { DirectionPicker, FeaturePicker } from "@/components/establishment/Pickers";
import { DIR_KEYS, type DirKey } from "@/lib/establishment";
import { PERMISSION_LABELS } from "@/lib/permissions";
import { Field, selectCls, TextField } from "@/views/direction/dirShared";
import { db, fromDateInput, localDateStr, toDateInput, useT } from "./adminShared";

/** Champs saisis par l'administrateur pour un établissement (tout en texte, converti à l'envoi) */
export interface EstForm {
  name: string; short_name: string; slug: string; tagline: string; primary_color: string; logo_url: string; kind: string;
  city: string; address: string; phone: string; email: string; school_year: string; notes: string;
  sub_kind: string; starts: string; ends: string; grace_days: string; price_mad: string;
  max_teachers: string; max_students: string; max_classes: string;
  /** null = tous les droits */
  direction_permissions: DirKey[] | null;
}

const schoolYear = (d = new Date()) => { const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${y + 1}`; };

export const emptyEst = (): EstForm => ({
  name: "", short_name: "", slug: "", tagline: "", primary_color: "", logo_url: "", kind: "private",
  city: "", address: "", phone: "", email: "", school_year: schoolYear(), notes: "",
  sub_kind: "trial", starts: localDateStr(new Date()), ends: localDateStr(new Date(Date.now() + 30 * 86400000)), grace_days: "15", price_mad: "",
  max_teachers: "", max_students: "", max_classes: "", direction_permissions: null,
});

export const estToForm = (e: any): EstForm => ({
  ...(Object.fromEntries((["name", "short_name", "slug", "tagline", "primary_color", "logo_url", "kind", "city", "address", "phone", "email", "school_year", "notes", "sub_kind"] as const).map((k) => [k, e[k] || ""])) as any),
  starts: toDateInput(e.starts_at), ends: toDateInput(e.ends_at), grace_days: String(e.grace_days ?? 0),
  price_mad: e.price_mad ?? "" , max_teachers: String(e.max_teachers ?? ""), max_students: String(e.max_students ?? ""), max_classes: String(e.max_classes ?? ""),
  direction_permissions: e.direction_permissions,
});

const num = (v: string | number) => (String(v).trim() === "" ? null : Number(v));
/** Valeurs envoyées aux fonctions admin_create_establishment et admin_save_establishment */
export const estPayload = (f: EstForm) => {
  const { starts, ends, ...rest } = f;
  return {
    ...rest, starts_at: fromDateInput(starts), ends_at: ends ? fromDateInput(ends, true) : null, grace_days: num(f.grace_days) ?? 0, price_mad: num(f.price_mad),
    max_teachers: num(f.max_teachers), max_students: num(f.max_students), max_classes: num(f.max_classes),
  };
};

/** Adresse proposée à partir du nom : « École Al Amal » donne « ecole-al-amal » */
export const slugOf = (name: string) =>
  name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
export const cleanSlug = (v: string) => v.toLowerCase().replace(/[^a-z0-9-]/g, "-");

type Props = { id: string; f: EstForm; set: (patch: Partial<EstForm>) => void };

export function ContactFields({ id, f, set }: Props) {
  const { L } = useT();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id={`${id}-kind`} label={L("Type d'établissement", "نوع المؤسسة", "Type of school")}>
        <select id={`${id}-kind`} className={selectCls} value={f.kind} onChange={(e) => set({ kind: e.target.value })}>
          <option value="private">{L("Privé", "خاصة", "Private")}</option><option value="public">{L("Public", "عمومية", "Public")}</option><option value="center">{L("Centre de soutien", "مركز دعم", "Tutoring centre")}</option>
        </select>
      </Field>
      <TextField id={`${id}-city`} label={L("Ville", "المدينة", "City")} value={f.city} onChange={(v) => set({ city: v })} maxLength={80} />
      <TextField id={`${id}-phone`} type="tel" dir="ltr" label={L("Téléphone", "الهاتف", "Phone")} value={f.phone} onChange={(v) => set({ phone: v })} maxLength={40} />
      <TextField id={`${id}-email`} type="email" dir="ltr" label={L("E-mail de l'établissement", "بريد المؤسسة", "School email")} value={f.email} onChange={(v) => set({ email: v })} maxLength={120} />
      <TextField id={`${id}-year`} label={L("Année scolaire", "السنة الدراسية", "School year")} value={f.school_year} onChange={(v) => set({ school_year: v })} maxLength={20} />
      <TextField id={`${id}-address`} label={L("Adresse", "العنوان", "Address")} value={f.address} onChange={(v) => set({ address: v })} maxLength={200} />
    </div>
  );
}

export function SubscriptionFields({ id, f, set }: Props) {
  const { L } = useT();
  const none = L("Illimité", "غير محدود", "Unlimited");
  const n = { type: "number", min: 0, inputMode: "numeric" as const, dir: "ltr" };
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Field id={`${id}-sub`} label={L("Abonnement", "الاشتراك", "Subscription")}>
        <select id={`${id}-sub`} className={selectCls} value={f.sub_kind} onChange={(e) => set({ sub_kind: e.target.value })}>
          <option value="trial">{L("Essai", "تجريبي", "Trial")}</option><option value="paid">{L("Payant", "مؤدى", "Paid")}</option><option value="free">{L("Offert", "مجاني", "Free")}</option>
        </select>
      </Field>
      <TextField id={`${id}-starts`} type="date" label={L("Début", "البداية", "Start")} value={f.starts} onChange={(v) => set({ starts: v })} required />
      <TextField id={`${id}-ends`} type="date" min={f.starts} label={L("Fin (vide = sans fin)", "النهاية (فارغ = بدون نهاية)", "End (empty = no end)")} value={f.ends} onChange={(v) => set({ ends: v })} />
      <TextField id={`${id}-grace`} {...n} label={L("Jours de grâce après la fin", "أيام المهلة بعد النهاية", "Grace days after the end")} value={f.grace_days} onChange={(v) => set({ grace_days: v })} />
      <TextField id={`${id}-price`} {...n} step="any" label={L("Prix (DH)", "الثمن (درهم)", "Price (MAD)")} value={f.price_mad} onChange={(v) => set({ price_mad: v })} />
      <span className="hidden lg:block" />
      <TextField id={`${id}-mt`} {...n} placeholder={none} label={L("Professeurs au maximum", "الحد الأقصى للأساتذة", "Maximum teachers")} value={f.max_teachers} onChange={(v) => set({ max_teachers: v })} />
      <TextField id={`${id}-ms`} {...n} placeholder={none} label={L("Élèves au maximum", "الحد الأقصى للتلاميذ", "Maximum students")} value={f.max_students} onChange={(v) => set({ max_students: v })} />
      <TextField id={`${id}-mc`} {...n} placeholder={none} label={L("Classes au maximum", "الحد الأقصى للأقسام", "Maximum classes")} value={f.max_classes} onChange={(v) => set({ max_classes: v })} />
    </div>
  );
}

/** Droits de la direction ; tout cocher revient à « tous les droits, y compris les futurs » */
export function DirectionRights({ id, value, onChange }: { id: string; value: DirKey[] | null; onChange: (v: DirKey[] | null) => void }) {
  return <DirectionPicker id={id} value={value ?? DIR_KEYS} onChange={(v) => onChange(DIR_KEYS.every((k) => v.includes(k)) ? null : v)} />;
}

/** Toutes les fonctions de l'application (lues dans la base ; à défaut, la liste livrée avec l'application) */
export function useFeatureKeys() {
  const fallback = useMemo(() => Object.keys(PERMISSION_LABELS).filter((k) => !["quota", "admin"].includes(PERMISSION_LABELS[k].module)), []);
  const [keys, setKeys] = useState(fallback);
  useEffect(() => {
    void db.from("permissions").select("key").eq("kind", "feature").then(({ data }: any) => { if (data?.length) setKeys(data.map((r: any) => r.key)); });
  }, []);
  return keys;
}

export type Quotas = Record<string, number | null>;
export const QUOTA_KEYS = ["storage.max_mb", "video.max_mb", "quiz.max_per_month"];

export function TeacherFeatures({ id, all, value, onChange, quotas, onQuotas, disabled }: {
  id: string; all: string[]; value: string[]; onChange: (v: string[]) => void; quotas: Quotas; onQuotas: (q: Quotas) => void; disabled?: boolean;
}) {
  const { L, lang } = useT();
  return (
    <div className="space-y-4">
      <FeaturePicker id={id} available={all} value={value} onChange={onChange} disabled={disabled} />
      <div className="grid gap-4 sm:grid-cols-3">
        {QUOTA_KEYS.map((k) => (
          <TextField key={k} id={`${id}-${k}`} type="number" min={0} dir="ltr" placeholder={L("Illimité", "غير محدود", "Unlimited")} disabled={disabled}
            label={`${PERMISSION_LABELS[k][lang]} · ${L("par professeur", "لكل أستاذ", "per teacher")}`} value={quotas[k] === null || quotas[k] === undefined ? "" : String(quotas[k])}
            onChange={(v) => onQuotas({ ...quotas, [k]: num(v) })} />
        ))}
      </div>
    </div>
  );
}
