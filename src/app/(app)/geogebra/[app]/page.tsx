"use client";

import dynamic from "next/dynamic";
import { holdPrefetchFor } from "@/lib/prefetchGate";
import { useParams } from "next/navigation";
import { Navigate } from "@/lib/router";
import { loadGeogebra } from "@/components/geogebra/loadGeogebra";
import { RequireFeature } from "@/components/access/RequireFeature";
import { ggbApp, type GgbAppId } from "@/components/geogebra/ggbApps";

// GeoGebra n'est chargé qu'à l'ouverture de cette page
const load = () => import("@/components/geogebra/GeoGebraWorkspace");
// le téléchargement démarre avec la page, sans attendre la session ni les droits
if (typeof window !== "undefined") {
  holdPrefetchFor(Promise.all([load(), loadGeogebra().catch(() => {})]));
}
const Workspace = dynamic(load, { ssr: false });

export default function Page() {
  const params = useParams<{ app: string }>();
  const app = ggbApp(params?.app);
  if (!app) return <Navigate to="/geogebra" />;
  return (
    <RequireFeature feature="geogebra">
      <Workspace appId={app.id as GgbAppId} />
    </RequireFeature>
  );
}
