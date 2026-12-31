import { useEffect } from "react";
import { AlertTriangle, BarChart3, BookOpen, Bus, CalendarClock, CalendarCheck, FolderKanban, GraduationCap, LayoutDashboard, Megaphone, Palette, ScrollText, ShieldCheck, ShieldOff, Users } from "lucide-react";
import { Navigate, useLocation, useNavigate } from "@/lib/router";
import { useAuth } from "@/contexts/AuthContext";
import { useAccess } from "@/contexts/AccessContext";
import { SpaceShell } from "@/components/layout/SpaceShell";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/views/admin/ConfirmDialog";
import { fmtDate, useT } from "@/views/admin/adminShared";
import type { DirKey } from "@/lib/establishment";

/** Espace de la direction d'un établissement : chaque page n'apparaît que si le droit est accordé */
export default function DirectionLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const { access, isAdmin, dirCan, loading: accessLoading } = useAccess();
  const { L, lang, rtl } = useT();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { ask, dialog } = useConfirm();

  useEffect(() => {
    if (!loading && !user) navigate("/login", { replace: true, state: { from: { pathname } } });
    // seule la perte de session déclenche la redirection
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user, navigate]);

  if (loading || (user && accessLoading)) {
    return (
      <div className="flex min-h-screen items-center justify-center" role="status">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-muted border-t-foreground/70" />
      </div>
    );
  }
  if (!user) return null;
  if (isAdmin) return <Navigate to="/admin" />;
  if (user.role !== "director") return <Navigate to="/dashboard" />;

  const out = async () => {
    await logout();
    navigate("/login");
  };
  const school = access?.establishment;
  const pages: { to: string; end?: boolean; icon: typeof Users; label: string; section?: string; need?: DirKey | DirKey[] }[] = [
    { to: "/direction", end: true, icon: LayoutDashboard, label: L("Tableau de bord", "لوحة القيادة", "Dashboard") },
    { to: "/direction/teachers", icon: Users, label: L("Professeurs", "الأساتذة", "Teachers"), need: "dir.teachers.view", section: L("Organisation", "التنظيم", "Organisation") },
    { to: "/direction/classes", icon: FolderKanban, label: L("Classes", "الأقسام", "Classes"), need: "dir.classes.view" },
    { to: "/direction/students", icon: GraduationCap, label: L("Élèves", "التلاميذ", "Students"), need: "dir.students.view" },
    { to: "/direction/timetable", icon: CalendarClock, label: L("Emploi du temps", "استعمال الزمن", "Timetable"), need: ["dir.classes.view", "dir.timetable.manage"] },
    { to: "/direction/transport", icon: Bus, label: L("Transport scolaire", "النقل المدرسي", "School transport"), need: "dir.transport.view" },
    { to: "/direction/contents", icon: BookOpen, label: L("Cours et évaluations", "الدروس والتقويمات", "Courses & assessments"), need: "dir.content.view", section: L("Suivi", "التتبع", "Tracking") },
    { to: "/direction/results", icon: BarChart3, label: L("Résultats", "النتائج", "Results"), need: "dir.results.view" },
    { to: "/direction/attendance", icon: CalendarCheck, label: L("Absences", "الغياب", "Absences"), need: "dir.attendance.view" },
    { to: "/direction/announcements", icon: Megaphone, label: L("Annonces", "الإعلانات", "Announcements"), need: "dir.announce.send", section: L("Établissement", "المؤسسة", "School") },
    { to: "/direction/permissions", icon: ShieldCheck, label: L("Habilitations", "الصلاحيات", "Permissions"), need: ["dir.teachers.permissions", "dir.students.modules", "dir.team.manage"] },
    { to: "/direction/settings", icon: Palette, label: L("Identité et réglages", "الهوية والإعدادات", "Identity & settings"), need: "dir.settings.manage" },
    { to: "/direction/log", icon: ScrollText, label: L("Journal", "السجل", "Activity log"), need: "dir.log.view" },
  ];
  const allowed = (need?: DirKey | DirKey[]) => !need || (Array.isArray(need) ? need.some(dirCan) : dirCan(need));
  const items = pages.filter((p) => allowed(p.need));
  const current = pages.filter((p) => pathname === p.to || pathname.startsWith(p.to + "/")).sort((a, b) => b.to.length - a.to.length)[0];
  const blocked = !school || school.status === "suspended" || school.status === "none" || access?.account_status === "suspended";

  return (
    <>
      <SpaceShell
        items={blocked ? [] : items}
        name={school?.name || L("Direction", "الإدارة", "Management")}
        space={school?.role === "vice_director" ? L("Vice-direction", "نيابة الإدارة", "Deputy head") : L("Espace direction", "فضاء الإدارة", "Management space")}
        logoUrl={school?.logo_url || null}
        account={user.name || user.email}
        onLogout={() => ask({ title: L("Se déconnecter ?", "تسجيل الخروج؟", "Log out?"), confirmLabel: L("Déconnexion", "تسجيل الخروج", "Log out"), destructive: true, onConfirm: out })}
      >
        {blocked ? (
          <div className="mx-auto max-w-md py-16 text-center">
            <ShieldOff className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
            <h1 className="text-xl font-semibold">{L("Accès suspendu", "الولوج موقوف", "Access suspended")}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {school?.status === "none"
                ? L("L'abonnement de votre établissement n'a pas encore commencé.", "لم يبدأ اشتراك مؤسستك بعد.", "Your school's subscription has not started yet.")
                : L("Contactez l'administration de l'application. Vos données sont conservées.", "اتصل بإدارة التطبيق. بياناتك محفوظة.", "Contact the app administration. Your data is kept.")}
            </p>
            {school?.suspended_reason && <p className="mt-4 rounded-md border bg-card p-3 text-sm" dir="auto">{school.suspended_reason}</p>}
          </div>
        ) : (
          <>
            {(school.status === "expired" || school.status === "grace") && (
              <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {school.status === "expired"
                  ? L("L'abonnement de l'établissement a expiré : consultation seulement. Contactez l'administration pour le renouveler.", "انتهى اشتراك المؤسسة: الاطلاع فقط. اتصل بالإدارة لتجديده.", "The school's subscription has expired: read-only. Contact the administration to renew it.")
                  : L(`L'abonnement est arrivé à sa fin le ${fmtDate(school.ends_at, lang)}. Renouvelez-le pour éviter le passage en lecture seule.`, `انتهى الاشتراك في ${fmtDate(school.ends_at, lang)}. جدده لتفادي وضع القراءة فقط.`, `The subscription ended on ${fmtDate(school.ends_at, lang)}. Renew it to avoid read-only mode.`)}
              </div>
            )}
            {current && allowed(current.need) ? children : (
              <div className="py-16 text-center text-sm text-muted-foreground" dir={rtl ? "rtl" : "ltr"}>
                <ShieldOff className="mx-auto mb-3 h-8 w-8 opacity-60" />
                {L("Votre compte n'a pas accès à cette page.", "حسابك لا يملك صلاحية هذه الصفحة.", "Your account cannot open this page.")}
                <div className="mt-4"><Button variant="outline" onClick={() => navigate("/direction")}>{L("Tableau de bord", "لوحة القيادة", "Dashboard")}</Button></div>
              </div>
            )}
          </>
        )}
      </SpaceShell>
      {dialog}
    </>
  );
}
