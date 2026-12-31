"use client";

import { warmMap } from "@/lib/transport/mapEngine";
import BusTracking from "@/views/BusTracking";

// la carte se télécharge avec la page, sans attendre la session ni les données
warmMap();

export default function Page() {
  return <BusTracking />;
}
