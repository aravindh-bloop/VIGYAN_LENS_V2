import { describe, expect, it } from 'vitest';
import { simulatePendulum } from '../../../physics/simulate';
import { dominantAxis, lawFromTrials, swingAt, trialFromSamples } from './measure';

describe('pendulum trials', () => {
  it('measures the period of a 30 cm pendulum within 3%', () => {
    const r = trialFromSamples(simulatePendulum({ lengthCm: 30, amplitudeDeg: 12, seed: 3 }), 30);
    expect(r.ok).toBe(true); if (r.ok) { expect(Math.abs(r.metrics.period! / r.metrics.predicted! - 1)).toBeLessThan(0.03); expect(r.metrics.swings).toBeGreaterThan(6); }
  });
  it('three lengths give g within 6% and a straight T–√L line', () => {
    const trials = [20, 45, 80].map((L, i) => { const r = trialFromSamples(simulatePendulum({ lengthCm: L, amplitudeDeg: 10, seed: 20 + i }), L); if (!r.ok) throw new Error(r.reason); return r.metrics; });
    const law = lawFromTrials(trials); expect(law.ok).toBe(true); if (law.ok) { expect(Math.abs(law.g / 9.8 - 1)).toBeLessThan(0.06); expect(law.r2).toBeGreaterThan(0.99); }
  });
  it('a phone held still fails with no-swings', () => { const r = trialFromSamples(simulatePendulum({ lengthCm: 30, still: true }), 30); expect(r).toEqual({ ok: false, reason: 'no-swings' }); });
  it('a twist about the string does not spoil the period', () => {
    const r = trialFromSamples(simulatePendulum({ lengthCm: 40, amplitudeDeg: 10, twist: { dps: 25, periodS: 2.3 }, seed: 9 }), 40);
    expect(r.ok).toBe(true); if (r.ok) expect(Math.abs(r.metrics.period! / r.metrics.predicted! - 1)).toBeLessThan(0.04);
  });
  it('only one length cannot give a law', () => { expect(lawFromTrials([{ length: 30, period: 1.1 }]).ok).toBe(false); });
});
const T30 = 2 * Math.PI * Math.sqrt(0.3 / 9.8); // the period that goes with a 30 cm string
describe('the swing the AR draws', () => {
  it('kinetic plus potential is constant', () => { for (let t = 0; t < 3; t += 0.13) { const s = swingAt(t, 0.25, T30, 0.3); expect(s.ke + s.pe).toBeCloseTo(1, 1); } });
  it('all potential at the turning points, all kinetic at the bottom', () => { expect(swingAt(0, 0.25, T30, 0.3).pe).toBeCloseTo(1, 6); expect(swingAt(T30 / 4, 0.25, T30, 0.3).ke).toBeCloseTo(1, 1); });
  it('picks the swinging axis', () => { const w = Array.from({ length: 50 }, (_, i) => ({ beta: 1, gamma: 30 * Math.sin(i / 4), alpha: 0.5 })); expect(dominantAxis(w)).toBe('gamma'); });
});
