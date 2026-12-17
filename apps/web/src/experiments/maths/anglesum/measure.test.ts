import { describe, expect, it } from 'vitest';
import { YawTracker, estimateBias, triangleFromTurns, trianglePoints } from './measure';

let seed = 6; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
/** A phone lying on a table: still for `rest` s, then turned by `deg` over `dur` s with a smooth (bell-shaped) rate. Gyro has a bias and noise. */
function gyroSession(turns: number[], o: { bias?: number; noise?: number; rest?: number; dur?: number; fs?: number } = {}) {
  const { bias = 0.8, noise = 0.4, rest = 1.2, dur = 1.4, fs = 50 } = o, out: { t: number; rate: number; lockAfter?: boolean }[] = []; let t = 0;
  const still = (secs: number) => { for (let i = 0; i < secs * fs; i++) { out.push({ t: (t += 1000 / fs), rate: bias + noise * rnd() * 3.4 }); } };
  still(1.5); // calibration
  const events: number[] = []; still(rest); events.push(out.length - 1); // lock 1
  for (const deg of turns) {
    for (let i = 0; i < dur * fs; i++) { const x = (i + 0.5) / (dur * fs), w = Math.sin(Math.PI * x) ** 2; out.push({ t: (t += 1000 / fs), rate: (deg * 2 * w) / dur + bias + noise * rnd() * 3.4 }); } // ∫2 sin² = dur → integrates to deg
    still(rest); events.push(out.length - 1);
  }
  return { out, events };
}
function run(turns: number[], o?: Parameters<typeof gyroSession>[1], guard = true) {
  const { out, events } = gyroSession(turns, o), calib = out.slice(0, 70).map((s) => s.rate), b = estimateBias(calib);
  const tr = new YawTracker(guard ? b.bias : 0), got: number[] = [];
  out.forEach((s, i) => { tr.push(s.t, s.rate); if (events.includes(i)) got.push(tr.lock()); });
  return got.slice(1); // the first lock only starts the first turn
}

type P = { x: number; y: number };
describe('triangle angle sum from the gyroscope', () => {
  it('a 50-60-70 triangle: every interior angle within 3°, the sum within 4° of 180', () => {
    const t = triangleFromTurns(run([130, 120, 110]));
    t.interior.forEach((a, i) => expect(Math.abs(a - [50, 60, 70][i]!)).toBeLessThan(3)); expect(Math.abs(t.interiorSum - 180)).toBeLessThan(4); expect(Math.abs(t.exteriorSum - 360)).toBeLessThan(4);
  });
  it('turning the other way round gives the same triangle', () => { const t = triangleFromTurns(run([-130, -120, -110])); expect(Math.abs(t.interiorSum - 180)).toBeLessThan(4); expect(t.sameWay).toBe(true); });
  it('a bias of 2 deg/s is learned and removed; without the guard the sum drifts far off', () => {
    const o = { bias: 2, noise: 0.4 }; const good = triangleFromTurns(run([130, 120, 110], o)), bad = triangleFromTurns(run([130, 120, 110], o, false));
    expect(Math.abs(good.exteriorSum - 360)).toBeLessThan(5); expect(Math.abs(bad.exteriorSum - 360)).toBeGreaterThan(15);
  });
  it('a noisier gyro (1.5 deg/s) still gives a sum within 6°', () => { const t = triangleFromTurns(run([100, 130, 130], { noise: 1.5 })); expect(Math.abs(t.exteriorSum - 360)).toBeLessThan(6); });
  it('a slow bias drift during the session is followed by the still-time re-learning', () => {
    const { out, events } = gyroSession([130, 120, 110], { bias: 0.5 }); out.forEach((s, i) => (s.rate += (i / out.length) * 1.5)); // the bias creeps up by 1.5 deg/s
    const tr = new YawTracker(estimateBias(out.slice(0, 70).map((s) => s.rate)).bias), got: number[] = []; out.forEach((s, i) => { tr.push(s.t, s.rate); if (events.includes(i)) got.push(tr.lock()); });
    expect(Math.abs(triangleFromTurns(got.slice(1)).exteriorSum - 360)).toBeLessThan(8);
  });
  it('turns that do not close the triangle are flagged by the sum error', () => { expect(triangleFromTurns([130, 120, 60]).sumErr).toBeGreaterThan(40); });
  it('mixed turning directions are flagged', () => { expect(triangleFromTurns([130, -120, 110]).sameWay).toBe(false); });
  it('the drawn triangle has the measured angles', () => {
    const [A, B, C] = trianglePoints([50, 60, 70]) as [P, P, P], ang = (p: P, q: P, r: P) => Math.acos(((q.x - p.x) * (r.x - p.x) + (q.y - p.y) * (r.y - p.y)) / (Math.hypot(q.x - p.x, q.y - p.y) * Math.hypot(r.x - p.x, r.y - p.y))) * 180 / Math.PI;
    expect(ang(A, B, C)).toBeCloseTo(50, 3); expect(ang(B, A, C)).toBeCloseTo(60, 3); expect(ang(C, A, B)).toBeCloseTo(70, 3);
  });
});
