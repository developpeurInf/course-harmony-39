/**
 * « Ajouter à l'écran d'accueil » depuis la page des parents : l'icône rouvre le suivi de l'enfant.
 * Sur iPhone, l'icône ne partage pas la mémoire de Safari : le lien personnel doit être dans l'adresse de départ.
 */
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  const c = new URL(req.url).searchParams.get("c") || "";
  return Response.json({
    name: "Transport scolaire", short_name: "Transport", id: "/bus", start_url: `/bus${/^[0-9a-f]{64}$/.test(c) ? `#${c}` : ""}`, scope: "/bus",
    display: "standalone", background_color: "#ffffff", theme_color: "#ffffff",
    icons: [{ src: "/assets/bus-icon.svg", sizes: "any", type: "image/svg+xml" }, ...[192, 512].map((s) => ({ src: `/assets/bus-icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png" }))],
  }, { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
