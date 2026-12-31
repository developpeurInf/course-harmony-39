import { preload } from "react-dom";

/** Dans le HTML des pages à carte : la connexion et le style du fond de carte démarrent avant le JavaScript */
export function MapHints() {
  preload("https://tiles.openfreemap.org/styles/liberty", { as: "fetch", crossOrigin: "anonymous" });
  preload("https://tiles.openfreemap.org/planet", { as: "fetch", crossOrigin: "anonymous" });
  return null;
}
