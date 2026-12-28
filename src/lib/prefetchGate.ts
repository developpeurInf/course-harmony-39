/**
 * Feu vert au préchargement des autres pages (liens du menu).
 *
 * Avant : une trentaine de pages étaient préchargées pendant l'ouverture de la première, et
 * prenaient la connexion au moment où l'élève ou le professeur attendait l'affichage.
 * Maintenant : elles attendent que la page en cours soit prête (et que l'outil lourd ouvert,
 * Excel par exemple, soit téléchargé). En mode « économie de données » ou en 2G, seul le lien
 * visé (survol, toucher, clavier) est préchargé.
 */
const START_DELAY = 1500;

let ready = false;
let started = false;
let holds = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

const slowNetwork = () => {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!c && (!!c.saveData || /2g/.test(c.effectiveType || ""));
};

function schedule() {
  if (ready || holds > 0 || slowNetwork()) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (ready || holds > 0) return;
    ready = true;
    listeners.forEach((l) => l());
  }, START_DELAY);
}

export function subscribePrefetch(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    schedule();
  }
  return () => { listeners.delete(listener); };
}

export const isPrefetchReady = () => ready;

/** Téléchargement lourd en cours : le préchargement des autres pages attend sa fin */
export function holdPrefetchFor(work: Promise<unknown>) {
  if (typeof window === "undefined") return;
  holds++;
  clearTimeout(timer);
  const done = () => {
    holds--;
    if (started) schedule();
  };
  work.then(done, done);
}
