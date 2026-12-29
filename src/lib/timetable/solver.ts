/**
 * Moteur : place toutes les séances sans aucun conflit, puis améliore le résultat.
 *  1. Placement : on pose la séance la plus difficile, on retire celles qui la gênent et on
 *     les replace ailleurs (celles souvent retirées pèsent de plus en plus lourd).
 *  2. Amélioration : déplacements et échanges au hasard, de plus en plus exigeants (recuit simulé).
 * Jamais violés : un professeur, une classe (ou un demi-groupe) et une salle à la fois,
 * indisponibilités, créneaux fermés, maximum d'heures par jour.
 */
import type { Act, Model, Placement } from "./model";

const W = {
  classGaps: [0, 15, 60, 200], teacherGaps: [0, 4, 12, 30], spread: [0, 20, 80, 250],
  morning: [0, 3, 8, 20], balance: [0, 1, 3, 8], lonely: [0, 5, 15, 40],
};
// ALONE : un demi-groupe en cours pendant que l'autre attend ; pousse à mettre les deux groupes en parallèle
const AVOID = 15, FREE_HALF = 60, PLACE = 2, ALONE = 8;

export type ReasonKind = "closed" | "teacherOff" | "classOff" | "class" | "teacher" | "place" | "teacherMax" | "classMax" | "long";
export interface Reason { kind: ReasonKind; act?: number }
export interface Stats { total: number; unplaced: number; classGaps: number; teacherGaps: number; sameDay: number; lonely: number; avoid: number }

export class Solver {
  readonly m: Model;
  pos: Int16Array; plc: Int16Array; lock: Uint8Array;
  private clsOcc: Int16Array[][]; private tOcc: Int16Array[]; private pOcc: Int16Array[];
  private weight: Float64Array;
  private rng: () => number;
  cost = 0; unplaced: number;
  best: { pos: Int16Array; plc: Int16Array; unplaced: number; cost: number };
  private byAsg: number[][];

  constructor(m: Model, seed = 1) {
    this.m = m;
    const n = m.acts.length, S = m.D * m.P;
    const occ = () => new Int16Array(S).fill(-1);
    this.pos = new Int16Array(n).fill(-1);
    this.plc = new Int16Array(n).fill(-1);
    this.lock = new Uint8Array(n);
    this.clsOcc = m.classes.map(() => [occ(), occ()]);
    this.tOcc = m.teachers.map(occ);
    this.pOcc = m.places.map(occ);
    this.weight = new Float64Array(n).fill(1);
    this.byAsg = Array.from({ length: m.asgCount }, () => []);
    m.acts.forEach((a, i) => this.byAsg[a.asg].push(i));
    let x = (seed * 2654435761) >>> 0 || 1;
    this.rng = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
    this.unplaced = n;
    for (let t = 0; t < m.teachers.length; t++) this.cost += this.teacherWeek(t);
    this.best = { pos: this.pos.slice(), plc: this.plc.slice(), unplaced: n, cost: this.cost };
  }

  // --- coût des préférences ---------------------------------------------

