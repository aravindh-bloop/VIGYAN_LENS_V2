// Pulse Lab: heart rate from the camera (photoplethysmography). A fingertip over the lens, lit by the torch, gets a
// little redder each time a pulse of blood arrives. The mean red value of each frame is the signal: band-pass it
// 0.7-3 Hz (42-180 beats a minute), find the peaks, and the median gap between peaks is the heartbeat period.
import { bandpass, findPeaks, mean, median, parabolicOffset, stdev } from '../../../dsp/signal';

export const FS = 30;            // Hz, after resampling
export const WINDOW_S = 12;      // seconds analysed at a time
export const LO_HZ = 0.7, HI_HZ = 3;

/** Linear resampling of irregular (t in ms, v) onto a uniform grid at FS Hz. */
export function resample(ts: number[], vs: number[], fs = FS): number[] {
  if (ts.length < 2) return [];
  const t0 = ts[0]!, n = Math.floor(((ts[ts.length - 1]! - t0) / 1000) * fs), out = new Array<number>(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + (i * 1000) / fs;
    while (j < ts.length - 2 && ts[j + 1]! < t) j++;
    const a = ts[j]!, b = ts[j + 1]!, f = b > a ? (t - a) / (b - a) : 0;
    out[i] = vs[j]! + (vs[j + 1]! - vs[j]!) * Math.min(1, Math.max(0, f));
  }
  return out;
}

export type PulseResult = {
  bpm: number;
  /** 0..1: how regular the beat-to-beat gaps are (share within ±20% of the median) */
  quality: number;
  beats: number;
  /** AC/DC: how big the pulse is relative to the average red level, in per mille */
  perfusion: number;
  /** is a finger over the lens: bright, mostly red */
  finger: number;
  /** the filtered signal, for the graph */
  signal: number[];
  peaks: number[];
};

/** `reds`, `greens` are per-frame means over the whole (tiny) picture. */
export function analysePulse(ts: number[], reds: number[], greens: number[]): PulseResult | null {
  const x = resample(ts, reds, FS);
  if (x.length < FS * 6) return null;
  const dc = mean(reds), finger = dc > 100 && mean(greens) / Math.max(dc, 1) < 0.7 ? 1 : 0;
  const f = bandpass(x, FS, LO_HZ, HI_HZ).slice(FS); // drop the first second: the filter is still settling
  const sd = stdev(f);
  const peaks = findPeaks(f, Math.round(FS * 0.33), 0.25 * sd);
  // sub-sample peak times (parabola through the top three points): a 30 Hz signal at 160 bpm has only ~11 samples a beat
  const at = peaks.map((p) => p + parabolicOffset(f, p));
  const gaps = at.slice(1).map((p, i) => (p - at[i]!) / FS);
  if (gaps.length < 3) return { bpm: NaN, quality: 0, beats: peaks.length, perfusion: (sd / Math.max(dc, 1)) * 1000, finger, signal: f, peaks };
  const med = median(gaps), ok = gaps.filter((g) => Math.abs(g - med) <= 0.2 * med).length;
  return { bpm: 60 / med, quality: ok / gaps.length, beats: peaks.length, perfusion: (sd / Math.max(dc, 1)) * 1000, finger, signal: f, peaks };
}

/** Interpretation for a Class 6-7 student: not medical advice, a range for a resting child (about 70-110). */
export const restingRange = { lo: 60, hi: 110 };
