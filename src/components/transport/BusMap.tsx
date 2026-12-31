import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJSONSource, Map as MlMap, Marker, StyleSpecification } from "maplibre-gl";
import { MapPinOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/views/admin/adminShared";
import type { LatLng } from "@/lib/transport/types";

/**
 * Carte du transport scolaire : MapLibre avec les fonds libres d'OpenFreeMap (OpenStreetMap),
 * sans clé ni abonnement. Les véhicules glissent d'une position à la suivante.
 */
export interface MapBus extends LatLng { id: string; label?: string; color: string; heading?: number | null; stale?: boolean; active?: boolean }
export interface MapStop extends LatLng { id: string; text: string; color: string; title?: string; done?: boolean; big?: boolean }
export interface MapLine { id: string; coords: [number, number][]; color: string; faded?: boolean; dashed?: boolean }

const STYLES = { light: "https://tiles.openfreemap.org/styles/liberty", dark: "https://tiles.openfreemap.org/styles/dark" };
/** Centre du Maroc habité, quand rien n'est encore placé */
const DEFAULT_CENTER: [number, number] = [-7.0, 32.6];

const isDark = () => document.documentElement.classList.contains("dark");

/** Style adapté : noms dans la langue de l'écran, sans tracé de frontières (inutile à l'échelle d'une ville) */
async function loadStyle(dark: boolean, lang: string): Promise<StyleSpecification> {
  const empty = { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": dark ? "#1b1f27" : "#eef0ec" } }] } as StyleSpecification;
  try {
    const res = await fetch(STYLES[dark ? "dark" : "light"]);
    if (!res.ok) return empty;
    const style = (await res.json()) as StyleSpecification;
    const names = lang === "ar" ? ["name:ar", "name"] : [`name:${lang}`, "name:latin", "name"];
    style.layers = style.layers.filter((l) => !("source-layer" in l && l["source-layer"] === "boundary")).map((l) => {
      const layout = l.layout as Record<string, unknown> | undefined;
      if (l.type !== "symbol" || !layout?.["text-field"] || !JSON.stringify(layout["text-field"]).includes("name")) return l;
      return { ...l, layout: { ...layout, "text-field": ["coalesce", ...names.map((n) => ["get", n])] } } as typeof l;
    });
    return style;
  } catch {
    return empty;  // pas de réseau : positions et tracés restent visibles sur un fond uni
  }
}

const el = (tag: string, css: string, text = "") => {
  const x = document.createElement(tag);
  x.style.cssText = css;
  x.textContent = text;
  return x;
};
const BUS_SVG = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6v6M16 6v6M2 12h20M18 18h2a1 1 0 0 0 1-1l1-5-1.6-5.6A2 2 0 0 0 18.500 5H5.500a2 2 0 0 0-1.900 1.400L2 12v5a1 1 0 0 0 1 1h2"/><circle cx="7.500" cy="18" r="2"/><circle cx="16.500" cy="18" r="2"/><path d="M10 18h4"/></svg>';
const SCHOOL_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10 12 5 2 10l10 5 10-5Z"/><path d="M6 12v5c3 2.500 9 2.500 12 0v-5M22 10v6"/></svg>';
const HOME_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/><path d="M9 21v-8h6v8"/></svg>';

function busElement(b: MapBus) {
  const root = el("div", "position:relative;width:40px;height:40px;cursor:pointer");
  const arrow = el("div", "position:absolute;inset:-9px;transition:transform .5s");
  arrow.dataset.part = "arrow";
  arrow.appendChild(el("div", "position:absolute;left:50%;top:0;margin-left:-7px;border:7px solid transparent;border-top:0;border-bottom:11px solid currentColor"));
  const disc = el("div", "position:absolute;inset:0;border-radius:50%;border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center");
  disc.dataset.part = "disc";
  disc.innerHTML = BUS_SVG;
  const label = el("div", "position:absolute;top:44px;left:50%;transform:translateX(-50%);white-space:nowrap;font:600 11px/1.5 system-ui,sans-serif;background:#fff;color:#111;padding:0 7px;border-radius:9px;box-shadow:0 1px 4px rgba(0,0,0,.3)");
  label.dataset.part = "label";
  root.append(arrow, disc, label);
  paintBus(root, b);
  return root;
}
function paintBus(root: HTMLElement, b: MapBus) {
  const part = (n: string) => root.querySelector<HTMLElement>(`[data-part=${n}]`)!;
  const color = b.stale ? "#8a8f98" : b.color;
  part("disc").style.background = color;
  part("arrow").style.color = color;
  part("arrow").style.transform = `rotate(${b.heading ?? 0}deg)`;
  part("arrow").style.display = b.heading === null || b.heading === undefined || b.stale ? "none" : "";
  part("label").textContent = b.label || "";
  part("label").style.display = b.label ? "" : "none";
  root.style.zIndex = b.active ? "30" : "20";
  root.setAttribute("aria-label", b.label || "bus");
}
function stopElement(s: MapStop) {
  const size = s.big ? 30 : 24;
  const x = el("div", `min-width:${size}px;height:${size}px;padding:0 5px;border-radius:${size}px;border:2.5px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.35);background:${s.color};color:#fff;font:700 ${s.big ? 13 : 11}px/${size - 5}px system-ui,sans-serif;text-align:center;box-sizing:border-box;opacity:${s.done ? ".55" : "1"}`, s.text);
  if (s.title) x.title = s.title;
  return x;
}
const placeElement = (svg: string, color: string) => {
  const x = el("div", `width:34px;height:34px;border-radius:10px;background:${color};border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center`);
  x.innerHTML = svg;
  return x;
};

export interface BusMapProps {
  school?: LatLng | null; home?: LatLng | null; buses?: MapBus[]; stops?: MapStop[]; lines?: MapLine[];
  /** repère à déplacer ; un clic sur la carte le place aussi */
  pick?: LatLng | null; onPick?: (p: LatLng) => void;
  /** la carte suit ce véhicule */
  follow?: string | null;
  /** la carte se recadre quand cette valeur change */
  fit?: string;
  onBus?: (id: string) => void; onStop?: (id: string) => void;
  className?: string; label?: string;
}

export default function BusMap({ school, home, buses = [], stops = [], lines = [], pick, onPick, follow, fit = "", onBus, onStop, className, label }: BusMapProps) {
  const { L, lang } = useT();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const ml = useRef<typeof import("maplibre-gl") | null>(null);
  const [ready, setReady] = useState(0);        // +1 à chaque style chargé
  const [failed, setFailed] = useState(false);
  const busM = useRef(new Map<string, { m: Marker; from: LatLng; to: LatLng; t0: number; ms: number }>());
  const stopM = useRef(new Map<string, { m: Marker; key: string }>());
  const placeM = useRef<Record<string, Marker | undefined>>({});
  const cb = useRef({ onPick, onBus, onStop });
  cb.current = { onPick, onBus, onStop };
  const live = useRef(buses);
  live.current = buses;

  useEffect(() => {
    let dead = false;
    let watch: MutationObserver | null = null;
    let size: ResizeObserver | null = null;
    const markers = busM.current, stopMarkers = stopM.current;
    void (async () => {
      try {
        const lib = await import("maplibre-gl");
        const M = ((lib as { default?: unknown }).default ?? lib) as typeof import("maplibre-gl");
        let dark = isDark();
        const style = await loadStyle(dark, lang);
        if (dead || !box.current) return;
        if (M.getRTLTextPluginStatus() === "unavailable") void M.setRTLTextPlugin("/vendor/mapbox-gl-rtl-text-0.3.0.js", true).catch(() => undefined);
        const m = new M.Map({ container: box.current, style, center: DEFAULT_CENTER, zoom: 5.2, minZoom: 4, maxZoom: 19, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false,
          locale: { "NavigationControl.ZoomIn": L("Agrandir", "تكبير", "Zoom in"), "NavigationControl.ZoomOut": L("Réduire", "تصغير", "Zoom out") } });
        m.touchZoomRotate.disableRotation();
        m.addControl(new M.NavigationControl({ showCompass: false }), "bottom-right");
        m.on("style.load", () => !dead && setReady((n) => n + 1));
        m.on("click", (e) => cb.current.onPick?.({ lat: Math.round(e.lngLat.lat * 1e6) / 1e6, lng: Math.round(e.lngLat.lng * 1e6) / 1e6 }));
        ml.current = M;
        map.current = m;
        watch = new MutationObserver(() => {
          if (isDark() === dark) return;
          dark = isDark();
          void loadStyle(dark, lang).then((s) => !dead && m.setStyle(s, { diff: false }));
        });
        watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
        if (typeof ResizeObserver !== "undefined") { size = new ResizeObserver(() => m.resize()); size.observe(box.current); }
      } catch (e) {
        console.warn("carte", e);
        if (!dead) setFailed(true);
      }
    })();
    return () => {
      dead = true;
      watch?.disconnect();
      size?.disconnect();
      map.current?.remove();
      map.current = null;
      markers.clear();
      stopMarkers.clear();
      placeM.current = {};
      setReady(0);
    };
    // la carte est recréée seulement si la langue change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  // Tracés
  const linesKey = JSON.stringify(lines.map((l) => [l.id, l.color, l.faded, l.dashed, l.coords.length, l.coords[0], l.coords[l.coords.length - 1]]));
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const data = { type: "FeatureCollection" as const, features: lines.filter((l) => l.coords.length > 1).map((l) => ({ type: "Feature" as const, properties: { color: l.color, o: l.faded ? 0.3 : 0.9, dashed: !!l.dashed }, geometry: { type: "LineString" as const, coordinates: l.coords } })) };
    const src = m.getSource("routes") as GeoJSONSource | undefined;
    if (src) { src.setData(data); return; }
    m.addSource("routes", { type: "geojson", data });
    const round = { "line-cap": "round", "line-join": "round" } as const;
    m.addLayer({ id: "routes-case", type: "line", source: "routes", filter: ["!", ["get", "dashed"]], layout: round, paint: { "line-color": "#ffffff", "line-width": 8, "line-opacity": ["get", "o"] } });
    m.addLayer({ id: "routes", type: "line", source: "routes", filter: ["!", ["get", "dashed"]], layout: round, paint: { "line-color": ["get", "color"], "line-width": 4.5, "line-opacity": ["get", "o"] } });
    m.addLayer({ id: "routes-dash", type: "line", source: "routes", filter: ["get", "dashed"], layout: round, paint: { "line-color": ["get", "color"], "line-width": 3, "line-opacity": ["get", "o"], "line-dasharray": [1, 2] } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linesKey, ready]);

  // Arrêts
  const stopsKey = JSON.stringify(stops);
  useEffect(() => {
    const m = map.current, M = ml.current;
    if (!m || !M || !ready) return;
    const keep = new Set(stops.map((s) => s.id));
    stopM.current.forEach((v, id) => { if (!keep.has(id)) { v.m.remove(); stopM.current.delete(id); } });
    for (const s of stops) {
      const key = JSON.stringify(s), old = stopM.current.get(s.id);
      if (old?.key === key) continue;
      old?.m.remove();
      const node = stopElement(s);
      node.addEventListener("click", (e) => { if (cb.current.onStop) { e.stopPropagation(); cb.current.onStop(s.id); } });
      stopM.current.set(s.id, { key, m: new M.Marker({ element: node }).setLngLat([s.lng, s.lat]).addTo(m) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopsKey, ready]);

  // École, maison, repère à placer
  useEffect(() => {
    const m = map.current, M = ml.current;
    if (!m || !M || !ready) return;
    const put = (id: string, p: LatLng | null | undefined, make: () => Marker) => {
      const old = placeM.current[id];
      if (!p) { old?.remove(); placeM.current[id] = undefined; return; }
      placeM.current[id] = (old || make()).setLngLat([p.lng, p.lat]).addTo(m);
    };
    put("school", school, () => new M.Marker({ element: placeElement(SCHOOL_SVG, "#0f766e") }));
    put("home", home, () => new M.Marker({ element: placeElement(HOME_SVG, "#7c3aed") }));
    put("pick", pick, () => {
      const x = new M.Marker({ color: "#dc2626", draggable: true, scale: 1.15 });
      x.on("dragend", () => { const c = x.getLngLat(); cb.current.onPick?.({ lat: Math.round(c.lat * 1e6) / 1e6, lng: Math.round(c.lng * 1e6) / 1e6 }); });
      return x;
    });
  }, [school?.lat, school?.lng, home?.lat, home?.lng, pick?.lat, pick?.lng, ready]);

  // Véhicules : déplacement continu entre deux positions
  const busKey = JSON.stringify(buses);
  useEffect(() => {
    const m = map.current, M = ml.current;
    if (!m || !M || !ready) return;
    const now = performance.now();
    const keep = new Set(buses.map((b) => b.id));
    busM.current.forEach((v, id) => { if (!keep.has(id)) { v.m.remove(); busM.current.delete(id); } });
    for (const b of buses) {
      const old = busM.current.get(b.id);
      if (!old) {
        const node = busElement(b);
        node.addEventListener("click", (e) => { if (cb.current.onBus) { e.stopPropagation(); cb.current.onBus(b.id); } });
        const p = { lat: b.lat, lng: b.lng };
        busM.current.set(b.id, { m: new M.Marker({ element: node }).setLngLat([b.lng, b.lat]).addTo(m), from: p, to: p, t0: now, ms: 1 });
        continue;
      }
      paintBus(old.m.getElement(), b);
      if (old.to.lat !== b.lat || old.to.lng !== b.lng) {
        const c = old.m.getLngLat();
        old.from = { lat: c.lat, lng: c.lng };
        old.to = { lat: b.lat, lng: b.lng };
        old.ms = Math.min(6000, Math.max(300, now - old.t0));
        old.t0 = now;
      }
    }
    let raf = 0;
    const step = () => {
      const t = performance.now();
      let moving = false;
      busM.current.forEach((v) => {
        const k = Math.min(1, (t - v.t0) / v.ms);
        v.m.setLngLat([v.from.lng + (v.to.lng - v.from.lng) * k, v.from.lat + (v.to.lat - v.from.lat) * k]);
        if (k < 1) moving = true;
      });
      if (moving) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busKey, ready]);

  const target = follow ? buses.find((b) => b.id === follow) : null;
  useEffect(() => {
    if (target && map.current && ready) map.current.easeTo({ center: [target.lng, target.lat], zoom: Math.max(map.current.getZoom(), 14.5), duration: 900 });
  }, [target?.lat, target?.lng, target?.id, ready]);

  // Cadrage
  useEffect(() => {
    const m = map.current, M = ml.current;
    if (!m || !M || !ready) return;
    const pts: [number, number][] = [...stops, ...live.current, ...[school, home, pick].filter((p): p is LatLng => !!p)].map((p) => [p.lng, p.lat] as [number, number]);
    lines.forEach((l) => l.coords.forEach((c) => pts.push(c)));
    if (!pts.length) return;
    const b = pts.reduce((x, p) => x.extend(p), new M.LngLatBounds(pts[0], pts[0]));
    m.fitBounds(b, { padding: { top: 55, bottom: 55, left: 45, right: 45 }, maxZoom: 15.5, duration: ready > 1 ? 600 : 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fit, ready]);

  return (
    <div className={cn("relative isolate overflow-hidden rounded-lg border bg-muted", className)}>
      {/* toujours de gauche à droite : l'arabe inverserait les commandes de la carte */}
      <div ref={box} dir="ltr" role="application" aria-label={label || L("Carte", "خريطة", "Map")} className="h-full w-full" style={{ position: "absolute" }} />
      {failed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
          <MapPinOff className="h-7 w-7" />
          {L("La carte ne peut pas s'afficher sur cet appareil. Les heures d'arrivée restent à jour.", "لا يمكن عرض الخريطة على هذا الجهاز. تبقى أوقات الوصول محينة.", "The map cannot be shown on this device. Arrival times stay up to date.")}
        </div>
      )}
    </div>
  );
}
