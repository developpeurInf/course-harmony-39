"use client";
/**
 * Briques de mise en page communes à toutes les pages : en-tête de page, onglets, sections,
 * contrôle segmenté, champ de formulaire et état vide. Elles fixent la typographie, les
 * espacements et les bordures pour que toutes les pages aient la même structure.
 *
 * Règles de style :
 *  - une seule couleur d'accent (primary), surfaces blanches (card) sur fond gris clair ;
 *  - bordures fines, pas de dégradés ni d'ombres fortes ;
 *  - titres : page = text-xl semibold, section = text-sm semibold, aide = text-xs muted.
 */
import type { ReactNode } from "react";
import { Link } from "@/lib/router";
import { cn } from "@/lib/utils";

/** En-tête de page : titre, description, informations (meta) et actions à droite */
export function PageHeader({ title, description, meta, actions, className }: {
  title: ReactNode;
  description?: ReactNode;
  /** ligne d'informations sous le titre (classe, niveau, badges…) */
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between", className)}>
      <div className="min-w-0 space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">{title}</h1>
        {description && <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>}
        {meta && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-muted-foreground">{meta}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export interface TabItem { key: string; label: ReactNode; to?: string; count?: number; icon?: ReactNode }

/** Onglets soulignés : liens (to) ou boutons (onSelect) */
export function PageTabs({ items, active, onSelect, className, ariaLabel }: {
  items: TabItem[];
  active: string;
  onSelect?: (key: string) => void;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <nav aria-label={ariaLabel} className={cn("-mb-px flex gap-1 overflow-x-auto border-b", className)}>
      {items.map((t) => {
        const on = t.key === active;
        const cls = cn(
          "inline-flex h-10 shrink-0 items-center gap-2 border-b-2 px-3 text-sm transition-colors",
          on ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
        );
        const inner = (
          <>
            {t.icon}
            {t.label}
            {t.count !== undefined && (
              <span className={cn("rounded px-1.5 text-[11px] tabular-nums", on ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>{t.count}</span>
            )}
          </>
        );
        return t.to ? (
          <Link key={t.key} to={t.to} aria-current={on ? "page" : undefined} className={cls}>{inner}</Link>
        ) : (
          <button key={t.key} type="button" aria-pressed={on} onClick={() => onSelect?.(t.key)} className={cls}>{inner}</button>
        );
      })}
    </nav>
  );
}

/** Section : carte blanche avec un en-tête (numéro d'étape facultatif, titre, aide, actions) */
export function Section({ index, title, description, actions, children, className, bodyClassName }: {
  index?: number;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("rounded-lg border bg-card", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3">
          <div className="flex min-w-0 items-start gap-3">
            {index !== undefined && (
              <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-foreground text-[11px] font-semibold tabular-nums text-background">{index}</span>
            )}
            <div className="min-w-0">
              {title && <h2 className="text-sm font-semibold leading-5 text-foreground">{title}</h2>}
              {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Contrôle segmenté (choix exclusif court : type, langue…) */
export function Segmented<T extends string | number>({ value, options, onChange, size = "md", className, ariaLabel }: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  size?: "sm" | "md";
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={cn("inline-flex max-w-full overflow-x-auto rounded-md border bg-muted/60 p-0.5", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={String(o.value)} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={cn(
              "shrink-0 whitespace-nowrap rounded px-3 text-sm transition-colors",
              size === "sm" ? "h-7" : "h-8",
              on ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Champ de formulaire : libellé au-dessus, aide facultative en dessous */
export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span className="text-xs font-medium text-foreground/80">{label}</span>
      {children}
      {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  );
}

/** Classes des champs natifs (input, select, textarea), alignées sur components/ui/input */
export const inputCls = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:border-ring disabled:opacity-50";
export const textareaCls = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:border-ring";

/** Boutons natifs (quand components/ui/button ne convient pas, par ex. dans un lien) */
export const btn = {
  primary: "inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50",
  secondary: "inline-flex h-9 items-center justify-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50",
  ghost: "inline-flex h-9 items-center justify-center gap-2 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50",
  icon: "inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40",
};

/** État vide : message centré, action facultative */
export function EmptyState({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-card px-6 py-10 text-center", className)}>
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description && <p className="max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

/** Petite étiquette neutre ou d'état */
export function Tag({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "primary" | "success" | "warning" | "danger"; className?: string }) {
  const tones = {
    neutral: "bg-muted text-muted-foreground",
    primary: "bg-primary/10 text-primary",
    success: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
    warning: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
    danger: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
  } as const;
  return <span className={cn("inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium", tones[tone], className)}>{children}</span>;
}