  private runs(occ: Int16Array, d: number, gapW: number, loneW: number): number {
    const { P, half } = this.m;
    let cost = 0, h = -1, first = -1, last = -1, n = 0;
    const base = d * P;
    for (let p = 0; p <= P; p++) {
      if (p === P || half[p] !== h) {
        if (n) { cost += gapW * (last - first + 1 - n); if (n === 1) cost += loneW; }
        if (p === P) break;
        h = half[p]; n = 0; first = -1;
      }
      if (occ[base + p] >= 0) { if (first < 0) first = p; last = p; n++; }
    }
    return cost;
  }
  private count(occ: Int16Array, d: number) {
    let n = 0;
    for (let s = d * this.m.P, e = s + this.m.P; s < e; s++) if (occ[s] >= 0) n++;
    return n;
  }
  private classDay(c: number, d: number): number {
    const r = this.m.rules, g = this.clsOcc[c], bal = W.balance[r.balance];
    let cost = 0;
    // une classe sans demi-groupe a deux colonnes identiques : on ne la calcule qu'une fois
    for (let k = 0; k < (this.m.classes[c].split ? 2 : 1); k++) {
      const n = this.count(g[k], d);
      cost += this.runs(g[k], d, W.classGaps[r.classGaps], W.lonely[r.lonely]) + bal * n * n * 0.5;
    }
    if (this.m.classes[c].split) for (let s = d * this.m.P, e = s + this.m.P; s < e; s++) if ((g[0][s] >= 0) !== (g[1][s] >= 0)) cost += ALONE;
    return cost;
  }
  private teacherDay(t: number, d: number): number {
    const r = this.m.rules, occ = this.tOcc[t], avoid = this.m.teachers[t].avoid;
    let cost = this.runs(occ, d, W.teacherGaps[r.teacherGaps], W.lonely[r.lonely] / 3);
    for (let s = d * this.m.P, e = s + this.m.P; s < e; s++) if (occ[s] >= 0 && avoid[s]) cost += AVOID;
    return cost;
  }
  private teacherWeek(t: number): number {
    const T = this.m.teachers[t];
    if (!T.freeHalf) return 0;
    const { D, P, half, halves } = this.m;
    let used = 0;
    for (let d = 0; d < D; d++) for (let h = 0; h < halves; h++) {
      for (let p = 0; p < P; p++) if (half[p] === h && this.tOcc[t][d * P + p] >= 0) { used++; break; }
    }
    return FREE_HALF * Math.max(0, used - Math.max(0, T.openHalves - T.freeHalf));
  }
  /** même matière deux fois le même jour, ou deux jours de suite quand il y a de la place */
  private asgCost(k: number): number {
    const lvl = this.m.rules.spread;
    if (!lvl) return 0;
    const list = this.byAsg[k], { P, D, acts } = this.m;
    if (list.length < 2) return 0;
    let cost = 0;
    for (let g = 1; g <= 2; g++) {
      let seen = 0, n = 0;
      for (const i of list) {
        if (this.pos[i] < 0 || (acts[i].grp && acts[i].grp !== g)) continue;
        const b = 1 << Math.floor(this.pos[i] / P);
        if (seen & b) cost += W.spread[lvl] / 2;
        seen |= b; n++;
      }
      if (n * 2 <= D + 1) for (let d = 1; d < D; d++) if ((seen >> d) & (seen >> (d - 1)) & 1) cost += lvl;
    }
    return cost;
  }
  private ownCost(a: Act, s: number, place: number): number {
    let c = 0;
    if (a.morning && this.m.half[s % this.m.P] > 0) c += W.morning[this.m.rules.morning] * a.len;
    const home = this.m.classes[a.cls].home;
    if (place >= 0 && home >= 0 && place !== home && a.places!.includes(home)) c += PLACE;
    return c;
  }
  private local(i: number, d: number) {
    const a = this.m.acts[i];
    return this.classDay(a.cls, d) + this.teacherDay(a.tch, d) + this.teacherWeek(a.tch) + this.asgCost(a.asg);
  }

  // --- poser / retirer ----------------------------------------------------

  private put(i: number, s: number, place: number) {
    const a = this.m.acts[i], d = Math.floor(s / this.m.P), g = this.clsOcc[a.cls];
    this.cost -= this.local(i, d);
    for (let k = s; k < s + a.len; k++) {
      if (a.grp !== 2) g[0][k] = i;
      if (a.grp !== 1) g[1][k] = i;
      this.tOcc[a.tch][k] = i;
      if (place >= 0) this.pOcc[place][k] = i;
    }
    this.pos[i] = s; this.plc[i] = place; this.unplaced--;
    this.cost += this.local(i, d) + this.ownCost(a, s, place);
  }
  private take(i: number) {
    const a = this.m.acts[i], s = this.pos[i], place = this.plc[i], d = Math.floor(s / this.m.P), g = this.clsOcc[a.cls];
    this.cost -= this.local(i, d) + this.ownCost(a, s, place);
    for (let k = s; k < s + a.len; k++) {
      if (a.grp !== 2) g[0][k] = -1;
      if (a.grp !== 1) g[1][k] = -1;
      this.tOcc[a.tch][k] = -1;
      if (place >= 0) this.pOcc[place][k] = -1;
    }
    this.pos[i] = -1; this.plc[i] = -1; this.unplaced++;
    this.cost += this.local(i, d);
  }

