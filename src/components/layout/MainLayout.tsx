import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useClassModule } from "@/lib/classModules";
import { Navigate, useLocation, useNavigate } from "@/lib/router";
import { isTransportStaff, useAuth } from "@/contexts/AuthContext";
import { useAccess } from "@/contexts/AccessContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { SubscriptionBanner } from "@/components/access/AccessUi";
import { useSessionTracking } from "@/hooks/useSessionTracking";
import { ArrowUp, ArrowDown, Info, AlertTriangle, CheckCircle2, X } from "lucide-react";
import { useAppSettings } from "@/contexts/AppSettingsContext";
import type { Lang } from "@/lib/appSettings";
import { Button } from "@/components/ui/button";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { LiveQuizBanner } from "@/components/LiveQuizBanner";
import { MeetLiveBanner } from "@/components/meet/MeetLiveBanner";
import { BroadcastBanner } from "@/components/BroadcastBanner";
import { pickText } from "@/lib/appSettings";
import { installIOSFocusScrollFix } from "@/components/ui/ui-i18n";
import { BootShell } from "./BootShell";
import Sidebar from "./Sidebar";
import TopNav from "./TopNav";
import BottomNav from "./BottomNav";
import { ClassSetupPrompt } from "@/components/classes/ClassSetupDialog";

/** Empreinte courte d'un texte (pour mémoriser qu'une annonce précise a été fermée). */
function textHash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

const ANNOUNCEMENT_TONES = {
  info: {
    box: "border-primary/30 bg-accent text-primary   ",
    icon: "text-primary ",
    Icon: Info,
  },
  warning: {
    box: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100",
    icon: "text-amber-600 dark:text-amber-400",
    Icon: AlertTriangle,
  },
  success: {
    box: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100",
    icon: "text-emerald-600 dark:text-emerald-400",
    Icon: CheckCircle2,
  },
} as const;

/**
 * Bandeau d'annonce de l'administration (Personnalisation → Textes), affiché en haut du
 * contenu pour tous les utilisateurs connectés ; fermable (mémorisé par utilisateur et par texte).
 */
