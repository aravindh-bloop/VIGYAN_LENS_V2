// Rediscovering the law from the trials: T against √L is a straight line through the origin, T = k·√L, and
// T = 2π√(L/g) means k = 2π/√g, so g = 4π²/k². All in code, never by the model.
import type { FitResult, Trial } from '@vigyan/shared';

export const G_REF = 9.8;

/** The period the formula predicts for a length in cm. */
export const formulaPeriod = (lengthCm: number, g = G_REF) => 2 * Math.PI * Math.sqrt(lengthCm / 100 / g);

export function fitLaw(trials: Trial[]): FitResult {
  const pts = trials.filter((t) => t.length_cm > 0 && t.period_s > 0);
  const lengths = new Set(pts.map((t) => Math.round(t.length_cm)));
  if (pts.length < 2 || lengths.size < 2) return { ok: false, reason: 'Measure at least two different lengths to find the law.' };
  const xs = pts.map((t) => Math.sqrt(t.length_cm / 100)); // √L, √m
  const ys = pts.map((t) => t.period_s);
  // least squares through the origin
  const sxy = xs.reduce((s, x, i) => s + x * ys[i]!, 0), sxx = xs.reduce((s, x) => s + x * x, 0);
  const k = sxy / sxx;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const ssRes = ys.reduce((s, y, i) => s + (y - k * xs[i]!) ** 2, 0), ssTot = ys.reduce((s, y) => s + (y - my) ** 2, 0);
  const r2 = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 1;
  const g = (4 * Math.PI * Math.PI) / (k * k);
  return { ok: true, relation: `T = ${k.toFixed(3)} × √L`, slope: k, r2, g_estimate: g, error_pct: (Math.abs(g - G_REF) / G_REF) * 100, trials: pts };
}

/** g from one trial alone: g = 4π²L/T². */
export const gFromTrial = (t: Trial) => (4 * Math.PI * Math.PI * (t.length_cm / 100)) / (t.period_s * t.period_s);
