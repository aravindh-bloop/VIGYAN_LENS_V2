// Fizz Rate Lab: how fast baking soda and vinegar make carbon dioxide, from the SOUND of the bubbling.
// The sound of fizz is broadband hiss. Its energy between 2 and 8 kHz, above the room's own level there, is a proxy for the
// bubbling rate (not a gas measurement: the app says so). The room is measured first; the fizz is how many dB the band rises
// above it. A trial starts when the band rises 6 dB, and ends when the (smoothed) fizz has fallen to a quarter of its peak
// and stayed there for 3 s.
import { mean, stdev } from '../../../dsp/signal';

export const BAND = { lo: 2000, hi: 8000 };
export const START_DB = 6, END_FRACTION = 0.25, END_HOLD_S = 3, SMOOTH_S = 1.0;

/** Total power in a band of a dB spectrum, in dB. */
export function bandDb(spectrum: ArrayLike<number>, binHz: number, lo = BAND.lo, hi = BAND.hi): number {
  const a = Math.max(0, Math.floor(lo / binHz)), b = Math.min(spectrum.length - 1, Math.ceil(hi / binHz));
  let p = 0; for (let i = a; i <= b; i++) p += 10 ** (spectrum[i]! / 10);
  return 10 * Math.log10(p + 1e-20);
}
export function floorOf(dbs: number[]): { level: number; spread: number } { return { level: mean(dbs), spread: dbs.length > 1 ? stdev(dbs) : 99 }; }

export type FizzTrial = { peakDb: number; area: number; duration: number; finished: boolean; startedAt: number };
export class FizzTracker {
  private sm = 0; private smT = -1; private started = false; private t0 = 0; private peak = 0; private area = 0; private lowSince = -1; private lastT = -1;
  readonly curve: { x: number; y: number }[] = []; private nextPt = 0;
  finished = false;
  constructor(private floor: number) {}
  get smooth() { return this.sm; }
  /** Feed the band level (dB) at time t (s). Returns the smoothed fizz, in dB above the room. */
  push(db: number, t: number): number {
    const excess = Math.max(0, db - this.floor);
    const dt = this.lastT < 0 ? 0 : t - this.lastT; this.lastT = t;
    this.sm = this.smT < 0 ? excess : this.sm + (excess - this.sm) * Math.min(1, dt / SMOOTH_S);
    this.smT = t;
    if (!this.started) { if (this.sm >= START_DB) { this.started = true; this.t0 = t; } else return this.sm; }
    if (this.finished) return this.sm;
    this.peak = Math.max(this.peak, this.sm);
    this.area += this.sm * dt; // dB·s: a relative size of the whole fizz
    if (t - this.t0 >= this.nextPt) { this.curve.push({ x: t - this.t0, y: this.sm }); this.nextPt += 1; }
    if (this.sm < this.peak * END_FRACTION) { if (this.lowSince < 0) this.lowSince = t; if (t - this.lowSince >= END_HOLD_S) this.finished = true; } else this.lowSince = -1;
    return this.sm;
  }
  get began() { return this.started; }
  result(t: number): FizzTrial | null {
    if (!this.started) return null;
    const end = this.finished ? this.lowSince : t;
    return { peakDb: this.peak, area: this.area, duration: Math.max(0, end - this.t0), finished: this.finished, startedAt: this.t0 };
  }
}
