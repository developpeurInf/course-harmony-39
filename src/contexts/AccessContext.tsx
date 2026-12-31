import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { readBoot, writeBoot } from "@/lib/bootCache";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./AuthContext";
import type { DirKey, EstablishmentBrand } from "@/lib/establishment";
import { moduleIncluded, PERMISSION_LABELS, type PermissionKey, type QuotaKey } from "@/lib/permissions";

/**
 * Habilitations du professeur (offre + abonnement + exceptions), lues dans la base
 * via la fonction my_access(). La base de données applique les mêmes règles
 * (RLS + déclencheurs) : ici on se contente de masquer / griser et d'expliquer.
 */

export type SubscriptionStatus = "none" | "trial" | "active" | "grace" | "expired" | "suspended";

export interface AccessInfo {
  is_admin: boolean;
  admin_role: "super_admin" | "admin" | null;
  admin_permissions: string[];
  account_status: "active" | "suspended";
  must_change_password: boolean;
  subscription: {
    status: SubscriptionStatus;
    plan_id: string | null;
    plan_name: string | null;
    kind: "trial" | "paid" | "free" | null;
    starts_at: string | null;
    ends_at: string | null;
    grace_ends_at: string | null;
    days_left: number | null;
  };
  permissions: string[];
  quotas: Record<string, { limit: number | null; used: number }>;
  /** établissement du professeur ou du membre de la direction (null : professeur indépendant) */
  establishment?: EstablishmentAccess | null;
}

export interface EstablishmentAccess extends EstablishmentBrand {
  role: "director" | "vice_director" | "teacher" | "driver" | "escort";
  status: SubscriptionStatus;
  ends_at: string | null;
  /** motif donné par l'administration (direction seulement) */
  suspended_reason?: string | null;
  /** droits de direction (dir.*) réellement actifs */
  permissions: string[];
}

interface AccessContextType {
  loading: boolean;
  /** false tant que la migration « abonnements » n'est pas appliquée : tout reste autorisé */
  enforced: boolean;
  access: AccessInfo | null;
  isAdmin: boolean;
  status: SubscriptionStatus | null;
  readOnly: boolean;
  can: (key: PermissionKey) => boolean;
  /** module inclus dans l'offre (au moins une de ses fonctions) ; sinon il est masqué */
  hasModule: (module: string) => boolean;
  adminCan: (key: string) => boolean;
  /** droit de la direction d'un établissement */
  dirCan: (key: DirKey) => boolean;
  quota: (key: QuotaKey) => { limit: number | null; used: number; remaining: number | null };
  /** true si autorisé ; sinon affiche un message et renvoie false */
  guard: (key: PermissionKey) => boolean;
  /** vérifie qu'on peut ajouter `adding` éléments au quota */
  guardQuota: (key: QuotaKey, adding?: number) => boolean;
  /** professeur d'un établissement : fonction fermée par la direction, dont le bouton est caché */
  closed: (key: PermissionKey) => boolean;
  refresh: () => Promise<void>;
}

const AccessContext = createContext<AccessContextType | undefined>(undefined);

const lang = () => {
  try {
    return localStorage.getItem("maataoui-language") || "fr";
  } catch {
    return "fr";
  }
};
const tr = (fr: string, ar: string, en: string) => {
  const l = lang();
  return l === "ar" ? ar : l === "en" ? en : fr;
};

export const permissionLabel = (key: string) => {
  const p = PERMISSION_LABELS[key];
  if (!p) return key;
  const l = lang();
  return l === "ar" ? p.ar : l === "en" ? p.en : p.fr;
};

// Accès global (fonctions hors composants : CourseContext, utilitaires…)
let current: AccessContextType | null = null;
export const accessStore = {
  can: (key: PermissionKey) => (current ? current.can(key) : true),
  hasModule: (module: string) => (current ? current.hasModule(module) : true),
  guard: (key: PermissionKey) => (current ? current.guard(key) : true),
  guardQuota: (key: QuotaKey, adding = 1) => (current ? current.guardQuota(key, adding) : true),
  refresh: () => current?.refresh(),
};

