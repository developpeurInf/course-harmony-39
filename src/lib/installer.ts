/**
 * Applications dédiées : appels à la fonction serveur « installer » et enchaînement des étapes.
 * La page envoie les fichiers livrés avec cette version de l'application ; les clés, elles,
 * restent côté serveur.
 */
import { supabase } from "@/integrations/supabase/client";
import { invokeFunction } from "@/lib/establishment";

/** Vrai dans l'application dédiée d'un établissement : elle n'en installe pas d'autres */
export const IS_DEDICATED = process.env.NEXT_PUBLIC_DEDICATED === "1";

export interface InstallationStats {
  project: string; size?: number; last_login?: string | null; teachers?: number; students?: number; classes?: number;
  live_status?: string; ends_at?: string | null; max_teachers?: number | null; max_students?: number | null; max_classes?: number | null;
}
export interface Installation {
  id: string; name: string; slug: string; status: "installing" | "updating" | "ready" | "suspended"; step: string; progress: number; error: string | null;
  config: { admin_email: string; director_email: string; director_name: string; [k: string]: unknown };
  supabase_ref: string | null; site_id: string | null; site_url: string | null; version: string | null; notes: string[];
  stats: InstallationStats | null; stats_at: string | null; busy: boolean; created_at: string;
}
export interface InstallerSettings { supabase: boolean; netlify: boolean; supabase_org: string | null; region: string; model_site: string | null; branch: string | null }
export interface InstallerStatus { installations: Installation[]; settings: InstallerSettings; regions: string[]; shared_ai: boolean }
export interface InstallCredential { role: "admin" | "director"; name: string; email: string; password: string; phone?: string }

export const installer = <T = any>(action: string, body: Record<string, unknown> = {}) =>
  invokeFunction("installer", { action, ...body }) as Promise<{ data?: T; error?: string }>;

type Piece = { name: string; content: string };
export interface Bundle { baseline: string; schema: Piece[]; migrations: Piece[]; functions: Piece[] }

export async function loadBundle(): Promise<Bundle> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch("/api/install-bundle", { headers: { Authorization: `Bearer ${data.session?.access_token || ""}` } });
  const j = await res.json().catch(() => null);
  if (!res.ok || !j) throw new Error(j?.error || `Erreur ${res.status}`);
  return j;
}

const base = (n: string) => n.replace(/\.sql$/, "");
/** Dernière migration contenue dans cette version de l'application */
export const latestVersion = (b: Bundle) => (b.migrations.length ? base(b.migrations[b.migrations.length - 1].name) : b.baseline);
const pending = (b: Bundle, i: Installation) => b.migrations.filter((m) => base(m.name) > (i.version || b.baseline));
/** Vrai si la base de la copie est plus ancienne que cette application */
export const isOutdated = (b: Bundle, i: Installation) => pending(b, i).length > 0;

/** Fichier attendu par l'étape en cours */
function pieceFor(b: Bundle, i: Installation) {
  if (i.step === "schema" || i.step === "functions") return { ...b[i.step][i.progress], total: b[i.step].length };
  if (i.step === "migrations") {
    const left = pending(b, i);
    return left.length ? { ...left[0], total: i.progress + left.length } : undefined;
  }
  return undefined;
}

/**
 * Avance l'installation jusqu'à la fin, une erreur ou l'arrêt demandé.
 * Peut être relancée à tout moment : elle reprend à l'étape où elle s'est arrêtée.
 */
export async function runInstallation(start: Installation, bundle: Bundle, on: {
  change: (i: Installation) => void;
  credentials: (c: InstallCredential[]) => void;
  stopped: () => boolean;
}): Promise<void> {
  let current = start;
  let lost = 0;
  while (!on.stopped() && (current.status === "installing" || current.status === "updating")) {
    const { data, error } = await installer<{ installation: Installation; wait?: number; credentials?: InstallCredential[] }>("step", { id: current.id, piece: pieceFor(bundle, current) });
    if (error || !data) {
      // coupure du réseau : l'étape a pu aboutir quand même, on relit l'état avant de continuer
      if (++lost > 3) { on.change({ ...current, error: error || "?" }); return; }
      await new Promise((r) => setTimeout(r, 4000));
      const again = await installer<InstallerStatus>("status");
      const found = again.data?.installations.find((x) => x.id === current.id);
      if (found) { current = found; on.change(found); }
      continue;
    }
    lost = 0;
    current = data.installation;
    if (data.credentials) on.credentials(data.credentials);
    on.change(current);
    if (current.error) return;
    if (data.wait) await new Promise((r) => setTimeout(r, data.wait! * 1000));
  }
}
