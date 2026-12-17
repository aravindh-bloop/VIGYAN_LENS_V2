// Breath detection from the microphone's spectrum. Blowing across a microphone makes broadband, noise-like energy at low
// frequencies (about 50-800 Hz); speech is the opposite: strong harmonics, so a "peaky" spectrum. So:
//   1. two seconds of calibration give the room's noise floor;
//   2. a breath is low-band energy above the floor (and above a small absolute minimum) for at least 0.3 s,
//      gaps shorter than 0.15 s do not end it;
//   3. spectral flatness of the band must be noise-like, otherwise it is speech, a hum or a tone and is ignored.
// Output: whether a breath is on now, its intensity 0..1, how long it has lasted, and the count and total time so far.
export const BAND_LO_HZ = 50, BAND_HI_HZ = 800;
export type Features = { /** mean power of the band, linear */ low: number; /** 0 (a tone) .. 1 (white noise) */ flat: number };

/** Features of one spectrum frame. `db` is a magnitude spectrum in dB (an AnalyserNode's getFloatFrequencyData). */
export function features(db: ArrayLike<number>, binHz: number): Features {
  const lo = Math.max(1, Math.round(BAND_LO_HZ / binHz)), hi = Math.min(db.length - 1, Math.round(BAND_HI_HZ / binHz));
  let sum = 0, logSum = 0, n = 0;
  for (let i = lo; i <= hi; i++) { const p = Math.pow(10, (Number.isFinite(db[i]!) ? db[i]! : -140) / 10); sum += p; logSum += Math.log(p + 1e-30); n++; }
  if (!n || sum <= 0) return { low: 0, flat: 0 };
  const mean = sum / n;
  return { low: mean, flat: Math.min(1, Math.exp(logSum / n) / mean) };
}

export type BreathOut = { calibrating: boolean; calibrated: boolean; breathing: boolean; intensity: number; duration: number; count: number; totalSeconds: number; floorDb: number };
export type BreathOpts = { calibrateS?: number; minS?: number; gapS?: number; marginDb?: number; maxDb?: number; flatMin?: number; minLow?: number };

export class BreathDetector {
  private o: Required<BreathOpts>;
  private t0 = -1;
  private floorSum = 0; private floorN = 0; floor = 0;
  private above = 0;       // seconds the band has been above the threshold (including tolerated gaps)
  private gap = 0;         // seconds below it since it last was above
  private on = false; private started = 0;
  private lastT = 0;
  private count = 0; private total = 0;
  private level = 0;
  constructor(o: BreathOpts = {}) {
    this.o = { calibrateS: 2, minS: 0.3, gapS: 0.15, marginDb: 8, maxDb: 45, flatMin: 0.3, minLow: 1e-14, ...o };
  }
  reset() { Object.assign(this, { t0: -1, floorSum: 0, floorN: 0, floor: 0, above: 0, gap: 0, on: false, started: 0, count: 0, total: 0, level: 0 }); }
  get calibrated() { return this.floorN > 0 && this.t0 >= 0 && this.lastT - this.t0 >= this.o.calibrateS; }

  /** Feed one frame at time `t` (seconds). */
  push(t: number, f: Features): BreathOut {
    if (this.t0 < 0) this.t0 = t;
    const dt = this.lastT ? Math.max(0, Math.min(0.5, t - this.lastT)) : 0;
    this.lastT = t;
    if (t - this.t0 < this.o.calibrateS) {
      this.floorSum += f.low; this.floorN++; this.floor = this.floorSum / this.floorN;
      return this.out(true, 0);
    }
    const thr = Math.max(this.o.minLow, this.floor * Math.pow(10, this.o.marginDb / 10));
    const hit = f.low > thr && f.flat >= this.o.flatMin;
    if (hit) {
      this.above += dt + (this.gap <= this.o.gapS ? this.gap : 0); this.gap = 0;
      const db = 10 * Math.log10(f.low / Math.max(this.floor, 1e-20));
      this.level = Math.max(0, Math.min(1, (db - this.o.marginDb) / (this.o.maxDb - this.o.marginDb) * 0.8 + 0.2));
      if (!this.on && this.above >= this.o.minS) { this.on = true; this.started = t - this.above; this.count++; }
    } else {
      this.gap += dt;
      if (this.gap > this.o.gapS) {
        if (this.on) this.total += Math.max(0, t - this.gap - this.started);
        this.on = false; this.above = 0; this.level = 0; this.gap = this.o.gapS + 1; // over: a later hit starts afresh, the gap is not counted
      }
    }
    return this.out(false, this.on ? t - this.started : 0);
  }
  private out(calibrating: boolean, duration: number): BreathOut {
    return { calibrating, calibrated: !calibrating, breathing: this.on, intensity: this.on ? this.level : 0, duration, count: this.count, totalSeconds: this.total + (this.on ? duration : 0), floorDb: 10 * Math.log10(Math.max(this.floor, 1e-20)) };
  }
}

/** A breath made up for demo mode: 2.2 s of blowing, 1.4 s of rest, with a soft start and end. `t` in seconds. */
export function simulatedBreath(t: number, period = 3.6, blow = 2.2): number {
  const p = ((t % period) + period) % period;
  if (p > blow) return 0;
  const edge = Math.min(p, blow - p);
  return Math.min(1, edge / 0.35) * (0.8 + 0.15 * Math.sin(p * 5));
}
