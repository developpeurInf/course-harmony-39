import { useCallback, useEffect, useRef, useState } from "react";
import { memGet, memSet } from "@/lib/bootCache";
import type { ChildTransport } from "./types";

/**
 * Lecture répétée, suspendue quand la page est cachée et reprise aussitôt au retour.
 * `everyMs` peut dépendre de la dernière réponse (plus rapide quand un véhicule roule) ; avec `cacheKey`,
 * la dernière réponse connue s'affiche dès le retour sur la page.
 */
export function usePoll<T>(read: () => Promise<{ data: T | null; error: { message: string } | null }>, everyMs: number | ((last: T | null) => number), enabled = true, cacheKey?: string) {
  const [data, setData] = useState<T | null>(() => (cacheKey && memGet<T>(cacheKey)) || null);
  const every = useRef(everyMs);
  every.current = everyMs;
  const last = useRef<T | null>(data);
  const fixed = typeof everyMs === "number" ? everyMs : 0;
  const [error, setError] = useState<string | null>(null);
  const fn = useRef(read);
  fn.current = read;
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const n = ++seq.current;
    let r: { data: T | null; error: { message: string } | null };
    try { r = await fn.current(); } catch (e) { r = { data: null, error: { message: (e as Error).message } }; }
    if (n !== seq.current) return;
    setError(r.error ? r.error.message : null);
    if (r.error) return;
    last.current = r.data;
    if (cacheKey) memSet(cacheKey, r.data);
    setData(r.data);
  }, [cacheKey]);
  useEffect(() => {
    if (!enabled) return;
    let timer = 0, dead = false;
    const loop = async () => {
      window.clearTimeout(timer);
      if (document.visibilityState === "visible") await reload();
      if (!dead) timer = window.setTimeout(loop, typeof every.current === "function" ? every.current(last.current) : every.current);
    };
    const wake = () => { if (document.visibilityState === "visible") void loop(); };
    void loop();
    document.addEventListener("visibilitychange", wake);
    return () => { dead = true; window.clearTimeout(timer); document.removeEventListener("visibilitychange", wake); };
  }, [fixed, enabled, reload]);
  return { data, error, reload };
}

/** Suivi d'un enfant : plus fréquent quand le véhicule arrive dans moins de 10 minutes */
export const trackEvery = (d: ChildTransport | null) => {
  const eta = d?.trip?.eta;
  return eta && new Date(eta).getTime() - Date.now() < 10 * 60000 ? 4000 : 8000;
};

/** Heure courante, rafraîchie régulièrement, calée sur l'heure du serveur */
export function useNow(serverNow?: string | null, everyMs = 5000) {
  const skew = useRef(0);
  useEffect(() => { if (serverNow) skew.current = new Date(serverNow).getTime() - Date.now(); }, [serverNow]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(t);
  }, [everyMs]);
  return now + skew.current;
}
