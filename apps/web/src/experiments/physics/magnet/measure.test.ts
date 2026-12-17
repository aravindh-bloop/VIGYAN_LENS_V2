import { describe, expect, it } from 'vitest';
import { anomaly, baselineOf, dipoleField, huntResult, powerLaw, steady, type V3 } from './measure';

const earth: V3 = { x: 18, y: -6, z: -38 }; // µT, a typical phone-frame field (about 42 µT)
let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
const noisy = (v: V3, s = 0.25): V3 => ({ x: v.x + rnd() * s * 2, y: v.y + rnd() * s * 2, z: v.z + rnd() * s * 2 });

describe('magnet hunt', () => {
  const base = baselineOf(Array.from({ length: 40 }, () => noisy(earth)));
  it('calibration is steady and finds the Earth field', () => {
    expect(steady(base)).toBe(true);
    expect(base.mag0).toBeCloseTo(Math.hypot(18, 6, 38), 0);
  });
  it('rejects a calibration taken while the phone moved', () => {
    const moving = Array.from({ length: 40 }, (_, i) => ({ x: 18 + 25 * Math.sin(i / 3), y: -6, z: -38 + 20 * Math.cos(i / 4) }));
    expect(steady(baselineOf(moving))).toBe(false);
  });
  it('turning the phone alone is not a magnet', () => {
    const a = 0.8, turned: V3 = { x: earth.x * Math.cos(a) - earth.y * Math.sin(a), y: earth.x * Math.sin(a) + earth.y * Math.cos(a), z: earth.z };
    expect(anomaly(turned, base).strength).toBeLessThan(1);
  });
  it('a sweep past a hidden magnet peaks where the magnet is', () => {
    const m = 640; // µT·cm³: about 80 µT at 2 cm
    const strengths: number[] = [];
    for (let i = 0; i < 100; i++) { // slide along x at 3 cm above the magnet, from -20 to +20 cm
      const x = -20 + (40 * i) / 99;
      const b = dipoleField(m, x, 0, 3);
      strengths.push(anomaly(noisy({ x: earth.x + b.x, y: earth.y + b.y, z: earth.z + b.z }), base).strength);
    }
    const r = huntResult(strengths, base.noise);
    expect(Math.abs(r.peak_index - 49.5)).toBeLessThan(4); // within about 1.6 cm of the magnet
    expect(r.snr).toBeGreaterThan(10);
  });
  it('no magnet means a low signal-to-noise ratio', () => {
    const strengths = Array.from({ length: 100 }, () => anomaly(noisy(earth), base).strength);
    expect(huntResult(strengths, base.noise).snr).toBeLessThan(8);
    expect(huntResult(strengths, base.noise).peak_ut).toBeLessThan(2);
  });
  it('field falls as 1/d³ (log-log slope -3)', () => {
    const pts = [2, 3, 4, 5, 6, 8, 10].map((d) => ({ x: d, y: Math.hypot(...Object.values(dipoleField(640, 0, 0, d)) as [number, number, number]) }));
    const f = powerLaw(pts)!;
    expect(f.exponent).toBeCloseTo(-3, 1); expect(f.r2).toBeGreaterThan(0.99);
  });
});
