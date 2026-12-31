import { useCallback, useEffect, useRef, useState } from "react";

/** Lecture répétée, suspendue quand la page est cachée et reprise aussitôt au retour */
export function usePoll<T>(read: () => Promise<{ data: T | null; error: { message: string } | null }>, everyMs: number, enabled = true) {
  const [data, setData] = useState<T | null>(null);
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
    if (!r.error) setData(r.data);
  }, []);
  useEffect(() => {
    if (!enabled) return;
    let timer = 0, dead = false;
    const loop = async () => {
      window.clearTimeout(timer);
      if (document.visibilityState === "visible") await reload();
      if (!dead) timer = window.setTimeout(loop, everyMs);
    };
    const wake = () => { if (document.visibilityState === "visible") void loop(); };
    void loop();
    document.addEventListener("visibilitychange", wake);
    return () => { dead = true; window.clearTimeout(timer); document.removeEventListener("visibilitychange", wake); };
  }, [everyMs, enabled, reload]);
  return { data, error, reload };
}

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
