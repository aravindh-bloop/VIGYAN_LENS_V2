// Measuring aids in AR: an angle arc (with its label), a ruler with ticks. Geometry is allocated once; `set` rewrites it.
import * as THREE from 'three';
import { lineMat } from './theme';

/** An arc from angle a0 to a1 (radians, anticlockwise from +x) at radius r, drawn as a line. */
export class AngleArc {
  readonly line: THREE.Line;
  private pos: Float32Array;
  constructor(color: string, private seg = 48) {
    this.pos = new Float32Array((seg + 1) * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.line = new THREE.Line(g, lineMat(color));
    this.line.frustumCulled = false;
  }
  set(a0: number, a1: number, r: number) {
    for (let i = 0; i <= this.seg; i++) {
      const a = a0 + ((a1 - a0) * i) / this.seg;
      this.pos[i * 3] = Math.cos(a) * r; this.pos[i * 3 + 1] = Math.sin(a) * r; this.pos[i * 3 + 2] = 0;
    }
    (this.line.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }
}

/** A ruler along +x from 0 to `length`, with a tick every `step` and longer ticks every `major`. */
export function makeRuler(length: number, step: number, major: number, color: string): THREE.LineSegments {
  const pts: number[] = [0, 0, 0, length, 0, 0];
  for (let v = 0, i = 0; v <= length + 1e-9; v += step, i++) pts.push(v, 0, 0, v, i % major === 0 ? -0.16 : -0.08, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(g, lineMat(color));
}

/** A circle outline in the xy plane (a protractor rim, a ring around a target). */
export function makeRing(r: number, color: string, seg = 64): THREE.LineLoop {
  const pts: number[] = [];
  for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; pts.push(Math.cos(a) * r, Math.sin(a) * r, 0); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineLoop(g, lineMat(color));
}
