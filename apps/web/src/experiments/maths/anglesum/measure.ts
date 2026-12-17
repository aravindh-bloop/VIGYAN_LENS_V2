// Triangle Angle Sum: the angles of a drawn triangle from how far a phone, lying flat on the table, is turned.
//
// The student lays the phone along side 1 and taps Lock, turns it to lie along side 2 (Lock), side 3 (Lock), and back to
// side 1 (Lock). The gyroscope's turning rate about the vertical (DeviceMotionEvent alpha, deg/s) is integrated between the
// locks: the turns are the EXTERIOR angles (they add up to 360°), and each interior angle is 180° − its exterior angle
// (they add up to 180°).
//
// Drift guard: a gyroscope reads a little even when still (bias), and integrating it makes the angle creep. So (1) the bias
// is measured with the phone still at the start, (2) it is subtracted, (3) whenever the phone is still for a moment the bias
// is re-learned, and (4) tiny rates (under 0.6 deg/s from the bias) are not integrated at all.
import { mean, stdev } from '../../../dsp/signal';

export const STILL_DEG_S = 1.2, DEAD_DEG_S = 0.6, STILL_HOLD_S = 0.4;
export function estimateBias(rates: number[]): { bias: number; noise: number } { return { bias: mean(rates), noise: stdev(rates) }; }

export class YawTracker {
  private last = -1; private still = 0; angle = 0;
  constructor(public bias: number) {}
  /** Feed one reading: time in ms, rotation rate in deg/s. */
  push(t: number, rate: number) {
    if (this.last < 0) { this.last = t; return; }
    const dt = Math.min(0.1, (t - this.last) / 1000); this.last = t;
    const r = rate - this.bias;
    if (Math.abs(r) < STILL_DEG_S) { this.still += dt; if (this.still >= STILL_HOLD_S) this.bias += r * 0.04; } else this.still = 0;
    if (Math.abs(rate - this.bias) >= DEAD_DEG_S) this.angle += (rate - this.bias) * dt;
  }
  /** The turn since the last lock (deg, signed), and start the next one from zero. */
  lock(): number { const a = this.angle; this.angle = 0; return a; }
}

export type TriangleResult = { exterior: number[]; interior: number[]; interiorSum: number; exteriorSum: number; sumErr: number; sameWay: boolean };
/** From the three signed turns between the four locks. */
export function triangleFromTurns(turns: number[]): TriangleResult {
  const sign = Math.sign(turns.reduce((s, t) => s + t, 0)) || 1, ext = turns.map((t) => t * sign), sameWay = ext.every((e) => e > 0);
  const interior = ext.map((e) => 180 - e), exteriorSum = ext.reduce((s, e) => s + e, 0);
  return { exterior: ext, interior, interiorSum: interior.reduce((s, a) => s + a, 0), exteriorSum, sumErr: Math.abs(exteriorSum - 360), sameWay };
}

/** Vertices of a triangle with the given interior angles (deg), base length `base`, drawn with the first angle at the left. */
export function trianglePoints(angles: number[], base = 3): { x: number; y: number }[] {
  const [A, B, C] = angles.map((a) => (a * Math.PI) / 180) as [number, number, number], b = (base * Math.sin(B)) / Math.sin(C); // side from A to the top vertex
  return [{ x: 0, y: 0 }, { x: base, y: 0 }, { x: b * Math.cos(A), y: b * Math.sin(A) }];
}