  /** Séances à retirer pour poser i en s ; null si impossible. La salle choisie est dans `place`. */
  private place = -1;
  private conflicts(i: number, s: number, limit = 99): number[] | null {
    const a = this.m.acts[i], P = this.m.P, g = this.clsOcc[a.cls], out: number[] = [];
    const push = (x: number) => { if (x >= 0 && x !== i && !out.includes(x)) out.push(x); };
    for (let k = s; k < s + a.len; k++) {
      if (a.grp !== 2) push(g[0][k]);
      if (a.grp !== 1) push(g[1][k]);
      push(this.tOcc[a.tch][k]);
      if (out.length > limit) return null;
    }
    const d = Math.floor(s / P);
    if (!this.trimDay(i, d, this.tOcc[a.tch], this.m.teachers[a.tch].maxDay, out)) return null;
    const cMax = this.m.classes[a.cls].maxDay;
    if (cMax < P) {
      if (a.grp !== 2 && !this.trimDay(i, d, g[0], cMax, out)) return null;
      if (a.grp !== 1 && !this.trimDay(i, d, g[1], cMax, out)) return null;
    }
    this.place = -1;
    if (a.places) {
      let bestN = 99, home = this.m.classes[a.cls].home;
      const off = Math.floor(this.rng() * a.places.length);
      const L = a.places.length;
      if (home >= 0 && !a.places.includes(home)) home = -1;
      for (let q = home >= 0 ? -1 : 0; q < L && bestN > 0; q++) {
        const pl = q < 0 ? home : a.places[(q + off) % L];
        let n = 0, prev = -1, hard = false;
        for (let k = s; k < s + a.len; k++) {
          const x = this.pOcc[pl][k];
          if (x >= 0 && x !== i && x !== prev && !out.includes(x)) { n++; prev = x; if (this.lock[x]) hard = true; }
        }
        if (!hard && n < bestN) { bestN = n; this.place = pl; }
      }
      if (this.place < 0) return null;
      for (let k = s; k < s + a.len; k++) push(this.pOcc[this.place][k]);
    }
    if (out.length > limit) return null;
    for (const x of out) if (this.lock[x]) return null;
    return out;
  }
  /** Maximum d'heures par jour : ajoute à `out` des séances du jour jusqu'à respecter la limite */
  private trimDay(i: number, d: number, occ: Int16Array, max: number, out: number[]): boolean {
    const P = this.m.P;
    if (max >= P) return true;
    let n = this.m.acts[i].len;
    const others: number[] = [];
    for (let k = d * P; k < (d + 1) * P; k++) {
      const x = occ[k];
      if (x >= 0 && x !== i && !out.includes(x)) { n++; if (!others.includes(x) && !this.lock[x]) others.push(x); }
    }
    while (n > max && others.length) {
      const x = others.splice(Math.floor(this.rng() * others.length), 1)[0];
      out.push(x); n -= this.m.acts[x].len;
    }
    return n <= max;
  }

  // --- état ----------------------------------------------------------------

