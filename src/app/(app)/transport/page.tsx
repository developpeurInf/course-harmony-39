"use client";

import { warmMap } from "@/lib/transport/mapEngine";
import MyTransport from "@/views/MyTransport";

// la carte se télécharge avec la page, sans attendre la session ni les données
warmMap();

export default function Page() {
  return <MyTransport />;
}
