"use client";

import dynamic from "next/dynamic";
import { RequireFeature } from "@/components/access/RequireFeature";

// Visio chargée à la demande (LiveKit ne pèse pas sur le reste de l'application)
const load = () => import("@/views/MeetingRoom");
// le téléchargement démarre avec la page, sans attendre la session ni les droits
if (typeof window !== "undefined") void load().catch(() => undefined);
const MeetingRoom = dynamic(load, { ssr: false });

export default function Page() {
  return (
    <RequireFeature feature="meet">
      <MeetingRoom />
    </RequireFeature>
  );
}
