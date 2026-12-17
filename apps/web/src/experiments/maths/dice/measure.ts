// Dice Probability Lab: shaking the phone rolls a virtual die.
//
// ShakeDetector watches the accelerometer. A shake is a stretch of readings whose size differs from gravity by more
// than THRESH m/s²; a roll happens once the phone has then been (nearly) still for SETTLE_MS, like a real die coming to
// rest. Resting phone: |a| ≈ 9.81 ± 0.3. A casual shake: peaks of 15-25 m/s². Slow tilting never leaves the band.
// The die's face comes from the platform's random number generator (crypto), not from the shake.
export const G = 9.81;
export const THRESH = 5.5, SETTLE_MS = 350, MIN_SHAKE_MS = 250, MIN_GAP_MS = 900, MIN_PEAKS = 3;

export type Acc = { x: number; y: number; z: number };

export class ShakeDetector {
  private shakeStart = 0; private lastActive = 0; private peaks = 0; private armed = false; private lastRoll = -1e9; private wasHigh = false;
  /** Feed one reading; returns true at the moment a roll happens. */
  push(a: Acc, t: number): boolean {
    const dev = Math.abs(Math.hypot(a.x, a.y, a.z) - G);
    const high = dev > THRESH;
    if (high) {
      if (!this.armed) { this.armed = true; this.shakeStart = t; this.peaks = 0; }
      if (!this.wasHigh) this.peaks++; // each burst above the threshold is one shake stroke
      this.lastActive = t;
    }
    this.wasHigh = high;
    if (this.armed && !high && t - this.lastActive >= SETTLE_MS) {
      const long = this.lastActive - this.shakeStart >= MIN_SHAKE_MS - 1 || this.peaks >= MIN_PEAKS;
      this.armed = false;
      if (this.peaks >= 2 && long && t - this.lastRoll >= MIN_GAP_MS) { this.lastRoll = t; return true; }
    }
    return false;
  }
  reset() { this.armed = false; this.lastRoll = -1e9; this.wasHigh = false; }
}

/** A fair die roll from the platform's random source (no modulo bias). */
export function rollDie(rand: (n: number) => number = cryptoInt): number { return 1 + rand(6); }
function cryptoInt(n: number): number {
  const lim = Math.floor(0x100000000 / n) * n, b = new Uint32Array(1);
  do crypto.getRandomValues(b); while (b[0]! >= lim);
  return b[0]! % n;
}

export type Tally = { n: number; counts: number[]; freq: number[]; maxDev: number; chi2: number };
/** Counts, frequencies, the largest gap from 1/6, and chi-squared against a fair die (5 degrees of freedom). */
export function tally(rolls: number[]): Tally {
  const counts = [0, 0, 0, 0, 0, 0];
  for (const r of rolls) counts[r - 1]!++;
  const n = rolls.length, e = n / 6;
  const freq = counts.map((c) => (n ? c / n : 0));
  return { n, counts, freq, maxDev: n ? Math.max(...freq.map((f) => Math.abs(f - 1 / 6))) : 0, chi2: n ? counts.reduce((s, c) => s + (c - e) ** 2 / e, 0) : 0 };
}
/** 5% critical value for 5 degrees of freedom: a fair die exceeds it only one time in twenty. */
export const CHI2_5PCT = 11.07;

/** Running relative frequency of one face after each roll (the law of large numbers curve). */
export function lawCurve(rolls: number[], face: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []; let hits = 0;
  rolls.forEach((r, i) => { if (r === face) hits++; out.push({ x: i + 1, y: hits / (i + 1) }); });
  return out;
}