  private keep() {
    if (this.unplaced < this.best.unplaced || (this.unplaced === this.best.unplaced && this.cost < this.best.cost - 1e-6)) {
      this.best.pos.set(this.pos); this.best.plc.set(this.plc); this.best.unplaced = this.unplaced; this.best.cost = this.cost;
    }
  }
  restoreBest() {
    for (let i = 0; i < this.pos.length; i++) if (this.pos[i] >= 0) this.take(i);
    for (let i = 0; i < this.pos.length; i++) if (this.best.pos[i] >= 0) this.put(i, this.best.pos[i], this.best.plc[i]);
  }
  /** Charge un brouillon ; renvoie les séances qui n'ont pas pu être reprises (réglages changés) */
  load(list: Placement[], onlyLocked = false): number {
    const { m } = this;
    let lost = 0;
    const rest: Placement[] = [];
    const tryPut = (i: number, x: Placement) => {
      const a = m.acts[i], day = m.days.indexOf(x.d), s = day * m.P + x.p;
      if (day < 0 || a.len !== x.len || !a.starts.includes(s)) return false;
      const c = this.conflicts(i, s);
      if (!c || c.length) return false;
      const want = x.place ? m.places.findIndex((q) => q.id === x.place) : -1;
      let place = this.place;
      if (want >= 0 && a.places?.includes(want)) {
        let free = true;
        for (let k = s; k < s + a.len; k++) if (this.pOcc[want][k] >= 0) free = false;
        if (free) place = want;
      }
      this.put(i, s, place);
      this.lock[i] = x.lock ? 1 : 0;
      return true;
    };
    for (const x of list) {
      if (onlyLocked && !x.lock) continue;
      const i = m.byId.get(x.a);
      if (i === undefined || this.pos[i] >= 0 || m.acts[i].len !== x.len) rest.push(x);
      else if (!tryPut(i, x)) lost++;
    }
    for (const x of rest) {
      const i = m.acts.findIndex((a, j) => a.room === x.room && a.grp === x.grp && a.len === x.len && this.pos[j] < 0);
      if (i < 0 || !tryPut(i, x)) lost++;
    }
    this.keep();
    return lost;
  }
  dump(): Placement[] {
    const { m } = this, out: Placement[] = [];
    m.acts.forEach((a, i) => {
      const s = this.pos[i];
      if (s >= 0) out.push({ a: a.id, room: a.room, grp: a.grp, len: a.len, d: m.days[Math.floor(s / m.P)], p: s % m.P, place: this.plc[i] >= 0 ? m.places[this.plc[i]].id : "", ...(this.lock[i] ? { lock: true } : {}) });
    });
    return out;
  }

  // --- recherche -------------------------------------------------------------

  /** Un pas de placement : pose une séance en retirant celles qui la gênent le moins */
  private place1() {
    const { acts } = this.m, n = acts.length;
    let i = -1, bestK = -1;
    const off = Math.floor(this.rng() * n);
    for (let q = 0; q < n; q++) {
      const j = (q + off) % n;
      if (this.pos[j] >= 0 || !acts[j].starts.length) continue;
      const k = (this.weight[j] * acts[j].len * (0.5 + this.rng())) / acts[j].starts.length;
      if (k > bestK) { bestK = k; i = j; }
    }
    if (i < 0) return false;
    let score = Infinity, at = -1, pl = -1, conf: number[] = [];
    const st = acts[i].starts, o2 = Math.floor(this.rng() * st.length);
    for (let q = 0; q < st.length; q++) {
      const s = st[(q + o2) % st.length];
      const c = this.conflicts(i, s);
      if (!c) continue;
      let v = 0;
      for (const x of c) v += this.weight[x] * acts[x].len;
      v *= 1000;
      if (v > score + 999) continue;
      if (!c.length) { const p = this.place, before = this.cost; this.put(i, s, p); v += this.cost - before; this.take(i); this.place = p; }
      if (v < score) { score = v; at = s; pl = this.place; conf = c; }
    }
    if (at < 0) return false;
    for (const x of conf) { this.take(x); this.weight[x] += 1; }
    this.put(i, at, pl);
    return true;
  }

