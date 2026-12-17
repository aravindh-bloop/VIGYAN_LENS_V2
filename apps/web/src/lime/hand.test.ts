import { describe, expect, it } from 'vitest';
import { DepthTracker, HandHold, OneEuro, StirDetector, handSize, pinchState, relativeRoll, rollAngle, sideOf, type LM } from './hand';
import { HandGovernor, QualityGovernor, budget } from './governor';

/** A synthetic hand: wrist, knuckles and tips placed from a centre, a size, a roll, and how open the pinch is. */
function hand(o: { x?: number; y?: number; size?: number; roll?: number; pinch?: number; mirror?: boolean } = {}): LM[] {
  const { x = 0.5, y = 0.5, size = 0.2, roll = 0, pinch = 1, mirror = false } = o;
  const lm: LM[] = Array.from({ length: 21 }, () => ({ x, y }));
  const put = (i: number, dx: number, dy: number) => { const m = mirror ? -1 : 1; const c = Math.cos(roll), s = Math.sin(roll); lm[i] = { x: x + (m * dx * c - dy * s) * size, y: y + (m * dx * s + dy * c) * size, z: 0 }; };
  put(0, 0, 0.5); put(9, 0, -0.5); put(5, -0.3, -0.4); put(17, 0.35, -0.2); put(13, 0.18, -0.3);
  put(8, -0.25, -1.0); put(4, -0.25 - 0.45 * pinch, -1.0 + 0.0);
  return lm;
}

describe('roll, size and pinch', () => {
  it('relative roll is what the wrist has turned since the grab, and is the same for a left and a right hand', () => {
    const g = rollAngle(hand()), gm = rollAngle(hand({ mirror: true }));
    for (const turn of [0.3, -0.5, 0.9]) {
      const a = relativeRoll(hand({ roll: turn }), g), b = relativeRoll(hand({ roll: turn, mirror: true }), gm);
      expect(a).toBeCloseTo(-turn, 6); expect(b).toBeCloseTo(a, 6);
    }
    expect(relativeRoll(hand({ roll: 0 }), g)).toBeCloseTo(0, 9);
  });
  it('roll wraps across ±π', () => { expect(Math.abs(relativeRoll(hand({ roll: Math.PI - 0.05 }), rollAngle(hand({ roll: -Math.PI + 0.05 }))))).toBeLessThan(0.11); });
  it('size shrinks with distance', () => { expect(handSize(hand({ size: 0.1 }))).toBeLessThan(handSize(hand({ size: 0.2 }))); });
  it('pinch has hysteresis', () => {
    expect(pinchState(hand({ pinch: 0.1 }), false)).toBe(true);
    expect(pinchState(hand({ pinch: 1 }), false)).toBe(false);
    const mid = hand({ pinch: 0.8 }); // between ON and OFF: keeps whatever it was
    expect(pinchState(mid, true)).toBe(true); expect(pinchState(mid, false)).toBe(false);
  });
  it('the rear camera swaps the labels', () => { expect(sideOf('Left', true)).toBe('right'); expect(sideOf('Right', true)).toBe('left'); expect(sideOf('Left', false)).toBe('left'); });
});

describe('One-Euro filter', () => {
  it('removes jitter on a still point and follows a fast move', () => {
    let seed = 3; const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32 - 0.5);
    const f = new OneEuro(); let raw = 0, sm = 0, last = 0;
    for (let i = 0; i < 200; i++) { const v = 0.5 + r() * 0.02, o = f.filter(v, i / 30); if (i > 30) { raw += Math.abs(v - 0.5); sm += Math.abs(o - 0.5); } last = o; }
    expect(sm).toBeLessThan(raw * 0.6); expect(last).toBeCloseTo(0.5, 1);
    const g = new OneEuro(); let o = 0; for (let i = 0; i < 15; i++) o = g.filter(i * 0.05, i / 30); // a fast sweep: 1.5 units/s
    expect(o).toBeGreaterThan(0.7 * 14 * 0.05);
  });
  it('depth is relative to the first size, filtered and clamped', () => {
    const d = new DepthTracker(); expect(d.update(0.2, 0)).toBeCloseTo(1, 9);
    let v = 1; for (let i = 1; i < 90; i++) v = d.update(0.4, i / 30); expect(v).toBeGreaterThan(1.5); expect(v).toBeLessThanOrEqual(1.8);
    let w = 1; for (let i = 90; i < 240; i++) w = d.update(0.02, i / 30); expect(w).toBeGreaterThanOrEqual(0.55);
  });
});

