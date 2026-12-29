/** Point d'entrée du Web Worker : à charger seulement avec new Worker(…) */
import { runJob, type Job } from "./job";

const scope = self as unknown as { postMessage: (m: unknown) => void; onmessage: ((e: MessageEvent) => void) | null };
let stop = () => {};
scope.onmessage = (e) => {
  if (e.data === "stop") stop();
  else stop = runJob(e.data as Job, (p) => scope.postMessage(p));
};
// le code est chargé après la création du Worker : la page attend ce signal pour envoyer le travail
scope.postMessage("ready");
