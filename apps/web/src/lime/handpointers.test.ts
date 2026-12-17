// @vitest-environment node
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HandPointers } from './handpointers';
import type { LM } from './hand';
import type { RawHand } from './handtracker';

function hand(o: { x: number; y: number; size?: number; roll?: number; pinch?: number; mirror?: boolean; label?: string }): RawHand {
  const { x, y, size = 0.2, roll = 0, pinch = 1, mirror = false, label = 'Right' } = o;
  const lm: LM[] = Array.from({ length: 21 }, () => ({ x, y }));
  const put = (i: number, dx: number, dy: number) => { const m = mirror ? -1 : 1, c = Math.cos(roll), s = Math.sin(roll); lm[i] = { x: x + (m * dx * c - dy * s) * size, y: y + (m * dx * s + dy * c) * size, z: 0 }; };
  put(0, 0, 0.5); put(9, 0, -0.5); put(5, -0.3, -0.4); put(17, 0.35, -0.2); put(13, 0.18, -0.3); put(8, -0.25, -1.0); put(4, -0.25 - 0.45 * pinch, -1.0);
  return { label, lm };
}
const toScreen = (x: number, y: number) => ({ x: x * 400, y: y * 800 });
const toBench = (px: number, py: number, depth: number) => new THREE.Vector3((px - 200) / 1000, 0.3 - py / 2000, -0.2 / depth);
const run = (hp: HandPointers, frames: RawHand[][]) => { let out = hp.update(frames[0]!, 0, toScreen, toBench); frames.forEach((f, i) => { out = hp.update(f, i / 18, toScreen, toBench); }); return out; };

describe('hands to pointers', () => {
  it('an open hand is seen, not gripping; a pinch grips; the roll is measured from the grab', () => {
    const hp = new HandPointers();
    let out = run(hp, Array.from({ length: 6 }, () => [hand({ x: 0.5, y: 0.5, pinch: 1 })])); expect(out.pointers[0]!.grip).toBe(false); expect(out.pointers[0]!.seen).toBe(true);
    out = run(hp, Array.from({ length: 6 }, () => [hand({ x: 0.5, y: 0.5, pinch: 0.1 })])); expect(out.pointers[0]!.grip).toBe(true); expect(out.pointers[0]!.roll).toBeCloseTo(0, 3);
    out = run(hp, Array.from({ length: 6 }, () => [hand({ x: 0.5, y: 0.5, pinch: 0.1, roll: -0.8 })])); expect(out.pointers[0]!.roll).toBeCloseTo(0.8, 2);
  });
  it('a left and a right hand are both tracked, with their own state', () => {
    const hp = new HandPointers(), L = (g: number) => hand({ x: 0.3, y: 0.5, pinch: g, label: 'Right' }), R = (g: number) => hand({ x: 0.7, y: 0.5, pinch: g, label: 'Left', mirror: true });
    const out = run(hp, Array.from({ length: 6 }, () => [L(0.1), R(1)]));
    expect(out.pointers.length).toBe(2); expect(out.skeletons.map((s) => s.side).sort()).toEqual(['left', 'right']);
    const grips = Object.fromEntries(out.pointers.map((p) => [p.id, p.grip])); expect(Object.values(grips).filter(Boolean).length).toBe(1);
  });
  it('the same roll reads the same for a mirrored (other) hand', () => {
    const a = new HandPointers(), b = new HandPointers();
    const open = (m: boolean) => Array.from({ length: 6 }, () => [hand({ x: 0.5, y: 0.5, pinch: 0.1, mirror: m })]), rolled = (m: boolean) => Array.from({ length: 6 }, () => [hand({ x: 0.5, y: 0.5, pinch: 0.1, mirror: m, roll: -0.6 })]);
    run(a, open(false)); run(b, open(true));
    expect(run(a, rolled(false)).pointers[0]!.roll).toBeCloseTo(run(b, rolled(true)).pointers[0]!.roll, 2);
  });
  it('a hand that disappears is reported as lost (seen: false) with its last place, so the world can freeze', () => {
    const hp = new HandPointers(); run(hp, Array.from({ length: 5 }, () => [hand({ x: 0.5, y: 0.5, pinch: 0.1 })]));
    const out = hp.update([], 1, toScreen, toBench); expect(out.pointers[0]!.seen).toBe(false); expect(out.pointers[0]!.p.length()).toBeGreaterThan(0);
  });
  it('moving the hand nearer (bigger) brings the point nearer', () => {
    const hp = new HandPointers(); const far = run(hp, Array.from({ length: 8 }, () => [hand({ x: 0.5, y: 0.5, size: 0.1 })])).pointers[0]!.p.z;
    const near = run(hp, Array.from({ length: 30 }, () => [hand({ x: 0.5, y: 0.5, size: 0.2 })])).pointers[0]!.p.z; expect(Math.abs(near)).toBeLessThan(Math.abs(far));
  });
  it('the skeleton has 21 points in screen space', () => { const out = run(new HandPointers(), [[hand({ x: 0.5, y: 0.5 })]]); expect(out.skeletons[0]!.pts.length).toBe(21); expect(out.skeletons[0]!.pts[0]!.x).toBeGreaterThan(0); });
});
