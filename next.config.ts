import type { NextConfig } from "next";

const YEAR = "public, max-age=31536000, immutable";

const nextConfig: NextConfig = {
  reactStrictMode: false,
  // console.log / console.debug retirés en production (avertissements et erreurs gardés)
  compiler: { removeConsole: { exclude: ["error", "warn"] } },
  typescript: { ignoreBuildErrors: false },
  images: { unoptimized: true },
  // fichiers lus par la route qui prépare une application dédiée
  outputFileTracingIncludes: { "/api/install-bundle": ["./supabase/install/schema/*", "./supabase/functions/*/index.ts", "./supabase/migrations/*.sql"] },
  experimental: {
    // Les pages sont des coquilles sans données : une page déjà visitée ou préchargée est
    // réaffichée sans repasser par le réseau (les données, elles, sont relues dans Supabase).
    staleTimes: { dynamic: 3600, static: 3600 },
  },
  async headers() {
    return [
      { source: "/assets/:path*", headers: [{ key: "Cache-Control", value: YEAR }] },
      // noms de fichiers versionnés (jspdf-4.2.1, pdfium-2.15.1…)
      { source: "/vendor/:path*", headers: [{ key: "Cache-Control", value: YEAR }] },
      { source: "/mathlive/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }] },
      // documents proposés : réaffichés aussitôt, vérifiés en arrière-plan au bout d'un jour
      { source: "/proposes/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=2592000" }] },
    ];
  },
};

export default nextConfig;
