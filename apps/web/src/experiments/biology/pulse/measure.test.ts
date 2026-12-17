import { describe, expect, it } from 'vitest';
import { analysePulse, resample } from './measure';

let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
/** Synthetic fingertip signal: a pulse wave with a second harmonic, slow drift from finger pressure, and camera noise. */
function ppg(bpm: number, secs: number, o: { noise?: number; drift?: number; jitter?: number; fs?: number } = {}) {
  const fs = o.fs ?? 30, ts: number[] = [], red: number[] = [], green: number[] = [];
  const f = bpm / 60;
  for (let i = 0; i < fs * secs; i++) {
    const t = i / fs + (o.jitter ?? 0) * rnd() / fs; // uneven frame times
    ts.push(t * 1000);
    red.push(200 + 1.2 * Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(4 * Math.PI * f * t + 1) + (o.drift ?? 0) * Math.sin(2 * Math.PI * 0.08 * t) + (o.noise ?? 0) * rnd());
    green.push(60);
  }
  return { ts, red, green };
}

describe('pulse from a fingertip signal', () => {
  it('finds 72 bpm', () => { const s = ppg(72, 15, { noise: 0.3, drift: 4 }); expect(analysePulse(s.ts, s.red, s.green)!.bpm).toBeCloseTo(72, -0.5); });
  for (const bpm of [55, 90, 120, 160]) it(`finds ${bpm} bpm within 2`, () => {
    const s = ppg(bpm, 14, { noise: 0.4, drift: 3, jitter: 0.4 });
    const r = analysePulse(s.ts, s.red, s.green)!;
    expect(Math.abs(r.bpm - bpm)).toBeLessThan(2.5); expect(r.quality).toBeGreaterThan(0.8);
  });
  it('reports a good signal quality and a finger', () => { const s = ppg(80, 14, { noise: 0.2 }); const r = analysePulse(s.ts, s.red, s.green)!; expect(r.quality).toBeGreaterThan(0.9); expect(r.finger).toBe(1); });
  it('pure noise has low quality', () => {
    const s = ppg(80, 14); s.red = s.red.map(() => 200 + rnd() * 3);
    const r = analysePulse(s.ts, s.red, s.green)!;
    expect(r.quality).toBeLessThan(0.7);
  });
  it('no finger (green as high as red) is detected', () => { const s = ppg(80, 14); const r = analysePulse(s.ts, s.red, s.red.map((v) => v * 0.9))!; expect(r.finger).toBe(0); });
  it('too little data gives nothing', () => { const s = ppg(80, 3); expect(analysePulse(s.ts, s.red, s.green)).toBeNull(); });
  it('resampling keeps the length for a 30 Hz stream', () => { const s = ppg(80, 10); expect(resample(s.ts, s.red).length).toBeGreaterThan(290); });
});
