// Sound Lab: the pitch and loudness of a hummed note, a whistle or a tapped glass, from the microphone.
// The sensor service gives frames with the FFT (2048) spectrum and its interpolated peak (dsp/signal.ts). This file
// decides when a note is steady enough to count, and builds the bar levels the AR draws. No audio is kept.
import { median, noteOf } from '../../../dsp/signal';

export type Frame = { peakHz: number | null; db: number; peakDb: number };

/** The quiet level of the room, from frames taken before the student makes a sound. */
export function noiseFloor(dbs: number[]): number { return dbs.length ? median(dbs) : -90; }
export const LOUD_ABOVE_DB = 10; // a sound counts when it is this much louder than the room

export class PitchTracker {
  private hz: number[] = []; private all: { hz: number; db: number }[] = [];
  constructor(private floorDb: number) {}
  /** The steady pitch right now (Hz), or null: the last 8 readings agree within 3%, and the sound is above the floor. */
  push(f: Frame): number | null {
    if (f.peakHz === null || f.db < this.floorDb + LOUD_ABOVE_DB) { this.hz = []; return null; }
    this.hz.push(f.peakHz); if (this.hz.length > 8) this.hz.shift();
    if (this.hz.length < 8) return null;
    const m = median(this.hz);
    if (!this.hz.every((h) => Math.abs(h - m) / m < 0.03)) return null;
    this.all.push({ hz: m, db: f.db });
    return m;
  }
  get steadyFrames() { return this.all.length; }
  /** The held note: the median of the steady readings. */
  result(): { hz: number; db: number; note: string; cents: number; steady: number } | null {
    if (!this.all.length) return null;
    const hz = median(this.all.map((a) => a.hz)), db = median(this.all.map((a) => a.db)), n = noteOf(hz);
    return { hz, db, note: n.name, cents: n.cents, steady: this.all.length };
  }
}

/** `n` bar levels (0..1) from a dB spectrum, log-spaced between lo and hi Hz, for the 3D bars. */
export function bandLevels(spectrum: ArrayLike<number>, binHz: number, n = 32, lo = 80, hi = 2400, floorDb = -100, topDb = -30): number[] {
  const out: number[] = [];
  for (let b = 0; b < n; b++) {
    const f0 = lo * (hi / lo) ** (b / n), f1 = lo * (hi / lo) ** ((b + 1) / n);
    const i0 = Math.max(0, Math.floor(f0 / binHz)), i1 = Math.min(spectrum.length - 1, Math.max(i0, Math.ceil(f1 / binHz)));
    let m = -Infinity; for (let i = i0; i <= i1; i++) m = Math.max(m, spectrum[i]!);
    out.push(Math.min(1, Math.max(0, (m - floorDb) / (topDb - floorDb))));
  }
  return out;
}

/** A synthetic dB spectrum of one steady tone (the main lobe of a Hann-windowed sine), for the demo and the tests. */
export function toneSpectrum(hz: number, binHz: number, bins: number, levelDb = -35, floorDb = -95): Float32Array {
  const s = new Float32Array(bins).fill(floorDb), c = hz / binHz;
  for (let i = Math.max(0, Math.floor(c) - 3); i <= Math.min(bins - 1, Math.ceil(c) + 3); i++) s[i] = Math.max(floorDb, levelDb - 14 * (i - c) ** 2);
  return s;
}