export function AccessProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [access, setAccess] = useState<AccessInfo | null>(null);
  const [enforced, setEnforced] = useState(false);
  const [loading, setLoading] = useState(true);
  const userId = user?.id;
  const isProfessor = user?.role === "professor";
  // Les élèves ne sont jamais concernés par les habilitations (gated = professeur uniquement) :
  // ni appel my_access, ni canal temps réel, ni relecture périodique pour eux.
  const tracked = !!userId && user?.role !== "student";
  const lastLoad = useRef(0);
  const lastJson = useRef<string>("");

  const load = useCallback(async () => {
    if (!userId || !tracked) {
      lastJson.current = "";
      setAccess(null);
      setEnforced(false);
      setLoading(false);
      return;
    }
    lastLoad.current = Date.now();
    const { data, error } = await (supabase as any).rpc("my_access");
    if (error) {
      // fonction absente (migration non appliquée) : on ne bloque rien
      // (erreur réseau passagère : on garde les habilitations déjà connues)
      if (lastJson.current !== "" && !/function|schema cache|does not exist/i.test(error.message || "")) {
        setLoading(false);
        return;
      }
      setEnforced(false);
      if (lastJson.current !== "") {
        lastJson.current = "";
        setAccess(null);
      }
    } else {
      setEnforced(true);
      // nouvel objet seulement si le contenu a changé (évite de re-rendre toute l'application)
      const json = JSON.stringify(data || null);
      if (json !== lastJson.current) {
        lastJson.current = json;
        setAccess(data as AccessInfo);
      }
      writeBoot("access", userId, data || null);
    }
    setLoading(false);
  }, [userId, tracked]);

  // Habilitations déjà connues sur cet appareil : la page s'affiche tout de suite,
  // la relecture (my_access) se fait en arrière-plan.
  useLayoutEffect(() => {
    const cached = tracked ? readBoot<AccessInfo | null>("access", userId) : undefined;
    if (cached) {
      const json = JSON.stringify(cached);
      if (json !== lastJson.current) {
        lastJson.current = json;
        setAccess(cached);
      }
      setEnforced(true);
      setLoading(false);
    } else {
      setLoading(true);
    }
    void load();
  }, [load, tracked, userId]);

  const planId = access?.subscription?.plan_id || null;

  // Les changements faits par l'administration s'appliquent tout de suite, sans reconnexion :
  // 1) temps réel (Supabase Realtime) sur les exceptions, abonnements, compte et offre ;
  // 2) filet de sécurité : relecture au retour sur l'onglet et toutes les 5 min (onglet visible).
  useEffect(() => {
    if (!userId || !tracked) return;
    let pending: number | undefined;
    const soon = () => {
      window.clearTimeout(pending);
      pending = window.setTimeout(() => void load(), 300);
    };
    const onFocus = () => {
      if (Date.now() - lastLoad.current > 5000) void load();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") onFocus();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("access-refresh", soon);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => {
      // en pause quand l'onglet est caché (la relecture se fait au retour)
      if (document.hidden) return;
      void load();
    }, 5 * 60 * 1000);

    let channel: any = null;
    try {
      channel = (supabase as any)
        .channel(`access-${userId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "teacher_permission_overrides", filter: `teacher_id=eq.${userId}` }, soon)
        .on("postgres_changes", { event: "*", schema: "public", table: "subscriptions", filter: `teacher_id=eq.${userId}` }, soon)
        .on("postgres_changes", { event: "*", schema: "public", table: "teacher_accounts", filter: `user_id=eq.${userId}` }, soon)
        // seulement l'offre du professeur quand elle est connue
        .on("postgres_changes", planId
          ? { event: "*", schema: "public", table: "plan_permissions", filter: `plan_id=eq.${planId}` }
          : { event: "*", schema: "public", table: "plan_permissions" }, soon)
        .subscribe();
    } catch {
      channel = null;
    }
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("access-refresh", soon);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
      window.clearTimeout(pending);
      if (channel) (supabase as any).removeChannel(channel);
    };
  }, [userId, tracked, planId, load]);

  const isAdmin = !!access?.is_admin;
  const gated = enforced && isProfessor && !isAdmin;
  const status = access?.subscription?.status ?? null;

  const can = useCallback(
    (key: PermissionKey) => {
      if (!gated) return true;
      return !!access?.permissions?.includes(key);
    },
    [gated, access]
  );

  const adminCan = useCallback((key: string) => !!access?.admin_permissions?.includes(key), [access]);

  const dirCan = useCallback((key: DirKey) => !!access?.establishment?.permissions?.includes(key), [access]);

  const quota = useCallback(
    (key: QuotaKey) => {
      const q = gated ? access?.quotas?.[key] : undefined;
      const limit = q?.limit ?? null;
      const used = q?.used ?? 0;
      return { limit, used, remaining: limit === null ? null : Math.max(0, limit - used) };
    },
    [gated, access]
  );

  const explain = useCallback(
    (key: string) => {
      if (status === "suspended") {
        return tr("Votre compte est suspendu. Contactez l'administration.", "حسابك موقوف. يرجى الاتصال بالإدارة.", "Your account is suspended. Please contact the administration.");
      }
      if (access?.establishment && (status === "expired" || status === "none")) {
        return tr(
          "L'abonnement de votre établissement a expiré : votre compte est en lecture seule. Contactez votre direction.",
          "انتهى اشتراك مؤسستك: حسابك في وضع القراءة فقط. اتصل بإدارة مؤسستك.",
          "Your school's subscription has expired: your account is read-only. Contact your school's management."
        );
      }
      if (status === "expired" || status === "none") {
        return tr(
          "Votre abonnement a expiré : votre compte est en lecture seule. Contactez l'administration pour le renouveler.",
          "انتهى اشتراكك: حسابك في وضع القراءة فقط. اتصل بالإدارة لتجديده.",
          "Your subscription has expired: your account is read-only. Contact the administration to renew it."
        );
      }
      if (access?.establishment) {
        return tr(
          `« ${permissionLabel(key)} » n'est pas ouvert par votre établissement.`,
          `« ${permissionLabel(key)} » غير مفتوح من طرف مؤسستك.`,
          `“${permissionLabel(key)}” is not enabled by your school.`
        );
      }
      return tr(
        `« ${permissionLabel(key)} » n'est pas inclus dans votre offre.`,
        `« ${permissionLabel(key)} » غير مُدرج في عرضك.`,
        `“${permissionLabel(key)}” is not included in your plan.`
      );
    },
    [status, access?.establishment]
  );

  const guard = useCallback(
    (key: PermissionKey) => {
      if (can(key)) return true;
      toast.error(explain(key), {
        description: access?.establishment ? undefined : tr("Voir « Mon abonnement » pour les détails.", "راجع « اشتراكي » للتفاصيل.", "See “My subscription” for details."),
      });
      return false;
    },
    [can, explain, access?.establishment]
  );

  const guardQuota = useCallback(
    (key: QuotaKey, adding = 1) => {
      const q = quota(key);
      if (q.limit === null || q.used + adding <= q.limit) {
        // l'action va consommer le quota : on relit la consommation juste après
        if (q.limit !== null) window.setTimeout(() => void load(), 4000);
        return true;
      }
      toast.error(
        tr(
          `Limite de votre offre atteinte : ${permissionLabel(key)} (${q.used}/${q.limit}).`,
          `تم بلوغ حد عرضك: ${permissionLabel(key)} (${q.used}/${q.limit}).`,
          `Plan limit reached: ${permissionLabel(key)} (${q.used}/${q.limit}).`
        ),
        { description: tr("Contactez l'administration pour passer à une offre supérieure.", "اتصل بالإدارة للانتقال إلى عرض أعلى.", "Contact the administration to upgrade.") }
      );
      return false;
    },
    [quota, load]
  );

  const hasModule = useCallback((module: string) => moduleIncluded(module, can), [can]);

  const closed = useCallback((key: PermissionKey) => !!access?.establishment && !can(key), [access?.establishment, can]);

  const value = useMemo<AccessContextType>(
    () => ({
      loading,
      enforced,
      access,
      isAdmin,
      status,
      readOnly: gated && (status === "expired" || status === "none" || status === "suspended"),
      can,
      hasModule,
      adminCan,
      dirCan,
      quota,
      guard,
      guardQuota,
      closed,
      refresh: load,
    }),
    [loading, enforced, access, isAdmin, status, gated, can, hasModule, adminCan, dirCan, quota, guard, guardQuota, closed, load]
  );
  current = value;

  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAccess() {
  const ctx = useContext(AccessContext);
  if (!ctx) throw new Error("useAccess must be used within an AccessProvider");
  return ctx;
}

/** Affiche ses enfants seulement si la permission est accordée (ou `fallback`) */
export function Can({ perm, children, fallback = null }: { perm: PermissionKey; children: React.ReactNode; fallback?: React.ReactNode }) {
  const { can } = useAccess();
  return <>{can(perm) ? children : fallback}</>;
}
