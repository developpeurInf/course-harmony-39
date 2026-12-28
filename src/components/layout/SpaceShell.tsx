import { Fragment, Suspense, useEffect, useRef } from "react";
import { LogOut, type LucideIcon } from "lucide-react";
import { NavLink, useLocation } from "@/lib/router";
import { LanguageSelector } from "@/components/LanguageSelector";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BrandMark } from "@/components/AppBrand";
import { cn } from "@/lib/utils";
import { useT } from "@/views/admin/adminShared";

export interface SpaceItem {
  to: string;
  end?: boolean;
  icon: LucideIcon;
  label: string;
  badge?: number;
  /** titre de groupe affiché au-dessus de cette entrée */
  section?: string;
}

/** Coquille d'un espace de gestion (administration, direction d'établissement) : menu, barre du haut, contenu */
export function SpaceShell({ items, name, space, logoUrl, account, onLogout, children }: {
  items: SpaceItem[];
  name: string;
  /** nom de l'espace, sous le nom de l'application */
  space: string;
  logoUrl: string | null;
  account: string;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const { L, rtl } = useT();
  const { pathname } = useLocation();
  const mobileNav = useRef<HTMLElement>(null);

  // Téléphone : la pastille active reste visible dans la barre défilante
  useEffect(() => {
    const nav = mobileNav.current;
    if (!nav) return;
    const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
    if (!active) return;
    // calcul manuel (scrollIntoView({inline}) est imprécis sur iOS 12 et ferait aussi défiler la page)
    const navRect = nav.getBoundingClientRect();
    const r = active.getBoundingClientRect();
    if (r.left < navRect.left || r.right > navRect.right) {
      nav.scrollLeft += r.left - navRect.left - (navRect.width - r.width) / 2;
    }
  }, [pathname, items.length, rtl]);

  return (
    <div dir={rtl ? "rtl" : "ltr"} className="flex app-viewport overflow-hidden bg-background">
      {/* Menu latéral (ordinateur / iPad paysage) */}
      <aside className="hidden w-60 flex-shrink-0 flex-col border-e bg-sidebar lg:flex">
        <div className="flex h-14 items-center px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark logoUrl={logoUrl} alt="" size="sm" />
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-semibold">{name}</p>
              <p className="truncate text-2xs text-muted-foreground">{space}</p>
            </div>
          </div>
        </div>
        <nav aria-label={L("Menu principal", "القائمة الرئيسية", "Main menu")} className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-2">
          {items.map(it => (
            <Fragment key={it.to}>
            {it.section && <p className="px-2.5 pb-1 pt-4 text-2xs font-medium uppercase tracking-wider text-muted-foreground rtl:normal-case rtl:tracking-normal">{it.section}</p>}
            <NavLink
              to={it.to}
              end={it.end}
              className={({ isActive }) =>
                cn(
                  "flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium transition-colors",
                  isActive ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
                )
              }
            >
              <it.icon className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
              {it.label}
              {it.badge ? <span className="ms-auto rounded-full bg-primary px-1.5 text-[11px] font-semibold tabular-nums text-primary-foreground">{it.badge}</span> : null}
            </NavLink>
            </Fragment>
          ))}
        </nav>
        <div className="space-y-1 border-t p-2.5">
          <div className="flex items-center gap-2">
            <LanguageSelector placement="top" align="start" />
            <ThemeToggle placement="top" align="start" />
          </div>
          <p className="truncate px-2 text-xs text-muted-foreground">{account}</p>
          <button type="button" onClick={onLogout} className="flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-[13px] font-medium text-destructive hover:bg-destructive/10">
            <LogOut className="h-4 w-4" />
            {L("Déconnexion", "تسجيل الخروج", "Log out")}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Barre du haut (téléphone / tablette) */}
        <header className="pt-safe flex-shrink-0 border-b bg-background lg:hidden">
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <BrandMark logoUrl={logoUrl} alt="" size="sm" />
              <span className="truncate text-sm font-semibold">{space}</span>
            </div>
            <div className="flex items-center gap-1">
              <LanguageSelector />
              <ThemeToggle />
              <button type="button" onClick={onLogout} aria-label={L("Déconnexion", "تسجيل الخروج", "Log out")} title={L("Déconnexion", "تسجيل الخروج", "Log out")} className="flex h-9 w-9 items-center justify-center rounded-md text-destructive hover:bg-destructive/10">
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
          <nav ref={mobileNav} aria-label={L("Menu principal", "القائمة الرئيسية", "Main menu")} className="flex gap-1 overflow-x-auto px-2 pb-2" style={{ WebkitOverflowScrolling: "touch" } as any}>
            {items.map(it => (
              <NavLink
                key={it.to}
                to={it.to}
                end={it.end}
                className={({ isActive }) =>
                  cn(
                    "flex h-8 flex-shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium",
                    isActive ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
                  )
                }
              >
                <it.icon className="h-3.5 w-3.5" />
                {it.label}
                {it.badge ? <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold tabular-nums text-primary-foreground">{it.badge}</span> : null}
              </NavLink>
            ))}
          </nav>
        </header>

        <main className="relative flex-1 overflow-y-auto overflow-x-hidden px-4 py-5 pb-24 sm:px-6 md:py-8">
          <div className="mx-auto w-full max-w-6xl">
            <Suspense
              fallback={
                <div className="flex min-h-[40vh] items-center justify-center">
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-muted border-t-foreground/70" />
                </div>
              }
            >
              {children}
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
