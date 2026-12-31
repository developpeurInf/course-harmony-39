/**
 * Réception des boîtiers GPS et de l'application gratuite « Traccar Client ».
 * Accepte le protocole OsmAnd (?id=…&lat=…&lon=…&timestamp=…) et le format JSON de Traccar Client.
 * « id » est la clé secrète du véhicule, créée dans l'espace direction : sans elle, rien n'est écrit.
 */
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON, SUPABASE_URL } from "@/lib/server/meet";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const num = (v: unknown) => { const n = v === null || v === undefined || v === "" ? NaN : Number(v); return Number.isFinite(n) ? n : null; };
const when = (v: unknown) => {
  if (v === null || v === undefined || v === "") return Date.now();
  const n = Number(v);
  if (Number.isFinite(n)) return n < 1e11 ? n * 1000 : n;
  const s = String(v);
  const t = Date.parse(s.includes("T") ? s : `${s.replace(" ", "T")}Z`);
  return Number.isFinite(t) ? t : NaN;
};

async function receive(req: Request) {
  const p = new URL(req.url).searchParams;
  let key = p.get("id") || p.get("deviceid") || "";
  let at = when(p.get("timestamp")), lat = num(p.get("lat")), lng = num(p.get("lon")), heading = num(p.get("bearing") ?? p.get("heading")), acc = num(p.get("accuracy"));
  if (req.method === "POST") {
    const text = (await req.text()).slice(0, 20000);
    if ((req.headers.get("content-type") || "").includes("json")) {
      const j = (() => { try { return JSON.parse(text); } catch { return null; } })();
      const c = j?.location?.coords;
      if (!c) return new Response("ok");  // message sans position (batterie, mouvement)
      key = String(j.device_id || ""); at = when(j.location.timestamp); lat = num(c.latitude); lng = num(c.longitude); acc = num(c.accuracy);
      heading = num(c.heading);
    } else if (text) {
      const f = new URLSearchParams(text);
      key = f.get("id") || f.get("deviceid") || key;
      if (f.has("lat")) { at = when(f.get("timestamp")); lat = num(f.get("lat")); lng = num(f.get("lon")); heading = num(f.get("bearing") ?? f.get("heading")); acc = num(f.get("accuracy")); }
    }
  }
  if (!/^[0-9a-f]{32}$/.test(key) || lat === null || lng === null || !Number.isFinite(at)) return new Response("bad request", { status: 400 });
  // la vitesse envoyée n'a pas la même unité selon les boîtiers : la base la calcule elle-même
  const point = { at, lat, lng, heading: heading !== null && heading >= 0 ? heading : null, acc };
  const db = createClient(SUPABASE_URL, SUPABASE_ANON, { auth: { persistSession: false } });
  const { data, error } = await db.rpc("transport_device_push", { p_key: key, p_points: [point] });
  if (error) return new Response("unavailable", { status: 503 });  // le boîtier renverra ce point
  // le chauffeur a peut-être fermé sa page : c'est alors le boîtier qui fait partir les notifications des parents
  if (data === true && (await db.rpc("transport_push_pending")).data === true) await db.functions.invoke("transport-push", { body: {} }).catch(() => undefined);
  return new Response(data === true ? "ok" : "unknown device", { status: data === true ? 200 : 404 });
}

export const GET = receive;
export const POST = receive;
