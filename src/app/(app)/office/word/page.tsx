"use client";

import dynamic from "next/dynamic";
import { holdPrefetchFor } from "@/lib/prefetchGate";
import { RequireFeature } from "@/components/access/RequireFeature";
import { OfficeLoading } from "@/components/office/shared/OfficeLoading";

// L'éditeur (lourd) n'est téléchargé qu'à l'ouverture de cette page
const load = () => import("@/components/office/word/WordEditor");
// le téléchargement démarre avec la page, sans attendre la session ni les droits
if (typeof window !== "undefined") holdPrefetchFor(load());
const Editor = dynamic(load, { ssr: false, loading: () => <OfficeLoading app="word" /> });

export default function Page() {
  return <RequireFeature feature="office"><Editor /></RequireFeature>;
}
