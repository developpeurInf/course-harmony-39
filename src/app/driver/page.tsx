"use client";

import { warmMap } from "@/lib/transport/mapEngine";
import DriverApp from "@/views/driver/DriverApp";

// la carte se télécharge avec la page, sans attendre la session ni les données
warmMap();
// position déjà autorisée : le GPS du téléphone se cale pendant l'ouverture (rien n'est envoyé hors trajet)
if (typeof navigator !== "undefined" && navigator.permissions && navigator.geolocation) {
  navigator.permissions.query({ name: "geolocation" })
    .then((p) => { if (p.state === "granted") navigator.geolocation.getCurrentPosition(() => undefined, () => undefined, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }); })
    .catch(() => undefined);
}

export default function Page() {
  return <DriverApp />;
}
