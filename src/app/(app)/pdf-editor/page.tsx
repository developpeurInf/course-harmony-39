"use client";

import PdfEditor from "@/views/PdfEditor";
import { holdPrefetchFor } from "@/lib/prefetchGate";
import { RequireFeature } from "@/components/access/RequireFeature";
import { RequirePermission } from "@/components/access/AccessUi";

// Le lecteur et son moteur PDF (4,6 Mo) se téléchargent ensemble, dès l'arrivée sur la page,
// au lieu de se suivre : le visualiseur retrouve ensuite le moteur dans le cache du navigateur.
if (typeof window !== "undefined") {
  holdPrefetchFor(
    Promise.all([
      import("@/components/pdf-editor/PdfWorkspace"),
      fetch("/vendor/pdfium-2.15.1.wasm").then((r) => r.arrayBuffer()).catch(() => undefined),
    ])
  );
}

export default function Page() {
  return <RequireFeature feature="pdfEditor"><RequirePermission perm="pdf.use"><PdfEditor /></RequirePermission></RequireFeature>;
}
