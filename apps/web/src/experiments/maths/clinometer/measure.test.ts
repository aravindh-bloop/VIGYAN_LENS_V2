import { describe, expect, it } from 'vitest';
import { consistency, heightError, heightFrom, pitchDeg, settle } from './measure';

// the accelerometer reads +g "up" in the phone's axes; for elevation θ of the phone's y axis: (0, g sin θ, g cos θ)
const reading = (deg: number, g = 9.81) => ({ x: 0, y: g * Math.sin((deg * Math.PI) / 180), z: g * Math.cos((deg * Math.PI) / 180) });

describe('clinometer', () => {
  for (const deg of [0, 10, 30, 45, 60, 80]) it(`pitch ${deg}°`, () => expect(pitchDeg(reading(deg))).toBeCloseTo(deg, 5));
  it('ignores roll about the long axis', () => { expect(pitchDeg({ x: 3, y: 9.81 * Math.sin(0.5), z: Math.sqrt(9.81 ** 2 * Math.cos(0.5) ** 2 - 9) })).toBeCloseTo(28.65, 1); });
  it('45° at 10 m with eyes at 1.5 m is 11.5 m', () => expect(heightFrom(10, 45, 1.5)).toBeCloseTo(11.5, 6));
  it('a 12 m tree from 15 m, eye 1.2 m: angle ≈ 35.8°', () => { const a = (Math.atan((12 - 1.2) / 15) * 180) / Math.PI; expect(heightFrom(15, a, 1.2)).toBeCloseTo(12, 6); });
  it('a one-degree error matters more far away', () => { expect(heightError(20, 40)).toBeGreaterThan(heightError(5, 40) * 3.9); expect(heightError(10, 30)).toBeCloseTo(0.2 * 1.33, 0); });
  it('settling needs a steady phone', () => {
    expect(settle([40.1, 39.9, 40.0, 40.05, 39.95]).spread).toBeLessThan(0.2);
    expect(settle([30, 45, 38, 50, 33]).spread).toBeGreaterThan(5);
  });
  it('heights from different distances agree', () => {
    const t = 8.5, eye = 1.3, hs = [4, 8, 12].map((d) => heightFrom(d, (Math.atan((t - eye) / d) * 180) / Math.PI + 0.3 * (d % 3 - 1) / 10, eye));
    expect(consistency(hs).spreadPct).toBeLessThan(3);
  });
});