describe('stirring', () => {
  const circle = (turns: number, secs: number, r = 0.06, n = 40) => Array.from({ length: n }, (_, i) => { const t = (i / (n - 1)) * secs, a = (t / secs) * turns * 2 * Math.PI; return { x: 0.5 + r * Math.cos(a), y: 0.5 + r * Math.sin(a), t }; });
  const run = (pts: { x: number; y: number; t: number }[]) => { const d = new StirDetector(); let o = d.push(pts[0]!, pts[0]!.t); for (const p of pts) o = d.push(p, p.t); return o; };
  it('a circle is stirring, with its rate', () => { const o = run(circle(1.5, 1.0)); expect(o.stirring).toBe(true); expect(o.revPerSec).toBeGreaterThan(1.0); expect(o.cx).toBeCloseTo(0.5, 1); });
  it('either direction counts', () => { expect(run(circle(-1.5, 1.0)).stirring).toBe(true); });
  it('a line, a wave, a tremble and a half circle are not stirring', () => {
    expect(run(Array.from({ length: 40 }, (_, i) => ({ x: 0.2 + i * 0.01, y: 0.5, t: i * 0.025 }))).stirring).toBe(false);
    expect(run(Array.from({ length: 40 }, (_, i) => ({ x: 0.5 + 0.08 * Math.sin(i * 0.5), y: 0.5, t: i * 0.025 }))).stirring).toBe(false);
    expect(run(circle(3, 1.0, 0.002)).stirring).toBe(false);
    expect(run(circle(0.4, 1.0)).stirring).toBe(false);
  });
});

describe('holding and losing the hand', () => {
  it('grabs on a grip, freezes after 300 ms without the hand, resumes when it is back, releases when the hand opens', () => {
    const h = new HandHold();
    expect(h.update(0, true, false)).toBe('free');
    expect(h.update(100, true, true)).toBe('held');
    expect(h.update(300, false, false)).toBe('held');   // 200 ms lost: still held
    expect(h.update(450, false, false)).toBe('frozen'); // 350 ms lost
    expect(h.update(600, true, true)).toBe('held');
    expect(h.update(700, true, false)).toBe('free');
  });
  it('frozen then an open hand releases it', () => { const h = new HandHold(); h.update(0, true, true); h.update(1000, false, false); expect(h.state).toBe('frozen'); expect(h.update(1100, true, false)).toBe('free'); });
});

describe('governors', () => {
  it('hand mode is too slow when the average inference passes 40 ms, or the model failed', () => {
    const g = new HandGovernor(); for (let i = 0; i < 29; i++) g.inference(60); expect(g.tooSlow).toBe(false); g.inference(60); expect(g.tooSlow).toBe(true);
    const h = new HandGovernor(); for (let i = 0; i < 40; i++) h.inference(15); expect(h.tooSlow).toBe(false); h.fail(); expect(h.tooSlow).toBe(true);
  });
  it('quality drops when p95 frame time passes 33 ms, and counts shrink', () => {
    const q = new QualityGovernor(); let dropped = 0; for (let i = 0; i < 200; i++) if (q.frame(20)) dropped++; expect(dropped).toBe(0);
    for (let i = 0; i < 200; i++) if (q.frame(50)) dropped++; expect(dropped).toBeGreaterThan(0); expect(q.level).toBeLessThan(3);
    expect(budget(0).cloud).toBeLessThan(budget(3).cloud); expect(budget(3).cloud).toBe(1500); expect(budget(3).droplets).toBe(300); expect(budget(1).fresnel).toBe(false);
  });
});
