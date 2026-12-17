import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { orientationQuat, placeBench } from './anchor';

describe('orientation and bench placement', () => {
  const fwd = (q: THREE.Quaternion) => new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  it('a phone held upright and facing north looks level and forward', () => {
    const f = fwd(orientationQuat(new THREE.Quaternion(), 0, 90, 0)); expect(f.y).toBeCloseTo(0, 5); expect(f.z).toBeCloseTo(-1, 5);
  });
  it('a phone laid flat, screen up, looks straight down; tilted back 45° looks 45° down', () => {
    expect(fwd(orientationQuat(new THREE.Quaternion(), 0, 0, 0)).y).toBeCloseTo(-1, 5);
    expect(fwd(orientationQuat(new THREE.Quaternion(), 0, 45, 0)).y).toBeCloseTo(-Math.SQRT1_2, 5);
  });
  it('turning the phone (alpha) turns the view about the vertical, keeping its height', () => {
    const a = fwd(orientationQuat(new THREE.Quaternion(), 0, 60, 0)), b = fwd(orientationQuat(new THREE.Quaternion(), 90, 60, 0));
    expect(a.y).toBeCloseTo(b.y, 5); expect(a.dot(b)).toBeLessThan(0.6);
  });
  it('the bench is placed about half a metre away, below the eye, on the line of sight', () => {
    const f = new THREE.Vector3(0, -0.7, -0.7).normalize(), p = placeBench(f, 0.5);
    expect(Math.hypot(p.x, p.y, p.z)).toBeGreaterThan(0.4); expect(Math.hypot(p.x, p.y, p.z)).toBeLessThan(0.6);
    expect(p.y).toBeLessThan(-0.15); expect(p.z).toBeLessThan(0);
  });
  it('looking level still puts the table below the eye, not at eye height', () => { const p = placeBench(new THREE.Vector3(0, 0, -1), 0.5); expect(p.y).toBeLessThanOrEqual(-0.18); expect(p.z).toBeLessThan(-0.4); });
  it('looking straight down keeps the table within reach', () => { const p = placeBench(new THREE.Vector3(0, -1, 0), 0.5); expect(p.y).toBeGreaterThanOrEqual(-0.45); expect(Math.hypot(p.x, p.z)).toBeGreaterThan(0.1); });
});
