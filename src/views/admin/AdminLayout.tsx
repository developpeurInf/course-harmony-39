import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "@/lib/router";
import { LayoutDashboard, Users, Layers, CalendarClock, Wallet, ScrollText, ShieldCheck, Palette, Megaphone, Gift, LifeBuoy, LibraryBig, School, ServerCog } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useAccess } from "@/contexts/AccessContext";
import { useAppSettings } from "@/contexts/AppSettingsContext";
import { SpaceShell } from "@/components/layout/SpaceShell";
import { db, useT } from "./adminShared";
import { useConfirm } from "./ConfirmDialog";
import { IS_DEDICATED } from "@/lib/installer";
import { AdminMfaGate } from "./AdminMfa";

/** Espace d'administration : menu propre, réservé aux comptes de l'équipe admin */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const { isAdmin, adminCan, access, loading: accessLoading, enforced } = useAccess();
  const { settings: appSettings } = useAppSettings();
  const navigate = useNavigate();
  const { L } = useT();
  const { pathname } = useLocation();
  const { ask, dialog: confirmDialog } = useConfirm();
  const canSupport = adminCan("admin.support.manage");
  const [supportUnread, setSupportUnread] = useState(0);

  // Pastille du menu Support : tickets à traiter non lus
  useEffect(() => {
    if (!canSupport) return;
    const tick = () => db.rpc("support_unread_count").then(({ data }: any) => setSupportUnread(Number(data) || 0));
    tick();
    const t = setInterval(tick, 60000);
    return () => clearInterval(t);
  }, [canSupport, pathname]);

  useEffect(() => {
    if (!loading && !user) navigate("/login");
  }, [loading, user, navigate]);

  if (loading || accessLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-muted border-t-foreground/70" />
      </div>
    );
  }
  if (!user) return null;

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-center">
        <div className="max-w-sm space-y-3">
          <ShieldCheck className="mx-auto h-10 w-10 text-muted-foreground" />
          <h1 className="text-xl font-semibold tracking-tight text-foreground">{L("Accès réservé à l'administration", "الولوج مخصص للإدارة", "Administration only")}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {enforced
              ? L("Votre compte n'a pas de rôle d'administration.", "حسابك لا يملك صلاحية الإدارة.", "Your account has no administration role.")
              : L(
                  "La base de données n'est pas encore à jour : appliquez la migration « abonnements » dans Supabase.",
                  "قاعدة البيانات غير محدثة بعد: طبّق ترحيل « الاشتراكات » في Supabase.",
                  "The database is not up to date yet: apply the “subscriptions” migration in Supabase."
                )}
          </p>
          <button type="button" onClick={() => navigate("/dashboard")} className="text-sm font-semibold text-primary underline">
            {L("Retour", "رجوع", "Back")}
          </button>
        </div>
      </div>
    );
  }

  const items = [
    { to: "/admin", end: true, icon: LayoutDashboard, label: L("Tableau de bord", "لوحة القيادة", "Dashboard"), show: true },
    { to: "/admin/teachers", icon: Users, label: L("Professeurs", "الأساتذة", "Teachers"), show: true },
    { to: "/admin/establishments", icon: School, label: L("Établissements", "المؤسسات", "Schools"), show: adminCan("admin.establishments.manage") },
    { to: "/admin/installations", icon: ServerCog, label: L("Applications dédiées", "التطبيقات المخصصة", "Dedicated apps"), show: access?.admin_role === "super_admin" && !IS_DEDICATED },
    { to: "/admin/plans", icon: Layers, label: L("Offres", "العروض", "Plans"), show: true },
    { to: "/admin/subscriptions", icon: CalendarClock, label: L("Abonnements", "الاشتراكات", "Subscriptions"), show: true },
    { to: "/admin/payments", icon: Wallet, label: L("Paiements", "الأداءات", "Payments"), show: true },
    { to: "/admin/promos", icon: Gift, label: L("Codes promo", "رموز التخفيض", "Promo codes"), show: adminCan("admin.plans.manage") },
    { to: "/admin/announcements", icon: Megaphone, label: L("Annonces", "الإعلانات", "Announcements"), show: adminCan("admin.settings.manage") },
    { to: "/admin/support", icon: LifeBuoy, label: L("Support", "الدعم", "Support"), show: canSupport, badge: supportUnread },
    { to: "/admin/library", icon: LibraryBig, label: L("Bibliothèque", "المكتبة", "Library"), show: adminCan("admin.library.manage") },
    { to: "/admin/audit", icon: ScrollText, label: L("Journal", "السجل", "Audit log"), show: adminCan("admin.audit.view") },
    { to: "/admin/team", icon: ShieldCheck, label: L("Équipe admin", "فريق الإدارة", "Admin team"), show: true },
    {
      to: "/admin/customization",
      icon: Palette,
      label: L("Personnalisation", "التخصيص", "Customization"),
      show: access?.admin_role === "super_admin" || adminCan("admin.settings.manage"),
    },
  ].filter(i => i.show);

  const handleLogout = () => ask({
    title: L("Se déconnecter ?", "تسجيل الخروج؟", "Log out?"),
    confirmLabel: L("Déconnexion", "تسجيل الخروج", "Log out"),
    destructive: true,
    onConfirm: async () => {
      await logout();
      navigate("/login");
    },
  });

  return (
    <>
      <SpaceShell
        items={items}
        name={appSettings.identity.appName || "Math infini"}
        space={L("Administration", "الإدارة", "Administration")}
        logoUrl={appSettings.identity.logoUrl || null}
        account={user.email}
        onLogout={handleLogout}
      >
        <AdminMfaGate>{children}</AdminMfaGate>
      </SpaceShell>
      {confirmDialog}
    </>
  );
}
