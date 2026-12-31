import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { userClient } from "@/lib/server/meet";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Fonctions installées dans une application dédiée (« installer » reste dans l'application principale) */
const FUNCTIONS = ["admin-teachers", "create-student", "delete-student", "establishment", "teacher-ai", "translate-text", "transport-push"];

/**
 * Fichiers livrés avec cette version de l'application pour installer ou mettre à jour une
 * application dédiée : base complète, migrations plus récentes et fonctions serveur.
 * Réservé au super administrateur.
 */
export async function GET(req: Request) {
  const client = userClient(req);
  const { data: allowed } = client ? await client.rpc("has_admin_permission", { p_key: "admin.roles.manage" }) : { data: false };
  if (allowed !== true) return Response.json({ error: "Réservé au super administrateur" }, { status: 403 });
  try {
    const root = path.join(process.cwd(), "supabase");
    const read = async (...p: string[]) => readFile(path.join(root, ...p), "utf8");
    const schema = path.join("install", "schema");
    const baseline = (await read(schema, "baseline.txt")).trim();
    const parts = (await readdir(path.join(root, schema))).filter((f) => f.endsWith(".sql")).sort();
    const migrations = (await readdir(path.join(root, "migrations"))).filter((f) => f.endsWith(".sql") && f.split("_")[0] > baseline).sort();
    const load = (names: string[], dir: string) => Promise.all(names.map(async (name) => ({ name, content: await read(dir, name) })));
    return Response.json({
      baseline,
      schema: await load(parts, schema),
      migrations: await load(migrations, "migrations"),
      functions: await Promise.all(FUNCTIONS.map(async (name) => ({ name, content: await read("functions", name, "index.ts") }))),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("install-bundle", e);
    return Response.json({ error: "Fichiers d'installation introuvables sur ce site" }, { status: 500 });
  }
}
