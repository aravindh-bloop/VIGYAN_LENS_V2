// Breathing Lab: breaths per minute from the phone resting on the chest or belly (lying down, screen up).
// Each breath lifts and tilts the phone a little. The accelerometer is resampled to 10 Hz, the axis that moves most (after
// removing gravity's steady part) is kept, and the signal is band-passed 0.1-0.7 Hz (6-42 breaths a minute). Peaks are
// counted; the median gap gives the rate. Too much other movement (energy above 1 Hz compared with the breathing band) or
// too short a recording is refused.
import { bandpass, findPeaks, median, parabolicOffset, stdev } from '../../../dsp/signal';

export const FS = 10, LO = 0.1, HI = 0.7, MIN_SECONDS = 30;
export type Acc = { x: number; y: number; z: number };

function resample(ts: number[], vs: number[], fs = FS): number[] {
  if (ts.length < 2) return [];
  const t0 = ts[0]!, n = Math.floor(((ts[ts.length - 1]! - t0) / 1000) * fs), out = new Array<number>(n); let j = 0;
  for (let i = 0; i < n; i++) { const t = t0 + (i * 1000) / fs; while (j < ts.length - 2 && ts[j + 1]! < t) j++; const a = ts[j]!, b = ts[j + 1]!, f = b > a ? (t - a) / (b - a) : 0; out[i] = vs[j]! + (vs[j + 1]! - vs[j]!) * Math.min(1, Math.max(0, f)); }
  return out;
}
/** The direction in which three equally long, mean-free series vary most (power iteration on their covariance). */
function mainAxis(c: number[][]): number[] {
  const n = c[0]!.length, m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let k = 0; k < n; k++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) m[a]![b]! += c[a]![k]! * c[b]![k]!;
  let v = [m[0]![0]! >= m[1]![1]! && m[0]![0]! >= m[2]![2]! ? 1 : 0, 0, 0]; if (!v[0]) v = m[1]![1]! >= m[2]![2]! ? [0, 1, 0] : [0, 0, 1];
  for (let it = 0; it < 40; it++) { const w = [0, 1, 2].map((a) => m[a]![0]! * v[0]! + m[a]![1]! * v[1]! + m[a]![2]! * v[2]!), nn = Math.hypot(w[0]!, w[1]!, w[2]!) || 1; v = w.map((x) => x / nn); }
  return v;
}

export type BreathResult = { bpm: number; quality: number; breaths: number; motion: number; amplitude: number; seconds: number; signal: number[]; peaks: number[] };

export function analyseBreathing(ts: number[], acc: Acc[]): BreathResult | null {
  const raw = (['x', 'y', 'z'] as const).map((k) => resample(ts, acc.map((a) => a[k])));
  if (!raw[0]!.length) return null;
  const seconds = raw[0]!.length / FS;
  if (seconds < 12) return null;
  const centred = raw.map((c) => { const m = c.reduce((s, v) => s + v, 0) / c.length; return c.map((v) => v - m); });
  const ax = mainAxis(centred);
  const sig = centred[0]!.map((_, i) => ax[0]! * centred[0]![i]! + ax[1]! * centred[1]![i]! + ax[2]! * centred[2]![i]!);
  const f = bandpass(sig, FS, LO, HI).slice(FS * 2, -FS); // the filter's two ends are not trusted
  const amplitude = stdev(f);
  // motion: how much of the signal's energy is faster than breathing (above 1 Hz), relative to the breathing band
  const hi = highEnergy(sig);
  const motion = hi / (amplitude * amplitude + 1e-12);
  const peaks = findPeaks(f, Math.round(FS * 1.4), 0.3 * amplitude);
  const at = peaks.map((p) => p + parabolicOffset(f, p)), gaps = at.slice(1).map((p, i) => (p - at[i]!) / FS);
  if (gaps.length < 3) return { bpm: NaN, quality: 0, breaths: peaks.length, motion, amplitude, seconds, signal: f, peaks };
  const med = median(gaps), ok = gaps.filter((g) => Math.abs(g - med) <= 0.3 * med).length;
  return { bpm: 60 / med, quality: ok / gaps.length, breaths: peaks.length, motion, amplitude, seconds, signal: f, peaks };
}
/** Variance of the part of a 10 Hz signal that is faster than 1 Hz (jolts, talking, a moving hand). */
function highEnergy(sig: number[]): number {
  const smooth = bandpass(sig, FS, 0.02, 1.0), fast = sig.map((v, i) => v - smooth[i]!), m = fast.reduce((s, v) => s + v, 0) / fast.length;
  return fast.reduce((s, v) => s + (v - m) ** 2, 0) / fast.length;
}