  /** Une tentative d'amélioration : déplacement ou échange, annulé s'il ne convient pas */
  private improve(T: number) {
    const { acts } = this.m;
    const i = Math.floor(this.rng() * acts.length), a = acts[i];
    if (this.lock[i] || !a.starts.length) return;
    const s = a.starts[Math.floor(this.rng() * a.starts.length)], old = this.pos[i], oldPl = this.plc[i];
    if (s === old) return;
    if (old >= 0) {
      // retirée d'abord : le maximum par jour se calcule sans elle
      const before = this.cost, un = this.unplaced;
      this.take(i);
      const c = this.conflicts(i, s, 3);
      if (!c) { this.put(i, old, oldPl); return; }
      const pl = this.place, saved = c.map((x) => [x, this.pos[x], this.plc[x]]);
      for (const x of c) this.take(x);
      this.put(i, s, pl);
      const done: number[] = [];
      let ok = true;
      for (const x of c) {
        const st = acts[x].starts;
        let v = Infinity, at = -1, q = -1;
        const test = (y: number) => {
          const cc = this.conflicts(x, y, 0);
          if (!cc) return;
          const p = this.place, b = this.cost;
          this.put(x, y, p);
          if (this.cost - b < v) { v = this.cost - b; at = y; q = p; }
          this.take(x);
        };
        const swap = old + (acts[x].len <= a.len ? 0 : a.len - acts[x].len);
        if (st.includes(swap)) test(swap);
        const o = Math.floor(this.rng() * st.length);
        for (let k = 0; k < Math.min(at >= 0 ? 4 : st.length, st.length) && !(at >= 0 && k > 12); k++) test(st[(o + k) % st.length]);
        if (at < 0) { ok = false; break; }
        this.put(x, at, q); done.push(x);
      }
      const delta = this.cost - before;
      if (ok && this.unplaced <= un && (delta <= 0 || this.rng() < Math.exp(-delta / T))) return;
      for (const x of done) this.take(x);
      this.take(i);
      this.put(i, old, oldPl);
      for (const [x, y, z] of saved) this.put(x, y, z);
    } else {
      const c = this.conflicts(i, s, 0);
      if (c) this.put(i, s, this.place);
    }
  }

  private phase: "place" | "improve" | "done" = "place";
  private spent = 0;
  /** Travaille pendant `ms` ; `budget` = durée totale prévue. Renvoie l'avancement. */
  step(ms: number, budget: number, onlyPlace = false): { phase: "place" | "improve" | "done"; unplaced: number; cost: number; part: number } {
    const t0 = Date.now();
    const possible = this.m.acts.reduce((n, a) => n + (a.starts.length ? 0 : 1), 0);
    const end = () => Date.now() - t0;
    if (this.phase === "place") {
      while (end() < ms) {
        let more = true;
        for (let k = 0; k < 20 && more && this.unplaced > possible; k++) { more = this.place1(); this.keep(); }
        if (this.unplaced <= possible || !more || this.spent + end() > budget * (onlyPlace ? 1 : 0.6)) {
          this.phase = onlyPlace ? "done" : "improve";
          this.restoreBest();
          this.t1 = this.spent + end();
          break;
        }
      }
    }
    if (this.phase === "improve") {
      while (end() < ms) {
        const part = Math.min(1, (this.spent + end() - this.t1) / Math.max(1, budget - this.t1));
        const T = 40 * Math.pow(0.4 / 40, part);
        for (let k = 0; k < 60; k++) { this.improve(T); this.keep(); }
        if (part >= 1) { this.phase = "done"; break; }
      }
      if (this.phase === "done") this.restoreBest();
    }
    this.spent += end();
    return { phase: this.phase, unplaced: this.best.unplaced, cost: this.best.cost, part: this.phase === "done" ? 1 : Math.min(1, this.spent / budget) };
  }
  private t1 = 0;

  // --- atelier : expliquer et modifier à la main -----------------------------

