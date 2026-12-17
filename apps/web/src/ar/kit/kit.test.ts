import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Particles } from './particles';
import { GlowTrail } from './trail';
import { Beaker } from './beaker';
import { VectorArrow } from './arrow';
import { AngleArc } from './measure';

describe('AR kit', () => {
  it('particles are one instanced mesh, reuse dead slots and never exceed capacity', () => {
    const p = new Particles(10, '#fff');
    expect(p.mesh).toBeInstanceOf(THREE.InstancedMesh);
    for (let i = 0; i < 25; i++) p.spawn(0, 0, 0, 0, 1, 0, 1);
    expect(p.step(0.01)).toBe(true); expect(p.count).toBe(10);
    p.step(2); expect(p.count).toBe(0); // all expired
    for (let i = 0; i < 4; i++) expect(p.spawn(0, 0, 0, 0, 0, 0, 1)).toBe(true); // slots are free again
    expect(p.step(0.01)).toBe(true); expect(p.count).toBe(4);
  });
  it('particles that leave their box are removed', () => {
    const p = new Particles(5, '#fff'); p.bounds = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
    p.spawn(0, 0, 0, 0, 10, 0, 5); p.step(0.5); expect(p.count).toBe(0);
  });
  it('the glow trail keeps a fixed number of points, newest brightest', () => {
    const t = new GlowTrail(5, '#ffffff'); for (let i = 0; i < 12; i++) t.push(i, 0, 0);
    const g = t.line.geometry as THREE.BufferGeometry; expect(g.drawRange.count).toBe(5);
    const pos = g.getAttribute('position').array as Float32Array, col = g.getAttribute('color').array as Float32Array;
    expect(pos[0]).toBe(7); expect(pos[12]).toBe(11); expect(col[12]!).toBeGreaterThan(col[0]!);
    t.clear(); expect(g.drawRange.count).toBe(0);
  });
  it('the beaker eases to its level and then stops asking for frames', () => {
    const b = new Beaker(); b.setLevel(0.9); let frames = 0; while (b.step(1 / 30) && frames < 200) frames++;
    expect(frames).toBeGreaterThan(2); expect(frames).toBeLessThan(120); expect(b.step(1 / 30)).toBe(false);
  });
  it('an arrow points where it is told', () => {
    const a = new VectorArrow('#fff'); a.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(3, 0, 0));
    expect(a.group.visible).toBe(true); a.set(new THREE.Vector3(1, 1, 0), new THREE.Vector3(1, 1, 0)); expect(a.group.visible).toBe(false);
  });
  it('an arc spans the angle it is given', () => {
    const arc = new AngleArc('#fff', 8); arc.set(0, Math.PI / 2, 2);
    const p = arc.line.geometry.getAttribute('position').array as Float32Array;
    expect([p[0], p[1]]).toEqual([2, 0]); expect(p[24]!).toBeCloseTo(0, 5); expect(p[25]!).toBeCloseTo(2, 5);
  });
});
