// The period detector on synthetic swinging phones (see simulate.ts): the accuracy the demo needs, and the cases a
// student will hit (a phone held still, a swing that is too wide, too short a recording, a noisy or bumpy signal).
import { describe, expect, it } from 'vitest';
import { analyzeMotion, type PeriodOk } from './period';
import { simulatePendulum } from './simulate';
import { fitLaw, formulaPeriod } from './fit';

const within = (got: number, want: number, pct: number) => Math.abs(got - want) / want <= pct / 100;
const ok = (r: ReturnType<typeof analyzeMotion>): PeriodOk => { if (!r.ok) throw new Error(`expected a period, got ${r.reason}: ${r.message}`); return r; };

describe('period from the gyroscope', () => {
  for (const L of [20, 40, 60]) {
    for (const seed of [1, 2, 3]) {
      it(`L = ${L} cm (seed ${seed}): within ±3% of 2π√(L/g)`, () => {
        const r = ok(analyzeMotion(simulatePendulum({ lengthCm: L, seed })));
        expect(within(r.period_s, formulaPeriod(L), 3)).toBe(true);
        expect(r.source).toBe('gyroscope');
        expect(r.uncertainty_s).toBeGreaterThan(0);
        expect(r.uncertainty_s).toBeLessThan(0.05);
        expect(r.swings).toBeGreaterThanOrEqual(5);
        expect(r.warning).toBeUndefined();
      });
    }
  }
  it('reports the swing amplitude', () => {
    const r = ok(analyzeMotion(simulatePendulum({ lengthCm: 40, amplitudeDeg: 12, tau: 1000 })));
    expect(r.amplitude_deg).toBeGreaterThan(8);
    expect(r.amplitude_deg).toBeLessThan(16);
  });
});

describe('period from the accelerometer alone (no gyroscope)', () => {
  for (const L of [20, 40, 60]) {
    it(`L = ${L} cm: within ±3%`, () => {
      const r = ok(analyzeMotion(simulatePendulum({ lengthCm: L, noGyro: true, amplitudeDeg: 12, seed: 5 })));
      expect(r.source).toBe('accelerometer');
      expect(within(r.period_s, formulaPeriod(L), 3)).toBe(true);
    });
  }
});

describe('g from the fit of T against √L', () => {
  it('three trials (20, 40, 60 cm) give g within ±5% of 9.8', () => {
    const trials = [20, 40, 60].map((L, i) => { const r = ok(analyzeMotion(simulatePendulum({ lengthCm: L, seed: 10 + i }))); return { length_cm: L, period_s: r.period_s, uncertainty_s: r.uncertainty_s }; });
    const fit = fitLaw(trials);
    if (!fit.ok) throw new Error(fit.reason);
    expect(Math.abs(fit.g_estimate - 9.8) / 9.8).toBeLessThan(0.05);
    expect(fit.error_pct).toBeLessThan(5);
    expect(fit.r2).toBeGreaterThan(0.98);
  });
  it('the same with the accelerometer alone', () => {
    const trials = [20, 40, 60].map((L, i) => { const r = ok(analyzeMotion(simulatePendulum({ lengthCm: L, noGyro: true, amplitudeDeg: 12, seed: 20 + i }))); return { length_cm: L, period_s: r.period_s, uncertainty_s: r.uncertainty_s }; });
    const fit = fitLaw(trials);
    if (!fit.ok) throw new Error(fit.reason);
    expect(fit.error_pct).toBeLessThan(5);
  });
  it('exact formula periods give g = 9.8', () => {
    const fit = fitLaw([20, 40, 60].map((L) => ({ length_cm: L, period_s: formulaPeriod(L), uncertainty_s: 0.01 })));
    if (!fit.ok) throw new Error(fit.reason);
    expect(fit.g_estimate).toBeCloseTo(9.8, 6);
    expect(fit.r2).toBeCloseTo(1, 6);
  });
  it('needs two different lengths', () => {
    expect(fitLaw([{ length_cm: 30, period_s: 1.1, uncertainty_s: 0.01 }]).ok).toBe(false);
    expect(fitLaw([{ length_cm: 30, period_s: 1.1, uncertainty_s: 0.01 }, { length_cm: 30, period_s: 1.12, uncertainty_s: 0.01 }]).ok).toBe(false);
  });
});

describe('edge cases', () => {
  it('no swing (phone held still): no-swings', () => {
    const r = analyzeMotion(simulatePendulum({ lengthCm: 40, still: true }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('no-swings');
  });
  it('no swing, accelerometer only: no-swings', () => {
    const r = analyzeMotion(simulatePendulum({ lengthCm: 40, still: true, noGyro: true }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('no-swings');
  });
  it('too wide a swing (35°): measured, with a too-wide warning', () => {
    const r = ok(analyzeMotion(simulatePendulum({ lengthCm: 40, amplitudeDeg: 35, tau: 1000 })));
    expect(r.warning).toBe('too-wide');
    // a wide swing really is slower (T grows by about θ0²/16): still within 3% of the small-angle formula at 35°
    expect(within(r.period_s, formulaPeriod(40), 3)).toBe(true);
  });
  it('a gentle swing (10°) has no warning', () => {
    expect(ok(analyzeMotion(simulatePendulum({ lengthCm: 40, amplitudeDeg: 10 }))).warning).toBeUndefined();
  });
  it('too few swings (a 3 s recording of a 1.55 s pendulum): too-few-swings', () => {
    const r = analyzeMotion(simulatePendulum({ lengthCm: 60, durationS: 3 }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('too-few-swings');
  });
  it('no samples at all: no-sensor', () => {
    const r = analyzeMotion([]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('no-sensor');
  });
  it('a noisy gyroscope (5 deg/s noise): still within ±3%', () => {
    for (const L of [20, 40, 60]) {
      const r = ok(analyzeMotion(simulatePendulum({ lengthCm: L, gyroNoise: 5, seed: 31 })));
      expect(within(r.period_s, formulaPeriod(L), 3)).toBe(true);
    }
  });
  it('bumps (random spikes): still within ±3%', () => {
    const r = ok(analyzeMotion(simulatePendulum({ lengthCm: 40, spikes: 1, seed: 9 })));
    expect(within(r.period_s, formulaPeriod(40), 3)).toBe(true);
  });
  it('the phone twisting on the string (twist bigger than the swing, at another rate): the swing still wins', () => {
    for (const L of [20, 40, 60]) {
      const r = ok(analyzeMotion(simulatePendulum({ lengthCm: L, seed: 41, twist: { dps: 120, periodS: 2.7 } })));
      expect(within(r.period_s, formulaPeriod(L), 3)).toBe(true);
    }
  });
  it('pure noise (nothing periodic): not a period', () => {
    const r = analyzeMotion(simulatePendulum({ lengthCm: 40, still: true, gyroNoise: 12, seed: 4 }));
    expect(r.ok).toBe(false);
  });
});