  /** Pourquoi la séance i ne peut pas commencer en s (jour * P + heure) ; vide = possible */
  why(i: number, s: number): Reason[] {
    const { m } = this, a = m.acts[i], out: Reason[] = [], p = s % m.P;
    if (!m.fits(p, a.len)) return [{ kind: "long" }];
    const seen = new Set<string>();
    const add = (kind: ReasonKind, act?: number) => { const k = `${kind}:${act ?? ""}`; if (!seen.has(k)) { seen.add(k); out.push({ kind, act }); } };
    const T = m.teachers[a.tch], C = m.classes[a.cls], g = this.clsOcc[a.cls];
    for (let k = s; k < s + a.len; k++) {
      if (m.closed[k]) add("closed");
      if (T.off[k]) add("teacherOff");
      if (C.off[k]) add("classOff");
      for (const x of [a.grp !== 2 ? g[0][k] : -1, a.grp !== 1 ? g[1][k] : -1]) if (x >= 0 && x !== i) add("class", x);
      const t = this.tOcc[a.tch][k];
      if (t >= 0 && t !== i && m.acts[t].cls !== a.cls) add("teacher", t);
      // même professeur avec l'autre demi-groupe de la même classe
      else if (t >= 0 && t !== i && !out.some((r) => r.act === t)) add("teacher", t);
    }
    const d = Math.floor(s / m.P), clash = out.map((r) => r.act);
    const day = (occ: Int16Array) => { let n = a.len; for (let k = d * m.P; k < (d + 1) * m.P; k++) if (occ[k] >= 0 && occ[k] !== i && !clash.includes(occ[k])) n++; return n; };
    if (day(this.tOcc[a.tch]) > T.maxDay) add("teacherMax");
    if (C.maxDay < m.P && Math.max(a.grp !== 2 ? day(g[0]) : 0, a.grp !== 1 ? day(g[1]) : 0) > C.maxDay) add("classMax");
    if (a.places && !out.some((r) => r.kind === "closed")) {
      let first = -1;
      const free = a.places.some((pl) => {
        for (let k = s; k < s + a.len; k++) { const x = this.pOcc[pl][k]; if (x >= 0 && x !== i && !clash.includes(x)) { if (first < 0) first = x; return false; } }
        return true;
      });
      if (!free) add("place", first);
    }
    return out;
  }
  /** Pose à la main. Les séances gênantes sont échangées si possible, sinon retirées. */
  move(i: number, s: number): { moved: boolean; swapped: number[]; removed: number[] } {
    const old = this.pos[i], oldPl = this.plc[i];
    if (!this.m.acts[i].starts.includes(s)) return { moved: false, swapped: [], removed: [] };
    if (old >= 0) this.take(i);
    const c = this.conflicts(i, s);
    if (!c) { if (old >= 0) this.put(i, old, oldPl); return { moved: false, swapped: [], removed: [] }; }
    const pl = this.place, swapped: number[] = [], removed: number[] = [];
    for (const x of c) this.take(x);
    this.put(i, s, pl);
    for (const x of c) {
      const cc = old >= 0 && this.m.acts[x].starts.includes(old) ? this.conflicts(x, old, 0) : null;
      if (cc) { this.put(x, old, this.place); swapped.push(x); } else removed.push(x);
    }
    return { moved: true, swapped, removed };
  }
  remove(i: number) { if (this.pos[i] >= 0) { this.take(i); this.lock[i] = 0; } }
  /** Salles libres pour la séance i à sa place actuelle */
  freePlaces(i: number): number[] {
    const a = this.m.acts[i], s = this.pos[i];
    if (s < 0 || !a.places) return [];
    return a.places.filter((pl) => { for (let k = s; k < s + a.len; k++) { const x = this.pOcc[pl][k]; if (x >= 0 && x !== i) return false; } return true; });
  }
  setPlace(i: number, pl: number) {
    if (this.freePlaces(i).includes(pl)) { const s = this.pos[i]; this.take(i); this.put(i, s, pl); }
  }
  stats(): Stats {
    const { m } = this, out: Stats = { total: m.acts.length, unplaced: this.unplaced, classGaps: 0, teacherGaps: 0, sameDay: 0, lonely: 0, avoid: 0 };
    for (let d = 0; d < m.D; d++) {
      m.classes.forEach((c, k) => {
        const g = this.clsOcc[k];
        for (let q = 0; q < (c.split ? 2 : 1); q++) { out.classGaps += this.runs(g[q], d, 1, 0); out.lonely += this.runs(g[q], d, 0, 1); }
      });
      m.teachers.forEach((t, k) => {
        out.teacherGaps += this.runs(this.tOcc[k], d, 1, 0);
        for (let s = d * m.P; s < (d + 1) * m.P; s++) if (this.tOcc[k][s] >= 0 && t.avoid[s]) out.avoid++;
      });
    }
    for (const list of this.byAsg) {
      const days = new Set<string>();
      for (const i of list) if (this.pos[i] >= 0) for (const g of m.acts[i].grp ? [m.acts[i].grp] : [1, 2]) {
        const key = `${g}:${Math.floor(this.pos[i] / m.P)}`;
        if (days.has(key)) { out.sameDay += 0.5; } else days.add(key);
      }
    }
    out.sameDay = Math.ceil(out.sameDay);
    return out;
  }
}
