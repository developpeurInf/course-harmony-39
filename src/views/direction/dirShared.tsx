import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { memGet, memSet } from "@/lib/bootCache";
import { readBrand } from "@/lib/establishment";
import { downloadBlob } from "@/lib/download";
import { copyWithToast, db, useT } from "@/views/admin/adminShared";
import { whatsappLink } from "@/views/admin/AdminTeacherExtras";
import { cn } from "@/lib/utils";

export const selectCls = "h-10 w-full rounded-md border bg-background px-3 text-sm";

/** Données copiées dans un formulaire : toujours relues avant d'être affichées, pour ne pas réenregistrer d'anciennes valeurs */
const FRESH = new Set(["dir_establishment", "dir_team", "dir_teacher_permissions", "admin_establishment"]);

/**
 * Lecture d'une fonction de la base ; relue quand les arguments changent.
 * Une page déjà vue s'affiche aussitôt avec les dernières données, relues en arrière-plan (cache vidé à la déconnexion).
 */
export function useRpc<T = any>(name: string, args: Record<string, unknown> = {}, enabled = true) {
  const key = JSON.stringify(args);
  const cacheKey = enabled && !FRESH.has(name) ? `rpc:${name}:${key}` : "";
  const [data, setData] = useState<T | null>(() => (cacheKey && memGet<T>(cacheKey)) || null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const seq = useRef(0);
  const reload = useCallback(async () => {
    if (!enabled) return;
    const n = ++seq.current;
    setLoading(true);
    const known = cacheKey ? memGet<T>(cacheKey) : undefined;
    if (known) setData(known);
    const { data: d, error: e } = await db.rpc(name, JSON.parse(key));
    if (n !== seq.current) return; // une lecture plus récente est en cours
    setError(e ? e.message : null);
    if (!e) {
      if (cacheKey) memSet(cacheKey, d as T);
      setData(d as T);
    }
    setLoading(false);
  }, [name, key, enabled, cacheKey]);
  useEffect(() => { void reload(); }, [reload]);
  return { data, error, loading, reload };
}

/** États communs : chargement, erreur ; sinon le contenu */
export function Loadable({ q, children, className = "h-48" }: { q: { data: unknown; error: string | null; reload: () => void }; children: ReactNode; className?: string }) {
  const { L } = useT();
  if (q.error && !q.data) {
    return (
      <div role="alert" className="rounded-lg border bg-card p-8 text-center text-sm">
        <p className="text-muted-foreground">{q.error}</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={q.reload}>{L("Réessayer", "إعادة المحاولة", "Try again")}</Button>
      </div>
    );
  }
  if (!q.data) return <div className={cn("animate-pulse rounded-lg bg-muted/50", className)} />;
  return <>{children}</>;
}

export function Empty({ icon: Icon, children, action }: { icon: React.ElementType; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
      <Icon className="mx-auto mb-2 h-8 w-8 opacity-50" />
      <div>{children}</div>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Panel({ title, hint, actions, children, className }: { title?: ReactNode; hint?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-lg border bg-card", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">{title}</h2>
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Field({ id, label, children, hint, className }: { id: string; label: string; children: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function TextField({ id, label, value, onChange, hint, className, ...rest }: {
  id: string; label: string; value: string; onChange: (v: string) => void; hint?: ReactNode;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "id" | "value" | "onChange">) {
  return (
    <Field id={id} label={label} hint={hint} className={className}>
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
    </Field>
  );
}

/** Formulaire dans une fenêtre, avec bouton d'enregistrement */
export function FormDialog({ open, onClose, title, description, submitLabel, busy, onSubmit, children, wide, disabled }: {
  open: boolean; onClose: () => void; title: string; description?: string; submitLabel: string; busy?: boolean;
  onSubmit: () => void; children: ReactNode; wide?: boolean; disabled?: boolean;
}) {
  const { L, rtl } = useT();
  return (
    <Dialog open={open} onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent dir={rtl ? "rtl" : "ltr"} className={cn("max-h-[92vh] overflow-y-auto", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={description ? undefined : "sr-only"}>{description || title}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!busy) onSubmit(); }}>
          {children}
          <DialogFooter className="gap-2 sm:space-x-0">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>{L("Annuler", "إلغاء", "Cancel")}</Button>
            <Button type="submit" disabled={busy || disabled} className="gap-1.5">{busy && <Loader2 className="h-4 w-4 animate-spin" />}{submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface Credential { name: string; login: string; password: string; phone?: string | null }

/** Adresse de connexion à donner aux membres de l'établissement */
export const loginUrl = (slug = readBrand()?.slug) => `${window.location.origin}${slug ? `/e/${slug}` : "/login"}`;

/** Identifiants à transmettre juste après une création (le mot de passe n'est plus affiché ensuite) */
export function CredentialsDialog({ items, onClose, url, onPrint }: { items: Credential[] | null; onClose: () => void; url?: string; onPrint?: () => void }) {
  const { L, rtl } = useT();
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [items]);
  const address = url || (items ? loginUrl() : "");
  const text = (c: Credential) =>
    `${c.name}\n${L("Adresse", "العنوان", "Address")} : ${address}\n${L("Identifiant", "المعرف", "Login")} : ${c.login}\n${L("Mot de passe provisoire", "كلمة المرور المؤقتة", "Temporary password")} : ${c.password}`;
  const one = items && items.length === 1 ? items[0] : null;
  return (
    <Dialog open={!!items} onOpenChange={(v) => !v && onClose()}>
      <DialogContent dir={rtl ? "rtl" : "ltr"} className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{one ? L("Identifiants à transmettre", "بيانات الدخول", "Credentials to share") : L(`${items?.length} comptes créés`, `تم إنشاء ${items?.length} حسابات`, `${items?.length} accounts created`)}</DialogTitle>
          <DialogDescription>{L("Notez-les maintenant : le mot de passe devra être changé à la première connexion.", "سجّلها الآن: يجب تغيير كلمة المرور عند أول دخول.", "Save them now: the password must be changed at first login.")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {(items || []).map((c) => (
            <div key={c.login} className="rounded-md border bg-muted/40 p-3 text-sm">
              <p className="font-semibold">{c.name}</p>
              <p dir="ltr" className="break-all font-mono text-xs">{c.login} · {c.password}</p>
              {whatsappLink(c.phone || "", text(c)) && (
                <a className="mt-1 inline-block text-xs font-semibold text-emerald-700 underline dark:text-emerald-400" href={whatsappLink(c.phone || "", text(c)) || "#"} target="_blank" rel="noopener noreferrer">WhatsApp</a>
              )}
            </div>
          ))}
        </div>
        <DialogFooter className="gap-2 sm:space-x-0">
          {onPrint && <Button variant="outline" className="gap-1.5" onClick={onPrint}><Printer className="h-4 w-4" />{L("Imprimer les cartes", "طباعة البطاقات", "Print cards")}</Button>}
          <Button variant="outline" className="gap-1.5" onClick={async () => { if (await copyWithToast((items || []).map(text).join("\n\n"), L)) setCopied(true); }}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{L("Copier", "نسخ", "Copy")}
          </Button>
          <Button onClick={onClose}>{L("Terminer", "إنهاء", "Done")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Barres horizontales d'une seule mesure (une teinte, valeur écrite à droite) */
export function HBars({ rows, max, format }: { rows: { key: string; label: string; value: number; hint?: string; onClick?: () => void }[]; max: number; format: (n: number) => string }) {
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.key} title={r.hint} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3.5rem] items-center gap-3 text-sm">
          {r.onClick ? <button type="button" onClick={r.onClick} className="truncate text-start hover:text-primary hover:underline">{r.label}</button> : <span className="truncate">{r.label}</span>}
          <span className="h-2 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${max && r.value ? Math.max(1, (r.value / max) * 100) : 0}%` }} /></span>
          <span className="text-end font-medium tabular-nums">{format(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Colonnes d'une seule mesure ; valeur au survol, au toucher et pour les lecteurs d'écran */
export function VBars({ rows, height = 120, format, labelEvery = 1, showValues }: { rows: { key: string; label: string; value: number }[]; height?: number; format: (n: number) => string; labelEvery?: number; showValues?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const [on, setOn] = useState<string | null>(null);
  return (
    <div className="flex items-end gap-1" role="list">
      {rows.map((r, i) => (
        <div key={r.key} role="listitem" tabIndex={0} aria-label={`${r.label} : ${format(r.value)}`} className="group relative flex min-w-0 flex-1 flex-col items-center focus:outline-none"
          onMouseEnter={() => setOn(r.key)} onMouseLeave={() => setOn(null)} onFocus={() => setOn(r.key)} onBlur={() => setOn(null)}>
          {on === r.key && !showValues && (
            <span className="pointer-events-none absolute -top-8 z-10 whitespace-nowrap rounded border bg-popover px-2 py-1 text-xs shadow">{r.label} : <b>{format(r.value)}</b></span>
          )}
          {showValues && <span className="mb-1 text-xs font-medium tabular-nums">{format(r.value)}</span>}
          <span className="flex w-full items-end justify-center border-b" style={{ height }}>
            <span className={cn("w-full max-w-[28px] rounded-t bg-primary transition-opacity", on && on !== r.key && "opacity-50")} style={{ height: r.value ? Math.max(3, (r.value / max) * height) : 0 }} />
          </span>
          <span className="mt-1 h-4 whitespace-nowrap text-2xs text-muted-foreground">{i % labelEvery === 0 ? r.label : ""}</span>
        </div>
      ))}
    </div>
  );
}

export function downloadCsv(name: string, head: string[], lines: (string | number | null | undefined)[][]) {
  // une cellule commençant par = + - @ serait lue comme une formule par Excel
  const cell = (v: string | number | null | undefined) => {
    const s = String(v ?? "");
    return `"${(typeof v === "string" && /^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  const csv = "\uFEFF" + [head, ...lines].map((l) => l.map(cell).join(";")).join("\r\n");
  void downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${name}.csv`);
}

export const mark = (n: number | string | null | undefined, lang = "fr") =>
  n === null || n === undefined ? "—" : Number(n).toLocaleString(lang === "en" ? "en-GB" : "fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const matches = (q: string, ...values: (string | null | undefined)[]) => {
  const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const needle = fold(q.trim());
  return !needle || values.some((v) => fold(v || "").includes(needle));
};
