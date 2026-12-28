import { useMemo } from "react";
import { Lock } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { ALWAYS_ON_MODULES, MODULE_LABELS, PERMISSION_LABELS } from "@/lib/permissions";
import { CLASS_MODULES, type StudentModules } from "@/lib/classModules";
import { DIR_GROUPS, type DirKey } from "@/lib/establishment";
import { permLabel, useT } from "@/views/admin/adminShared";
import { cn } from "@/lib/utils";

const NO_LOCK: Record<string, string> = {};

/** Case à cocher avec une zone de toucher d'au moins 40 px */
export function CheckRow({ id, checked, disabled, onChange, children, className }: {
  id: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void; children: React.ReactNode; className?: string;
}) {
  return (
    <label htmlFor={id} className={cn("flex min-h-[40px] items-center gap-3 rounded-md px-1 text-sm", disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer hover:bg-muted/50", className)}>
      <input id={id} type="checkbox" className="h-5 w-5 flex-shrink-0 accent-primary" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

/**
 * Fonctions des professeurs, groupées par module. `value` contient les fonctions OUVERTES.
 * Un interrupteur ouvre ou ferme tout un module ; `locked` = choix fixé par l'administration.
 */
export function FeaturePicker({ id, available, value, onChange, locked = NO_LOCK, disabled }: {
  id: string;
  available: string[];
  value: string[];
  onChange: (open: string[]) => void;
  locked?: Record<string, string>;
  disabled?: boolean;
}) {
  const { L, lang } = useT();
  const groups = useMemo(() => {
    const known = new Set(available);
    const by: Record<string, string[]> = {};
    for (const key of Object.keys(PERMISSION_LABELS)) {
      const m = PERMISSION_LABELS[key].module;
      if (known.has(key) && !ALWAYS_ON_MODULES.includes(m)) (by[m] = by[m] || []).push(key);
    }
    return Object.keys(MODULE_LABELS).filter((m) => by[m]).map((m) => ({ module: m, keys: by[m] }));
  }, [available]);
  const on = new Set(value);
  const set = (keys: string[], open: boolean) => {
    const next = new Set(value);
    keys.filter((k) => !locked[k]).forEach((k) => (open ? next.add(k) : next.delete(k)));
    onChange(available.filter((k) => next.has(k)));
  };
  const isOn = (k: string) => (locked[k] ? locked[k] !== "deny" : on.has(k));

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {groups.map(({ module, keys }) => {
        const count = keys.filter(isOn).length;
        return (
          <fieldset key={module} className="min-w-0 rounded-lg border p-3">
            <legend className="sr-only">{MODULE_LABELS[module][lang]}</legend>
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="min-w-0 text-sm font-semibold">{MODULE_LABELS[module][lang]} <span className="font-normal tabular-nums text-muted-foreground">{count}/{keys.length}</span></span>
              <Switch checked={count > 0} disabled={disabled} onCheckedChange={(v) => set(keys, v)}
                aria-label={L(`Tout le module ${MODULE_LABELS[module].fr}`, `الوحدة كاملة: ${MODULE_LABELS[module].ar}`, `Whole module: ${MODULE_LABELS[module].en}`)} />
            </div>
            {keys.map((k) => (
              <CheckRow key={k} id={`${id}-${k}`} checked={isOn(k)} disabled={disabled || !!locked[k]} onChange={(v) => set([k], v)}>
                {permLabel(k, lang)}
                {locked[k] && <span className="ms-1.5 inline-flex items-center gap-1 text-xs text-muted-foreground"><Lock className="h-3 w-3" />{L("fixé par l'administration", "محدد من الإدارة", "set by the administration")}</span>}
              </CheckRow>
            ))}
          </fieldset>
        );
      })}
    </div>
  );
}

/** Droits d'un membre de la direction ; `grantable` limite ce que l'on peut donner */
export function DirectionPicker({ id, value, onChange, grantable, disabled }: {
  id: string; value: DirKey[]; onChange: (v: DirKey[]) => void; grantable?: DirKey[]; disabled?: boolean;
}) {
  const { L } = useT();
  const groups = DIR_GROUPS.map((g) => ({ ...g, keys: g.keys.filter((k) => !grantable || grantable.includes(k.key)) })).filter((g) => g.keys.length);
  const toggle = (key: DirKey, v: boolean) => {
    const next = new Set(value);
    if (v) next.add(key);
    else next.delete(key);
    // gérer sans voir n'a pas de sens : le droit de consulter suit
    const area = key.split(".")[1];
    const view = `dir.${area}.view` as DirKey;
    if (v && key !== view && (!grantable || grantable.includes(view)) && groups.some((g) => g.keys.some((k) => k.key === view))) next.add(view);
    if (!v && key === view) groups.forEach((g) => g.keys.forEach((k) => k.key.startsWith(`dir.${area}.`) && next.delete(k.key)));
    onChange([...next]);
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {groups.map((g) => (
        <fieldset key={g.id} className="min-w-0 rounded-lg border p-3">
          <legend className="px-1 text-sm font-semibold">{L(...g.label)}</legend>
          {g.keys.map((k) => (
            <CheckRow key={k.key} id={`${id}-${k.key}`} checked={value.includes(k.key)} disabled={disabled} onChange={(v) => toggle(k.key, v)}>{L(...k.label)}</CheckRow>
          ))}
        </fieldset>
      ))}
    </div>
  );
}

/** Modules visibles par les élèves : « false » = fermé ; `inherited` = déjà fermé pour tout l'établissement */
export function ModulesPicker({ value, onChange, inherited, disabled }: {
  value: StudentModules; onChange: (v: StudentModules) => void; inherited?: StudentModules; disabled?: boolean;
}) {
  const { L } = useT();
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {CLASS_MODULES.map((m) => {
        const closed = inherited?.[m.key] === false;
        return (
          <li key={m.key} className="flex items-center gap-3 rounded-lg border px-3 py-2.5">
            <m.icon className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{L(...m.label)}</span>
              <span className="block text-xs text-muted-foreground">{closed ? L("Fermé pour tout l'établissement", "مغلق في المؤسسة كلها", "Closed for the whole school") : L(...m.hint)}</span>
            </span>
            <Switch checked={!closed && value[m.key] !== false} disabled={disabled || closed} aria-label={L(...m.label)}
              onCheckedChange={(v) => { const next = { ...value }; if (v) delete next[m.key]; else next[m.key] = false; onChange(next); }} />
          </li>
        );
      })}
    </ul>
  );
}
