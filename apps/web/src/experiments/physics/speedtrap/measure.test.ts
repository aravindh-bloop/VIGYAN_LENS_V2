import { describe, expect, it } from 'vitest';
import { GATE_A, GATE_B, H, TrapDetector, W } from './measure';

let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
/** A grey scene with a bright block (bw × bh) whose left edge is at x. Noise is the camera's. */
function frame(x: number | null, o: { bw?: number; bh?: number; bg?: number; noise?: number; shift?: number } = {}) {
  const { bw = 8, bh = 22, bg = 70, noise = 1.5, shift = 0 } = o, f = new Float32Array(W * H);
  for (let i = 0; i < f.length; i++) f[i] = bg + shift + rnd() * noise * 2;
  if (x !== null) for (let y = 12; y < 12 + bh; y++) for (let xx = Math.round(x); xx < Math.round(x) + bw; xx++) if (xx >= 0 && xx < W) f[y * W + xx] = 220;
  return f;
}
/** Run a block across at `pxPerS` for a camera at `fps`; returns the detector's crossing. */
function run(distance: number, metersPerS: number, fps: number, o: { jitter?: number; shift?: (i: number) => number } = {}) {
  const det = new TrapDetector(distance), gap = (GATE_B.x0 + GATE_B.x1) / 2 - (GATE_A.x0 + GATE_A.x1) / 2; // px between gate centres
  const pxPerS = (gap / distance) * metersPerS; let out;
  for (let i = 0; i < fps * 1.2; i++) det.push(frame(null), (i * 1000) / fps + 1000); // 1.2 s of calibration
  const t0 = 1000 + 1200 + 200;
  for (let i = 0; i < fps * 8; i++) {
    const t = t0 + (i * 1000) / fps + (o.jitter ?? 0) * rnd(), x = -12 + (pxPerS * (i / fps));
    const r = det.push(frame(x, { shift: o.shift?.(i) ?? 0 }), t);
    if (r?.crossing) { out = r.crossing; break; }
  }
  return { out, det };
}

describe('speed trap', () => {
  for (const fps of [30, 60]) for (const v of [0.8, 1.5, 3]) it(`${v} m/s over 2 m at ${fps} fps: within 6%`, () => {
    const { out } = run(2, v, fps); expect(out).toBeDefined(); expect(Math.abs(out!.speed / v - 1)).toBeLessThan(0.06); expect(out!.direction).toBe(1);
  });
  it('uneven frame timestamps (jitter) still give the right speed, because the frame times are used', () => { const { out } = run(2, 1.5, 30, { jitter: 6 }); expect(Math.abs(out!.speed / 1.5 - 1)).toBeLessThan(0.07); });
  it('right-to-left is a negative direction with the same speed', () => {
    const det = new TrapDetector(2); for (let i = 0; i < 30; i++) det.push(frame(null), 1000 + i * 33.3);
    let c; for (let i = 0; i < 200 && !c; i++) c = det.push(frame(70 - 30 * (i / 30) * 1.2), 2100 + i * 33.3)?.crossing;
    expect(c?.direction).toBe(-1); expect(c!.speed).toBeGreaterThan(0.5);
  });
  it('nothing crossing gives no result', () => { const det = new TrapDetector(2); let c; for (let i = 0; i < 300; i++) c = c ?? det.push(frame(null), i * 33.3)?.crossing; expect(c).toBeUndefined(); });
  it('a lighting change over the whole picture is not a crossing', () => {
    const det = new TrapDetector(2); let c; for (let i = 0; i < 30; i++) det.push(frame(null), i * 33.3);
    for (let i = 0; i < 200; i++) c = c ?? det.push(frame(null, { shift: i % 40 < 20 ? 25 : 0 }), 1000 + i * 33.3)?.crossing; expect(c).toBeUndefined();
  });
  it('an object that only crosses one gate gives no speed', () => {
    const det = new TrapDetector(2); for (let i = 0; i < 30; i++) det.push(frame(null), i * 33.3); let c;
    for (let i = 0; i < 100; i++) c = c ?? det.push(frame(Math.min(-12 + i * 1.2, 20)), 1000 + i * 33.3)?.crossing; expect(c).toBeUndefined();
  });
  it('reports a frame-sized uncertainty, bigger for faster things', () => { const a = run(2, 0.8, 30).out!, b = run(2, 3, 30).out!; expect(b.uncertainty / b.speed).toBeGreaterThan(a.uncertainty / a.speed); });
  it('calibration measures the room: a noisy picture raises the threshold', () => {
    const quiet = new TrapDetector(2), noisy = new TrapDetector(2);
    for (let i = 0; i < 30; i++) { quiet.push(frame(null, { noise: 1 }), i * 33); noisy.push(frame(null, { noise: 8 }), i * 33); }
    expect(noisy.noise).toBeGreaterThan(quiet.noise * 2);
  });
});
