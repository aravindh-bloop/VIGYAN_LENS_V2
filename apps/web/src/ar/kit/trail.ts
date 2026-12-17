// A glowing trail: a ring buffer of points drawn as one line whose tail fades out. One geometry, allocated once.
import * as THREE from 'three';
import { lineMat } from './theme';

export class GlowTrail {
  readonly line: THREE.Line;
  private ring: Float32Array; private pos: Float32Array; private col: Float32Array;
  private n = 0; private head = 0;
  private base = new THREE.Color();
  constructor(private cap: number, color: string) {
    this.ring = new Float32Array(cap * 3); this.pos = new Float32Array(cap * 3); this.col = new Float32Array(cap * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    const m = lineMat('#ffffff'); m.vertexColors = true;
    this.line = new THREE.Line(g, m);
    this.line.frustumCulled = false;
    this.base.set(color);
  }
  push(x: number, y: number, z = 0) {
    const i = this.head * 3;
    this.ring[i] = x; this.ring[i + 1] = y; this.ring[i + 2] = z;
    this.head = (this.head + 1) % this.cap;
    if (this.n < this.cap) this.n++;
    this.rebuild();
  }
  clear() { this.n = 0; this.head = 0; (this.line.geometry as THREE.BufferGeometry).setDrawRange(0, 0); }
  /** Writes the points out oldest-first (tail dark, head bright) into the attribute arrays. The cap is small (~100). */
  private rebuild() {
    const g = this.line.geometry as THREE.BufferGeometry, p = g.getAttribute('position') as THREE.BufferAttribute, c = g.getAttribute('color') as THREE.BufferAttribute;
    const start = (this.head - this.n + this.cap) % this.cap;
    for (let k = 0; k < this.n; k++) {
      const s = ((start + k) % this.cap) * 3, d = k * 3, f = (k + 1) / this.n, a = f * f; // f: 0 = oldest tail, 1 = newest
      this.pos[d] = this.ring[s]!; this.pos[d + 1] = this.ring[s + 1]!; this.pos[d + 2] = this.ring[s + 2]!;
      this.col[d] = this.base.r * a; this.col[d + 1] = this.base.g * a; this.col[d + 2] = this.base.b * a;
    }
    p.needsUpdate = true; c.needsUpdate = true;
    g.setDrawRange(0, this.n);
  }
}
