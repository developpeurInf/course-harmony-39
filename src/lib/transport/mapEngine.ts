import type { StyleSpecification } from "maplibre-gl";
import { holdPrefetchFor } from "@/lib/prefetchGate";

/**
 * Moteur et fond de carte. Tout se télécharge en même temps, une seule fois par visite, et dès l'arrivée
 * sur une page de transport (warmMap) : la carte n'attend plus la session, puis le moteur, puis le style,
 * puis l'adresse des tuiles, l'un après l'autre.
 */
const HOST = "https://tiles.openfreemap.org";
const STYLES = { light: `${HOST}/styles/liberty`, dark: `${HOST}/styles/dark` };
const TILES = `${HOST}/planet`;

type Lib = typeof import("maplibre-gl");
let engine: Promise<Lib> | null = null;
export function loadMapEngine(): Promise<Lib> {
  engine ??= import("maplibre-gl").then((lib) => ((lib as { default?: unknown }).default ?? lib) as Lib).catch((e) => { engine = null; throw e; });
  return engine;
}

const files = new Map<string, Promise<unknown>>();
/** Fichier lu une fois ; un échec n'est pas retenu (retour du réseau) */
function json<T>(url: string): Promise<T> {
  let p = files.get(url);
  if (!p) {
    p = fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
    p.catch(() => files.delete(url));
    files.set(url, p);
  }
  return p as Promise<T>;
}

/** Couches sans intérêt pour un trajet en ville : frontières, relief, bâtiments en 3D, commerces les plus fins, écussons */
const SKIP = /^(natural_earth|building-3d|poi_r20|highway-shield.*|road_shield.*)$|_hatching$/;

/** Style allégé, noms dans la langue de l'écran */
export async function loadMapStyle(dark: boolean, lang: string): Promise<StyleSpecification> {
  const empty = { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": dark ? "#1b1f27" : "#eef0ec" } }] } as StyleSpecification;
  try {
    const [base, tiles] = await Promise.all([
      json<StyleSpecification>(STYLES[dark ? "dark" : "light"]),
      json<{ tiles: string[]; minzoom?: number; maxzoom?: number; attribution?: string }>(TILES).catch(() => null),
    ]);
    const names = lang === "ar" ? ["name:ar", "name"] : [`name:${lang}`, "name:latin", "name"];
    const layers = base.layers.filter((l) => !SKIP.test(l.id) && !("source-layer" in l && l["source-layer"] === "boundary")).map((l) => {
      // sans la version 3D, les bâtiments simples restent visibles de près
      if (l.id === "building") { const { maxzoom: _max, ...rest } = l; return rest as typeof l; }
      const layout = l.layout as Record<string, unknown> | undefined;
      if (l.type !== "symbol" || !layout?.["text-field"] || !JSON.stringify(layout["text-field"]).includes("name")) return l;
      return { ...l, layout: { ...layout, "text-field": ["coalesce", ...names.map((n) => ["get", n])] } } as typeof l;
    });
    const used = new Set(layers.map((l) => ("source" in l ? l.source : "")));
    const sources = Object.fromEntries(Object.entries(base.sources).filter(([id]) => used.has(id)).map(([id, s]) =>
      [id, tiles?.tiles?.length && s.type === "vector" && s.url === TILES ? { type: "vector", tiles: tiles.tiles, minzoom: tiles.minzoom ?? 0, maxzoom: tiles.maxzoom ?? 14, attribution: tiles.attribution } : s]));
    return { ...base, sources, layers } as StyleSpecification;
  } catch {
    return empty;  // pas de réseau : positions et tracés restent visibles sur un fond uni
  }
}

/** À appeler au chargement d'une page qui affichera une carte */
export function warmMap() {
  if (typeof window === "undefined") return;
  const dark = document.documentElement.classList.contains("dark");
  holdPrefetchFor(Promise.allSettled([loadMapEngine(), json(STYLES[dark ? "dark" : "light"]), json(TILES)]));
}
