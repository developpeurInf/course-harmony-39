/* Notifications du transport scolaire pour les parents (page /bus). Ne garde aucune page en mémoire. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* message vide */ }
  e.waitUntil(self.registration.showNotification(m.title || "Transport scolaire", {
    body: [m.body, m.school].filter(Boolean).join("\n"), tag: m.tag || "transport", renotify: true, requireInteraction: !!m.strong,
    vibrate: m.strong ? [300, 150, 300, 150, 300] : [200], lang: m.lang, dir: m.lang === "ar" ? "rtl" : "ltr", data: { url: m.url || "/bus" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data.url, self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (list) => {
    const page = list.find((c) => new URL(c.url).pathname === "/bus");
    if (!page) return self.clients.openWindow(url);
    if (page.url !== url) await page.navigate(url).catch(() => null);
    return page.focus();
  }));
});