const AnnouncementBanner = ({ userId, language }: { userId: string; language: string }) => {
  const { settings, text } = useAppSettings();
  const lang = (language === "ar" || language === "en" ? language : "fr") as Lang;
  const message = text(settings.texts?.announcement, lang);
  const hash = message ? textHash(message) : "";
  const storageKey = `app-announcement-dismissed-${userId}`;
  const [dismissed, setDismissed] = useState<string | null>(() => {
    try { return localStorage.getItem(storageKey); } catch { return null; }
  });
  useEffect(() => {
    try { setDismissed(localStorage.getItem(storageKey)); } catch { setDismissed(null); }
  }, [storageKey]);

  if (!message || dismissed === hash) return null;
  const tone = ANNOUNCEMENT_TONES[settings.texts?.announcementTone as keyof typeof ANNOUNCEMENT_TONES] || ANNOUNCEMENT_TONES.info;
  const ToneIcon = tone.Icon;
  const closeLabel = lang === "ar" ? "إخفاء الإعلان" : lang === "en" ? "Dismiss announcement" : "Masquer l'annonce";
  const dismiss = () => {
    try { localStorage.setItem(storageKey, hash); } catch { /* stockage indisponible */ }
    setDismissed(hash);
  };

  return (
    <div
      role="status"
      dir={lang === "ar" ? "rtl" : "ltr"}
      className={`mb-4 flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm print:hidden sm:px-4 ${tone.box}`}
    >
      <ToneIcon className={`mt-0.5 h-4 w-4 shrink-0 ${tone.icon}`} aria-hidden="true" />
      <p className="min-w-0 flex-1 whitespace-pre-line break-words leading-relaxed">{message}</p>
      <button
        type="button"
        onClick={dismiss}
        className="-m-1 shrink-0 rounded-lg p-1.5 opacity-70 transition-opacity hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={closeLabel}
        title={closeLabel}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};

/** Distance de défilement à partir de laquelle les boutons Haut / Bas apparaissent */
const SCROLL_THRESHOLD = 400;

const MainLayout = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  const { isAdmin } = useAccess();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const [scrollState, setScrollState] = useState({ top: false, bottom: false });
  const { settings: appSettings, text: settingText, feature } = useAppSettings();
  const showBottomNav = feature("bottomNav");
  const classModule = useClassModule();
  // Pages « plein écran » (outil de travail) : pas de marge, pas de largeur max, pas de pied de page
  const isWorkspace = location.pathname.startsWith("/pdf-editor") || location.pathname.startsWith("/office/") || location.pathname.startsWith("/geogebra/") ||location.pathname.startsWith("/messages") || /^\/rooms\/[^/]+\/messages/.test(location.pathname);
  const footerText = settingText(appSettings.texts?.footer, (language === "ar" || language === "en" ? language : "fr") as Lang);

  const tr = (fr: string, ar: string, en: string) => (language === "ar" ? ar : language === "en" ? en : fr);

  // Initialize session tracking for students
  useSessionTracking();

  // iOS : le champ actif reste visible au-dessus du clavier
  useEffect(() => {
    installIOSFocusScrollFix();
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      // replace : le bouton « Retour » ne ramène pas vers une page protégée ;
      // state.from : après connexion, Login renvoie vers la page demandée
      navigate("/login", {
        replace: true,
        state: { from: { pathname: location.pathname, search: location.search, hash: location.hash } },
      });
    }
    // location volontairement exclue : seule la perte de session déclenche la redirection
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading, navigate]);

  const recompute = useCallback(() => {
    const el = mainRef.current;
    if (!el) return;
    const scrolled = el.scrollTop;
    const remaining = el.scrollHeight - el.clientHeight - scrolled;
    const next = {
      top: scrolled > SCROLL_THRESHOLD,
      bottom: scrolled > SCROLL_THRESHOLD && remaining > SCROLL_THRESHOLD,
    };
    setScrollState((prev) => (prev.top === next.top && prev.bottom === next.bottom ? prev : next));
  }, []);

  // Défilement, redimensionnement de la fenêtre et du contenu (ResizeObserver si disponible)
  useEffect(() => {
    const mainEl = mainRef.current;
    if (!mainEl) return;

    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        recompute();
      });
    };

    mainEl.addEventListener("scroll", schedule, { passive: true } as AddEventListenerOptions);
    window.addEventListener("resize", schedule);

    let observer: { observe: (el: Element) => void; disconnect: () => void } | null = null;
    const RO = (window as any).ResizeObserver;
    if (RO) {
      observer = new RO(schedule);
      observer!.observe(mainEl);
      for (let i = 0; i < mainEl.children.length; i++) observer!.observe(mainEl.children[i]);
    }

    recompute();
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      mainEl.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (observer) observer.disconnect();
    };
    // user : <main> n'existe qu'une fois l'utilisateur chargé
  }, [recompute, user, loading]);

  // Changement de page : nouveau contenu, on recalcule (immédiatement puis après le rendu différé)
  useEffect(() => {
    recompute();
    const timer = window.setTimeout(recompute, 500);
    return () => window.clearTimeout(timer);
  }, [location.pathname, recompute]);

  const scrollMain = (top: number) => {
    const el = mainRef.current;
    if (!el) return;
    try {
      el.scrollTo({ top, behavior: "smooth" });
    } catch {
      el.scrollTop = top; // Safari < 14 : pas d'options de scrollTo sur un élément
    }
  };

  if (loading) {
    return (
      <BootShell />
    );
  }

  if (!user) {
    return null; // Will redirect to login
  }

  // Les comptes de l'équipe d'administration ont leur propre espace
  if (isAdmin) {
    return <Navigate to="/admin" replace />;
  }

  // Direction d'un établissement : espace séparé
  if (user.role === "director") {
    return <Navigate to="/direction" replace />;
  }
  if (isTransportStaff(user.role)) {
    return <Navigate to="/driver" replace />;
  }

  // Maintenance : application fermée aux profs et élèves (l'équipe admin garde l'accès)
  if (appSettings.maintenance?.enabled) {
    return (
      <div dir={language === "ar" ? "rtl" : "ltr"} className="flex min-h-screen items-center justify-center bg-background p-6 text-center">
        <div className="max-w-md space-y-3">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="text-xl font-semibold tracking-tight text-foreground">{tr("Maintenance en cours", "صيانة جارية", "Maintenance in progress")}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{pickText(appSettings.maintenance.message, (language as Lang) || "fr")}</p>
          <Button variant="outline" onClick={() => window.location.reload()}>{tr("Réessayer", "إعادة المحاولة", "Try again")}</Button>
        </div>
      </div>
    );
  }

  const topLabel = tr("Aller en haut", "الانتقال إلى الأعلى", "Back to top");
  const bottomLabel = tr("Aller en bas", "الانتقال إلى الأسفل", "Go to bottom");
  const floatingBtn =
    "h-9 w-9 rounded-md border bg-card text-muted-foreground shadow-md hover:bg-muted hover:text-foreground";

  return (
    <div className={`${showBottomNav ? "with-bottomnav " : ""}flex app-viewport bg-background overflow-hidden`}>
      <aside className="z-20 hidden h-full max-h-screen w-64 flex-shrink-0 overflow-hidden border-e lg:flex">
        <Sidebar />
      </aside>
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden relative">
        <TopNav />
        <ClassSetupPrompt />
        <main
          ref={mainRef}
          className={
            isWorkspace
              ? `flex flex-1 flex-col overflow-hidden ${showBottomNav ? "pb-bottomnav-tight " : ""}`
              : `flex-1 overflow-y-auto overflow-x-hidden px-4 py-5 pb-12 sm:px-6 md:py-8 ${showBottomNav ? "pb-bottomnav " : ""}touch-auto`
          }
        >
          <div className={isWorkspace ? "flex min-h-0 w-full flex-1 flex-col" : "mx-auto w-full max-w-7xl"}>
          <Suspense
            fallback={
              <div className="flex min-h-[40vh] items-center justify-center">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-muted border-t-foreground/70" />
              </div>
            }
          >
            <AnnouncementBanner userId={user.id} language={language} />
            <BroadcastBanner userId={user.id} language={language} />
            <SubscriptionBanner />
            {user.role === "student" && <LiveQuizBanner language={language} />}
            {user.role === "student" && feature("meet") && classModule("meet") && <MeetLiveBanner language={language} />}
            <ErrorBoundary resetKey={location.pathname}>{children}</ErrorBoundary>
          </Suspense>
          {footerText && !isWorkspace && (
            <footer
              dir={language === "ar" ? "rtl" : "ltr"}
              className="mt-10 border-t border-border/60 pt-4 text-center text-xs text-muted-foreground whitespace-pre-line break-words print:hidden"
            >
              {footerText}
            </footer>
          )}
          </div>
        </main>

        {/* Boutons flottants Haut / Bas (après 400 px de défilement) */}
        {(scrollState.top || scrollState.bottom) && (
          <div className="safe-bottom-offset fixed right-4 sm:right-6 rtl:right-auto rtl:left-4 sm:rtl:right-auto sm:rtl:left-6 z-30 flex flex-col gap-2 print:hidden">
            {scrollState.top && (
              <Button
                type="button"
                variant="secondary"
                size="icon"
                onClick={() => scrollMain(0)}
                className={floatingBtn}
                title={topLabel}
                aria-label={topLabel}
              >
                <ArrowUp className="h-5 w-5" />
              </Button>
            )}
            {scrollState.bottom && (
              <Button
                type="button"
                variant="secondary"
                size="icon"
                onClick={() => scrollMain(mainRef.current ? mainRef.current.scrollHeight : 0)}
                className={floatingBtn}
                title={bottomLabel}
                aria-label={bottomLabel}
              >
                <ArrowDown className="h-5 w-5" />
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Navigation du bas : téléphones / tablettes (< lg), élèves et professeurs */}
      <BottomNav />
    </div>
  );
};

export default MainLayout;
