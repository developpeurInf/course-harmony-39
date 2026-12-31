/**
 * Calcul routier du transport scolaire (OSRM, données OpenStreetMap).
 * Reçoit seulement des points, jamais de nom d'élève. Réservé à la direction.
 * Variable facultative ROUTING_URL : adresse d'un serveur OSRM à vous. Par défaut, le serveur
 * public de FOSSGIS, prévu pour un usage modéré : un calcul par changement de groupe suffit.
 */
import { userClient } from "@/lib/server/meet";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE = (process.env.ROUTING_URL || "https://routing.openstreetmap.de/routed-car").replace(/\/+$/, "");

export async function POST(req: Request) {
  const db = userClient(req);
  const { data: ok } = db ? await db.rpc("dir_can" as never, { p_key: "dir.transport.manage" } as never) : { data: false };
  if (ok !== true) return Response.json({ error: "forbidden" }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { mode?: string; points?: unknown } | null;
  const points = Array.isArray(body?.points) ? (body.points as unknown[]) : [];
  const good = points.length >= 2 && points.length <= 100 && points.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === "number" && Number.isFinite(n)) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85);
  if (!good) return Response.json({ error: "bad_request" }, { status: 400 });
  const coords = (points as [number, number][]).map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`).join(";");
  const table = body?.mode === "table";
  const url = table ? `${BASE}/table/v1/driving/${coords}?annotations=duration` : `${BASE}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=false`;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 1200 * attempt));
    try {
      const res = await fetch(url, { headers: { "User-Agent": "school-transport-planner/1.0" }, signal: AbortSignal.timeout(9000), cache: "no-store" });
      if (res.status === 429 || res.status >= 500) continue;
      const j = await res.json();
      if (table && Array.isArray(j.durations)) return Response.json({ durations: j.durations });
      const r = j.routes?.[0];
      if (!table && r) {
        return Response.json({
          line: r.geometry.coordinates.map((c: number[]) => [Math.round(c[0] * 1e5) / 1e5, Math.round(c[1] * 1e5) / 1e5]),
          legs: r.legs.map((l: { duration: number; distance: number }) => ({ duration: l.duration, distance: l.distance })),
        });
      }
      break;
    } catch {
      /* réseau : nouvel essai */
    }
  }
  return Response.json({ error: "unavailable" }, { status: 502 });
}
