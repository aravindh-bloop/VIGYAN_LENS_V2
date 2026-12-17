// Speed Trap: the speed of something rolling past, from two "gates" in the camera picture.
//
// The phone looks sideways at the path (the path across the picture, not towards the camera). Two markers on the
// table a known distance d apart sit under the two gate strips on the screen. Each frame (64×48, grey) is compared
// with the one before inside each strip: when something passes, the strip "lights up". The time of a crossing is the
// activity-weighted mean time of that burst, taken from the FRAMES' OWN timestamps (the camera's capture time), so a
// slow moment in the app cannot change it. speed = d / (t_B − t_A). One frame is 33 ms at 30 fps; that sets the
// uncertainty, which is reported.
import { mean, stdev } from '../../../dsp/signal';

export const W = 64, H = 48;
export const GATE_A = { x0: 12, x1: 18 }, GATE_B = { x0: 44, x1: 50 }, ROWS = { y0: 8, y1: 40 };
export const HOLD_MS = 250;
export const MIN_THRESH = 5; // grey levels: never react to less than this

/** RGBA → grey (0..255), Rec.601. */
export function toGrey(rgba: ArrayLike<number>, out = new Float32Array(W * H)): Float32Array {
  for (let i = 0; i < W * H; i++) out[i] = 0.299 * rgba[i * 4]! + 0.587 * rgba[i * 4 + 1]! + 0.114 * rgba[i * 4 + 2]!;
  return out;
}

/** Strip activity between two frames: mean |change| inside each gate, after taking away the whole picture's brightness
 *  drift (a cloud, auto-exposure) so lighting changes are not mistaken for something passing. */
export function activity(cur: Float32Array, prev: Float32Array): { a: number; b: number; drift: number; bright: number } {
  let all = 0, br = 0;
  for (let i = 0; i < cur.length; i += 7) { all += cur[i]! - prev[i]!; br += cur[i]!; } // a sparse sample is enough for the drift
  const drift = all / Math.ceil(cur.length / 7), bright = br / Math.ceil(cur.length / 7);
  const strip = (g: { x0: number; x1: number }) => { let s = 0, n = 0; for (let y = ROWS.y0; y < ROWS.y1; y++) for (let x = g.x0; x < g.x1; x++) { s += Math.abs(cur[y * W + x]! - prev[y * W + x]! - drift); n++; } return s / n; };
  return { a: strip(GATE_A), b: strip(GATE_B), drift, bright };
}

type Burst = { t: number; peak: number; frames: number };
class Gate {
  private on = false; private w = 0; private wt = 0; private peak = 0; private n = 0; private lastActive = 0;
  push(act: number, t: number, thr: number): Burst | null {
    if (!this.on) { if (act > thr) { this.on = true; this.w = this.wt = this.peak = this.n = 0; this.lastActive = t; } else return null; }
    const w = Math.max(0, act - thr); this.w += w; this.wt += w * t; this.peak = Math.max(this.peak, act); this.n++;
    if (act >= thr * 0.6) this.lastActive = t;
    // an object longer than the strip lights it at its front edge and again at its back edge: wait for a real pause so
    // both belong to ONE crossing, whose centre is the middle of the two
    if (t - this.lastActive >= HOLD_MS) { this.on = false; return this.w > 0 ? { t: this.wt / this.w, peak: this.peak, frames: this.n } : null; }
    return null;
  }
  reset() { this.on = false; }
}

export type Crossing = { speed: number; dt: number; uncertainty: number; direction: 1 | -1; tA: number; tB: number };

export class TrapDetector {
  private prev: Float32Array | null = null; private cal: { a: number; b: number }[] = []; private brights: number[] = [];
  private ga = new Gate(); private gb = new Gate(); private first: { gate: 'a' | 'b'; burst: Burst } | null = null;
  thr = Infinity; noise = 0; bright = 0; frameMs = 33; private last = 0; readonly calFrames = 20;
  constructor(public distance: number) {}
  get calibrated() { return this.cal.length >= this.calFrames; }
  /** Feed a frame (grey, ms timestamp). Returns the activity, and the crossing when both gates have seen one. */
  push(g: Float32Array, t: number): { act: { a: number; b: number }; crossing?: Crossing } | null {
    if (!this.prev) { this.prev = g.slice(); this.last = t; return null; }
    if (t - this.last > 5 && t - this.last < 200) this.frameMs = this.frameMs * 0.9 + (t - this.last) * 0.1;
    this.last = t;
    const act = activity(g, this.prev); this.prev.set(g);
    this.brights.push(act.bright); if (this.brights.length > 40) this.brights.shift();
    if (!this.calibrated) {
      this.cal.push({ a: act.a, b: act.b });
      if (this.calibrated) { const all = this.cal.flatMap((c) => [c.a, c.b]); this.noise = mean(all) + 4 * stdev(all); this.thr = Math.max(MIN_THRESH, this.noise * 1.5); this.bright = mean(this.brights); }
      return { act };
    }
    const ba = this.ga.push(act.a, t, this.thr), bb = this.gb.push(act.b, t, this.thr);
    for (const [gate, burst] of [['a', ba], ['b', bb]] as const) {
      if (!burst) continue;
      if (!this.first || t - this.first.burst.t > 6000) { this.first = { gate, burst }; continue; }
      if (this.first.gate === gate) { this.first = { gate, burst }; continue; }
      const A = gate === 'a' ? burst : this.first.burst, B = gate === 'b' ? burst : this.first.burst;
      const dt = Math.abs(B.t - A.t) / 1000; this.first = null;
      if (dt <= 0) continue;
      return { act, crossing: { speed: this.distance / dt, dt, uncertainty: ((this.distance / dt) * (Math.SQRT2 * this.frameMs)) / 1000 / dt, direction: B.t > A.t ? 1 : -1, tA: A.t, tB: B.t } };
    }
    return { act };
  }
  reset() { this.prev = null; this.cal = []; this.ga.reset(); this.gb.reset(); this.first = null; this.brights = []; }
}
