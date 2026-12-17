// Particles as ONE InstancedMesh: one draw call for hundreds of bubbles, ions, or blood cells. State lives in typed
// arrays; spawning reuses dead slots; nothing is allocated while it runs.
import * as THREE from 'three';
import { neon } from './theme';

export class Particles {
  readonly mesh: THREE.InstancedMesh;
  private p: Float32Array; private v: Float32Array; private life: Float32Array; private age: Float32Array; private size: Float32Array;
  private alive = 0; private cursor = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private pos = new THREE.Vector3();
  /** forces: constant acceleration (e.g. buoyancy up) and how fast the speed bleeds off */
  gravity = new THREE.Vector3(0, 0, 0); drag = 0;
  /** where a particle is removed at: the box it must stay in (null = no limit) */
  bounds: THREE.Box3 | null = null;
  constructor(readonly capacity: number, color: string, radius = 0.05) {
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(radius, 8, 6), neon(color, { transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.p = new Float32Array(capacity * 3); this.v = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity); this.age = new Float32Array(capacity).fill(1e9); this.size = new Float32Array(capacity);
    this.mesh.count = 0;
  }
  get count() { return this.alive; }
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size = 1): boolean {
    // find a dead slot, starting after the last one used
    for (let k = 0; k < this.capacity; k++) {
      const i = (this.cursor + k) % this.capacity;
      if (this.age[i]! >= this.life[i]!) {
        const j = i * 3;
        this.p[j] = x; this.p[j + 1] = y; this.p[j + 2] = z; this.v[j] = vx; this.v[j + 1] = vy; this.v[j + 2] = vz;
        this.life[i] = life; this.age[i] = 0; this.size[i] = size; this.cursor = i + 1;
        return true;
      }
    }
    return false;
  }
  /** Moves everything on by dt. Returns true while any particle is alive. */
  step(dt: number): boolean {
    let n = 0;
    const damp = Math.max(0, 1 - this.drag * dt);
    for (let i = 0; i < this.capacity; i++) {
      if (this.age[i]! >= this.life[i]!) continue;
      this.age[i]! += dt;
      const j = i * 3;
      this.v[j]! += this.gravity.x * dt; this.v[j + 1]! += this.gravity.y * dt; this.v[j + 2]! += this.gravity.z * dt;
      this.v[j]! *= damp; this.v[j + 1]! *= damp; this.v[j + 2]! *= damp;
      this.p[j]! += this.v[j]! * dt; this.p[j + 1]! += this.v[j + 1]! * dt; this.p[j + 2]! += this.v[j + 2]! * dt;
      this.pos.set(this.p[j]!, this.p[j + 1]!, this.p[j + 2]!);
      if (this.bounds && !this.bounds.containsPoint(this.pos)) { this.age[i] = this.life[i]!; continue; }
      if (this.age[i]! >= this.life[i]!) continue;
      const f = this.age[i]! / this.life[i]!, grow = Math.min(1, f * 6) * (1 - f * f); // pop in, shrink out
      this.s.setScalar(this.size[i]! * grow);
      this.m.compose(this.pos, this.q, this.s);
      this.mesh.setMatrixAt(n++, this.m);
    }
    this.alive = n; this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    return n > 0;
  }
  clear() { this.age.fill(1e9); this.mesh.count = 0; this.alive = 0; }
}
