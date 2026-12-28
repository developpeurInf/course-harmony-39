"use client";

import dynamic from "next/dynamic";
import { RequireClassModule } from "@/components/access/RequireFeature";

// Éditeur chargé à la demande (ne pèse pas sur le reste de l'application)
const load = () => import("@/views/WhiteboardEditor");
// le téléchargement démarre avec la page, sans attendre la session ni les droits
if (typeof window !== "undefined") void load().catch(() => undefined);
const WhiteboardEditor = dynamic(load, { ssr: false });

export default function Page() {
  return <RequireClassModule module="whiteboard"><WhiteboardEditor /></RequireClassModule>;
}
