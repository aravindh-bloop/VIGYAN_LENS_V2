// Pendulum (engine version): one trial turns recorded motion samples into numbers, and the trials together into the
// law T = 2π√(L/g). The signal processing (twist rejection, period by crossings, uncertainty) is the existing
// physics/period.ts; this file adds what the engine needs around it: the trial record, the energies the AR draws, and the
// pick of the axis to show live.
import { analyzeMotion, type MotionSample, type PeriodFail } from '../../../physics/period';
import { fitLaw, formulaPeriod, G_REF } from '../../../physics/fit';

export type TrialOk = { ok: true; metrics: Record<string, number> };
export type TrialFail = { ok: false; reason: PeriodFail['reason'] | 'too-wide' };

/** Period, uncertainty and swing count for one length. A swing wider than ~20° is refused (T is no longer 2π√(L/g)). */
export function trialFromSamples(samples: MotionSample[], lengthCm: number): TrialOk | TrialFail {
  const r = analyzeMotion(samples);
  if (!r.ok) return { ok: false, reason: r.reason };
  const metrics = { length: lengthCm, period: r.period_s, uncertainty: r.uncertainty_s, swings: r.swings, amplitude: r.amplitude_deg, g: (4 * Math.PI ** 2 * (lengthCm / 100)) / r.period_s ** 2, predicted: formulaPeriod(lengthCm) };
  return { ok: true, metrics };
}

/** The law from the trials: T = k√L, g = 4π²/k² (through the origin). */
export function lawFromTrials(trials: Record<string, number>[]) {
  const f = fitLaw(trials.map((t) => ({ length_cm: t.length!, period_s: t.period!, uncertainty_s: t.uncertainty ?? 0 })));
  return f.ok ? { ok: true as const, k: f.slope, g: f.g_estimate, errorPct: f.error_pct, r2: f.r2 } : { ok: false as const };
}

/** The swing as the AR draws it: angle, angular speed and the energies (as shares of the total), for a pendulum of
 *  length L (m) swinging with amplitude A (rad) and period T (s). KE + PE is constant by construction. */
export function swingAt(t: number, A: number, T: number, L: number, g = G_REF) {
  const w = (2 * Math.PI) / T, th = A * Math.cos(w * t), om = -A * w * Math.sin(w * t);
  const pe = g * L * (1 - Math.cos(th)), ke = 0.5 * L * L * om * om, total = g * L * (1 - Math.cos(A)) || 1e-9;
  return { theta: th, omega: om, ke: ke / total, pe: pe / total };
}

/** Which of the three gyroscope axes is swinging the most in a recent window (the one to draw live). */
export function dominantAxis(window: { beta: number; gamma: number; alpha: number }[]): 'beta' | 'gamma' | 'alpha' {
  const v = (k: 'beta' | 'gamma' | 'alpha') => { const m = window.reduce((s, r) => s + r[k], 0) / window.length; return window.reduce((s, r) => s + (r[k] - m) ** 2, 0); };
  const e = { beta: v('beta'), gamma: v('gamma'), alpha: v('alpha') };
  return e.beta >= e.gamma && e.beta >= e.alpha ? 'beta' : e.gamma >= e.alpha ? 'gamma' : 'alpha';
}
