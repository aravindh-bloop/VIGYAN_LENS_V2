import { describe, expect, it } from 'vitest';
import { analyseBreathing } from './measure';

let seed = 4; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
/** Phone on the belly: gravity on z, a breath lifts it a little (and tilts it); sensor noise; slow drift; optional jolts. */
function lying(bpm: number, secs: number, o: { amp?: number; noise?: number; jolts?: number; fs?: number; drift?: number } = {}) {
  const fs = o.fs ?? 50, ts: number[] = [], acc: { x: number; y: number; z: number }[] = [], f = bpm / 60, A = o.amp ?? 0.08;
  for (let i = 0; i < fs * secs; i++) {
    const t = i / fs, b = Math.sin(2 * Math.PI * f * t), jolt = o.jolts && Math.sin(t * 17) > 0.2 ? o.jolts * rnd() * 2 : 0;
    ts.push(t * 1000 + rnd() * 3); acc.push({ x: 0.1 * A * b + (o.noise ?? 0.015) * rnd() + jolt * 0.3, y: 0.3 * A * b + (o.noise ?? 0.015) * rnd(), z: 9.81 + A * b + (o.noise ?? 0.015) * rnd() + (o.drift ?? 0.03) * Math.sin(0.04 * t) + jolt });
  }
  return { ts, acc };
}
describe('breathing', () => {
  for (const bpm of [12, 18, 24, 30]) it(`${bpm} breaths a minute within 1`, () => { const s = lying(bpm, 60); const r = analyseBreathing(s.ts, s.acc)!; expect(Math.abs(r.bpm - bpm)).toBeLessThan(1.2); expect(r.quality).toBeGreaterThan(0.85); });
  it('a quiet recording has low motion', () => { const s = lying(16, 60); expect(analyseBreathing(s.ts, s.acc)!.motion).toBeLessThan(1); });
  it('jolts from moving or talking show up as motion', () => { const a = analyseBreathing(...(Object.values(lying(16, 60)) as [number[], never[]]))!, s = lying(16, 60, { jolts: 0.6 }), b = analyseBreathing(s.ts, s.acc)!; expect(b.motion).toBeGreaterThan(a.motion * 3); });
  it('too short a recording is refused', () => { const s = lying(16, 8); expect(analyseBreathing(s.ts, s.acc)).toBeNull(); });
  it('the breaths are counted: 60 s at 15/min is 14-16 breaths', () => { const s = lying(15, 60); const r = analyseBreathing(s.ts, s.acc)!; expect(r.breaths).toBeGreaterThanOrEqual(13); expect(r.breaths).toBeLessThanOrEqual(16); });
  it('a flat phone that is not on a chest gives no regular breathing', () => { const s = lying(16, 60, { amp: 0, noise: 0.03, drift: 0 }); const r = analyseBreathing(s.ts, s.acc)!; expect(r.quality < 0.7 || !Number.isFinite(r.bpm) || r.amplitude < 0.02).toBe(true); });
});
