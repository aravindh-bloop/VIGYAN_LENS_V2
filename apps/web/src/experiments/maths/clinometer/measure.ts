// Clinometer: the height of something tall from an angle and a distance.
//
// The phone is held like a ruler, flat, and sighted along its top edge at the top of the object. The accelerometer
// reads gravity in the phone's own axes; the top edge (the phone's y axis) is raised above the horizon by
//     θ = atan2(a_y, √(a_x² + a_z²))
// which is 0 when the phone lies flat and level and 90° when it points straight up. The right triangle has the
// distance d on the ground and the height h above eye level, tan θ = h / d, so the object's height is
//     H = d · tan θ + eye height.
import { mean, stdev } from '../../../dsp/signal';

export type Acc = { x: number; y: number; z: number };
export const DEG = Math.PI / 180;

export const pitchDeg = (a: Acc) => Math.atan2(a.y, Math.hypot(a.x, a.z)) / DEG;
export const heightFrom = (distance: number, angleDeg: number, eye: number) => distance * Math.tan(angleDeg * DEG) + eye;
/** Height error caused by an angle error of dθ degrees (the main uncertainty of the method). */
export const heightError = (distance: number, angleDeg: number, dTheta = 1) => Math.abs(distance * (Math.tan((angleDeg + dTheta) * DEG) - Math.tan((angleDeg - dTheta) * DEG))) / 2;

/** The steadiest recent angle: mean of the last readings and their spread. */
export function settle(angles: number[]): { angle: number; spread: number } { return { angle: mean(angles), spread: angles.length > 1 ? stdev(angles) : 99 }; }

/** Consistency of several heights found from different distances (spread as a share of the mean). */
export function consistency(heights: number[]): { mean: number; spreadPct: number } { const m = mean(heights); return { mean: m, spreadPct: heights.length > 1 ? (stdev(heights) / m) * 100 : 0 }; }
