"use client";

import dynamic from "next/dynamic";
import { RequireFeature } from "@/components/access/RequireFeature";

// three.js n'est téléchargé que sur cette page, après son affichage
const Lab3DMeasure = dynamic(() => import("@/views/Lab3DMeasure"), {
  ssr: false,
  loading: () => <div className="h-64 w-full animate-pulse rounded-lg bg-muted/60" aria-busy="true" />,
});

export default function Page() {
  return <RequireFeature feature="lab3d"><Lab3DMeasure /></RequireFeature>;
}
