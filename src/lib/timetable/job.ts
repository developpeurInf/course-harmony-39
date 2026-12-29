import { buildModel, type Config, type Placement, type SchoolClass } from "./model";
import { Solver, type Stats } from "./solver";

export interface Job { cfg: Config; classes: SchoolClass[]; start: Placement[]; keepAll: boolean; seconds: number; seed: number }
export interface Progress { phase: "place" | "improve" | "done"; unplaced: number; cost: number; part: number; result?: Placement[]; stats?: Stats }

/** Lance le calcul par petits pas : `send` reçoit l'avancement, puis le résultat. Renvoie l'arrêt anticipé. */
export function runJob(job: Job, send: (p: Progress) => void, ms = 150): () => void {
  const s = new Solver(buildModel(job.cfg, job.classes), job.seed);
  s.load(job.start, !job.keepAll);
  let stop = false;
  const finish = (p: Progress) => { s.restoreBest(); send({ ...p, phase: "done", part: 1, result: s.dump(), stats: s.stats() }); };
  const tick = () => {
    const p = s.step(ms, job.seconds * 1000, job.keepAll);
    if (stop || p.phase === "done") { finish(p); return; }
    send(p);
    setTimeout(tick, 0);
  };
  setTimeout(tick, 0);
  return () => { stop = true; };
}
