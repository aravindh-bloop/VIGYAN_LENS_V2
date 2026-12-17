// Magnet Hunt: the maths, free of the browser so it can be tested with simulated field readings.
//
// The Earth's field (25-65 µT) is in every reading. Turning the phone turns that field in the phone's own axes, which
// would look like a magnet. So the STRENGTH used is the change in the field's magnitude, |B| - |B0|, which does not
// change when the phone only turns. The ARROW uses the vector B - B0, which is trustworthy while the phone is kept flat
// and is slid without turning (the hint says so).
import { linFit, mean, stdev } from '../../../dsp/signal';

export type V3 = { x: number; y: number; z: number };
export type Baseline = { b0: V3; mag0: number; noise: number; n: number };

/** The baseline from readings taken with the phone held still, far from any magnet. */
export function baselineOf(samples: V3[]): Baseline {
  const n = samples.length;
  const b0 = { x: mean(samples.map((s) => s.x)), y: mean(samples.map((s) => s.y)), z: mean(samples.map((s) => s.z)) };
  const mags = samples.map((s) => Math.hypot(s.x, s.y, s.z));
  return { b0, mag0: mean(mags), noise: stdev(mags), n };
}
/** True when the calibration readings were steady enough to trust (the phone was not being moved). */
export const steady = (b: Baseline, maxNoiseUt = 1.5) => b.n >= 20 && b.noise <= maxNoiseUt;

export function anomaly(s: V3, b: Baseline): { delta: number; strength: number; vec: V3 } {
  const delta = Math.hypot(s.x, s.y, s.z) - b.mag0;
  return { delta, strength: Math.abs(delta), vec: { x: s.x - b.b0.x, y: s.y - b.b0.y, z: s.z - b.b0.z } };
}

/** Result of one hunt from the strengths seen: the peak, and how far above the noise it stood. */
export function huntResult(strengths: number[], noise: number): { peak_ut: number; noise_ut: number; snr: number; peak_index: number } {
  let peak = 0, at = -1;
  strengths.forEach((v, i) => { if (v > peak) { peak = v; at = i; } });
  const floor = Math.max(noise, 0.3); // never divide by a quiet sensor's near-zero noise
  return { peak_ut: peak, noise_ut: noise, snr: peak / floor, peak_index: at };
}

/** Field against distance: B ∝ d^p. Fits p by a straight line through the logs. A dipole far enough away gives p ≈ -3. */
export function powerLaw(points: { x: number; y: number }[]): { exponent: number; r2: number } | null {
  const pts = points.filter((p) => p.x > 0 && p.y > 0);
  if (pts.length < 3) return null;
  const f = linFit(pts.map((p) => Math.log(p.x)), pts.map((p) => Math.log(p.y)));
  return { exponent: f.b, r2: f.r2 };
}

/** Magnetic field of a point dipole (moment m along +z) at offset r, in µT. mu0/4π = 0.1 µT·m³/A·m² ... here the
 *  moment is given in µT·cm³ so the result is in µT for distances in cm. Used by the demo and the tests. */
export function dipoleField(mz: number, x: number, y: number, z: number): V3 {
  const r2 = x * x + y * y + z * z, r = Math.sqrt(r2), r5 = r2 * r2 * r;
  return { x: (3 * mz * z * x) / r5, y: (3 * mz * z * y) / r5, z: mz * (3 * z * z - r2) / r5 };
}
