"use client";

import { Suspense, useEffect, useRef, type ComponentProps, type ComponentType } from "react";
import { lazyWithRetry } from "@/lib/lazyWithRetry";

/**
 * Fenêtre (dialogue) chargée à la demande : son code ne pèse pas sur l'ouverture de la page.
 * - rien n'est rendu tant que `isOpen(props)` n'a pas été vrai une première fois ;
 * - une fois la page affichée et le navigateur au repos, le code est préparé en
 *   arrière-plan : la première ouverture est donc immédiate.
 */
export function lazyDialog<T extends ComponentType<any>>(
  load: () => Promise<{ default: T }>,
  isOpen: (props: ComponentProps<T>) => boolean,
) {
  const Lazy = lazyWithRetry(load) as unknown as ComponentType<any>;
  let warmed = false;

  return function LazyDialog(props: ComponentProps<T>) {
    const opened = useRef(false);
    if (isOpen(props)) opened.current = true;

    useEffect(() => {
      if (warmed) return;
      const timer = window.setTimeout(() => {
        const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
        if (warmed || conn?.saveData) return;
        warmed = true;
        load().catch(() => { warmed = false; });
      }, 3000);
      return () => window.clearTimeout(timer);
    }, []);

    if (!opened.current) return null;
    return (
      <Suspense fallback={null}>
        <Lazy {...props} />
      </Suspense>
    );
  };
}

/**
 * Partie de page (onglet, panneau) chargée seulement quand elle est affichée,
 * avec une zone grise pendant le court téléchargement.
 */
export function lazyPanel<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  const Lazy = lazyWithRetry(load) as unknown as ComponentType<any>;
  return function LazyPanel(props: ComponentProps<T>) {
    return (
      <Suspense fallback={<div className="h-48 w-full animate-pulse rounded-lg bg-muted/60" aria-busy="true" />}>
        <Lazy {...props} />
      </Suspense>
    );
  };
}
