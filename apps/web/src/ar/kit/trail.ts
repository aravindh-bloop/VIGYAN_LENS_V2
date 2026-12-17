// A glowing trail: a ring buffer of points drawn as one line whose tail fades out. One geometry, allocated once.
import * as THREE from 'three';
import { lineMat } from './theme';

export class GlowTrail {
  readonly line: THREE.Line;
  private pos: Float32Array; private col: Float32Array;
  private n = 0; private head = 0;
  private base = new THREE.Color();
  constructor(private cap: number, color: string) {
    this.pos = new Float32Array(cap * 3); this.col = new Float32Array(cap * 3);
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
    this.pos[i] = x; this.pos[i + 1] = y; this.pos[i + 2] = z;
    this.head = (this.head + 1) % this.cap;
    if (this.n < this.cap) this.n++;
    this.rebuild();
  }
  clear() { this.n = 0; this.head = 0; (this.line.geometry as THREE.BufferGeometry).setDrawRange(0, 0); }
  /** Points are kept oldest-first in the draw order by writing them out in order each time (cap is small: ~100). */
  private order = new Float32Array(0);
  private rebuild() {
    const g = this.line.geometry as THREE.BufferGeometry, p = g.getAttribute('position') as THREE.BufferAttribute, c = g.getAttribute('color') as THREE.BufferAttribute;
    if (this.order.length !== this.pos.length) this.order = new Float32Array(this.pos.length);
    const start = (this.head - this.n + this.cap) % this.cap;
    for (let k = 0; k < this.n; k++) {
      const s = ((start + k) % this.cap) * 3, d = k * 3, f = (k + 1) / this.n; // 0 = oldest tail, 1 = newest
      this.order[d] = this.pos[s]!; this.order[d + 1] = this.pos[s + 1]!; this.order[d + 2] = this.pos[s + 2]!;
      const a = f * f;
      this.col[d] = this.base.r * a; this.col[d + 1] = this.base.g * a; this.col[d + 2] = this.base.b * a;
    }
    (p.array as Float32Array).set(this.order.subarray(0, this.n * 3));
    p.needsUpdate = true; c.needsUpdate = true;
    g.setDrawRange(0, this.n);
  }
}
