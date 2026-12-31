import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { db } from "@/views/admin/adminShared";

/** Fait partir les messages en attente. Sans effet s'il n'y en a pas ; un échec n'empêche jamais le trajet. */
export const flushPush = () => { void supabase.functions.invoke("transport-push", { body: {} }).catch(() => undefined); };

export type PushState = "loading" | "off" | "on" | "denied" | "install" | "none";
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const within = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => window.setTimeout(() => no(new Error("timeout")), ms))]);

/** Notifications du téléphone du parent, reçues même quand la page est fermée */
export function useParentPush(token: string, lang: string) {
  const [state, setState] = useState<PushState>("loading");

  const register = useCallback(async (sub: PushSubscription) => {
    const { error } = await db.rpc("transport_push_subscribe", { p_token: token, p_sub: sub.toJSON(), p_lang: lang });
    return error?.message || null;
  }, [token, lang]);

  useEffect(() => {
    // l'icône posée sur l'écran d'accueil doit rouvrir le suivi, pas la page d'accueil du site
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const old = link?.href;
    if (link) link.href = `/api/bus-manifest${isIos() ? `?c=${token}` : ""}`;
    const icon = document.createElement("link");
    icon.rel = "apple-touch-icon"; icon.href = "/assets/bus-icon-180.png";
    document.head.appendChild(icon);
    return () => { if (link && old) link.href = old; icon.remove(); };
  }, [token]);

  useEffect(() => {
    let dead = false;
    void (async () => {
      let next: PushState = "off";
      if (!supported()) next = isIos() && !window.matchMedia("(display-mode: standalone)").matches ? "install" : "none";
      else if (Notification.permission === "denied") next = "denied";
      else {
        try {
          const reg = await navigator.serviceWorker.getRegistration("/bus");
          const sub = Notification.permission === "granted" ? await reg?.pushManager.getSubscription() : null;
          // téléphone déjà abonné : ce lien (autre enfant, autre langue) est rattaché aussi
          if (sub && !(await register(sub))) next = "on";
        } catch { /* le bouton reste proposé */ }
      }
      if (!dead) setState(next);
    })();
    return () => { dead = true; };
  }, [register]);

  /** Renvoie un message d'erreur, ou null */
  const enable = useCallback(async (): Promise<string | null> => {
    try {
      const answer = await Notification.requestPermission();
      if (answer !== "granted") { setState(answer === "denied" ? "denied" : "off"); return null; }
      const { data, error } = await supabase.functions.invoke("transport-push", { body: { action: "key" } });
      if (error || !data?.key) return "service";
      await navigator.serviceWorker.register("/sw-bus.js", { scope: "/bus" });
      const reg = await within(navigator.serviceWorker.ready, 10000);
      const old = await reg.pushManager.getSubscription();
      // clé changée (application réinstallée) : l'ancien abonnement ne marche plus
      if (old && old.options.applicationServerKey && btoa(String.fromCharCode(...new Uint8Array(old.options.applicationServerKey))) !== btoa(String.fromCharCode(...bytes(data.key)))) await old.unsubscribe();
      const sub = await within(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(data.key) }), 20000);
      const e = await register(sub);
      if (e) return e;
      setState("on");
      return null;
    } catch (e) { return (e as Error).message || "service"; }
  }, [register]);

  const disable = useCallback(async () => {
    const reg = await navigator.serviceWorker.getRegistration("/bus");
    const sub = await reg?.pushManager.getSubscription();
    // seulement cet enfant : le téléphone peut en suivre d'autres
    if (sub) await db.rpc("transport_push_unsubscribe", { p_token: token, p_endpoint: sub.endpoint });
    setState("off");
  }, [token]);
  return { state, enable, disable };
}
