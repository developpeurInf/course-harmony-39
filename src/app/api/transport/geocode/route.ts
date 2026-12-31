/**
 * Recherche d'une adresse (Nominatim, OpenStreetMap) et ouverture des liens courts Google Maps.
 * Une recherche par clic, jamais à chaque lettre : c'est la règle de ce service gratuit.
 */
import { userClient } from "@/lib/server/meet";
import { parseLatLng } from "@/lib/transport/geo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SHORT = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\/[\w\-/]+/;

export async function POST(req: Request) {
  const db = userClient(req);
  const { data: ok } = db ? await db.rpc("dir_can" as never, { p_key: "dir.transport.manage" } as never) : { data: false };
  if (ok !== true) return Response.json({ error: "forbidden" }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { q?: string; near?: { lat: number; lng: number } } | null;
  const q = String(body?.q || "").trim().slice(0, 500);
  if (q.length < 3) return Response.json({ results: [] });
  try {
    const short = SHORT.exec(q);
    if (short) {
      // on lit seulement l'adresse de la redirection, sans la suivre
      const res = await fetch(short[0], { redirect: "manual", signal: AbortSignal.timeout(8000), cache: "no-store" });
      const p = parseLatLng(res.headers.get("location") || "");
      return Response.json({ results: p ? [{ ...p, label: "Google Maps" }] : [] });
    }
    const params = new URLSearchParams({ q: q.slice(0, 200), format: "jsonv2", limit: "5", "accept-language": "fr" });
    const near = body?.near;
    if (near && Number.isFinite(near.lat) && Number.isFinite(near.lng)) params.set("viewbox", [near.lng - 0.5, near.lat + 0.5, near.lng + 0.5, near.lat - 0.5].join(","));
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { headers: { "User-Agent": "school-transport-planner/1.0" }, signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const list = (await res.json()) as { lat: string; lon: string; display_name: string }[];
    return Response.json({ results: list.map((r) => ({ lat: Number(r.lat), lng: Number(r.lon), label: r.display_name })) });
  } catch {
    return Response.json({ error: "unavailable" }, { status: 502 });
  }
}
