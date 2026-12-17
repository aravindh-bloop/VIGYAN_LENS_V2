// Procedural effects, all instanced (one draw call each): the pour stream, ripples and splashes, CO2 bubbles, the milk's
// cloud of soft particles, and the molecules of the zoom. Counts come from the quality budget (governor.ts).
import * as THREE from 'three';
import { glassMaterial, NEON, ringSprite, softSprite } from './materials';
import type { V3 } from './recipes';

const dummy = new THREE.Object3D();
export const GRAVITY = 9.8;

// ---------------------------------------------------------------- droplets: the pour stream and the splashes
export class Droplets {
  readonly mesh: THREE.InstancedMesh; readonly n: number;
  private p: Float32Array; private v: Float32Array; private life: Float32Array; private cursor = 0; private acc = 0; active = 0;
  constructor(n: number) {
    this.n = n; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.life = new Float32Array(n);
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0022, 6, 4), new THREE.MeshBasicMaterial({ color: '#c9f6ff', transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending }), n);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 6;
  }
  /** `rate` droplets per second from `origin` with velocity `v0` (a little spread). */
  emit(origin: THREE.Vector3, v0: THREE.Vector3, rate: number, dt: number, spread = 0.03) {
    this.acc += rate * dt;
    while (this.acc >= 1) { this.acc -= 1; this.spawn(origin, v0, spread, 3); }
  }
  spawn(o: THREE.Vector3, v0: THREE.Vector3, spread: number, life: number) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.n;
    this.p[i * 3] = o.x; this.p[i * 3 + 1] = o.y; this.p[i * 3 + 2] = o.z;
    this.v[i * 3] = v0.x + (Math.random() - 0.5) * spread; this.v[i * 3 + 1] = v0.y + (Math.random() - 0.5) * spread; this.v[i * 3 + 2] = v0.z + (Math.random() - 0.5) * spread;
    this.life[i] = life;
  }
  splash(at: THREE.Vector3, n = 6) { for (let k = 0; k < n; k++) this.spawn(at, dummy.position.set((Math.random() - 0.5) * 0.12, 0.12 + Math.random() * 0.1, (Math.random() - 0.5) * 0.12), 0.02, 0.5); }
  /** Move them; `land(x, y, z, prevY)` says whether a droplet has landed (and where: it may adjust nothing, only report). */
  update(dt: number, landed: (x: number, y: number, z: number) => boolean) {
    let live = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i]! <= 0) continue;
      this.life[i]! -= dt;
      this.v[i * 3 + 1]! -= GRAVITY * dt;
      this.p[i * 3]! += this.v[i * 3]! * dt; this.p[i * 3 + 1]! += this.v[i * 3 + 1]! * dt; this.p[i * 3 + 2]! += this.v[i * 3 + 2]! * dt;
      if (this.v[i * 3 + 1]! < 0 && landed(this.p[i * 3]!, this.p[i * 3 + 1]!, this.p[i * 3 + 2]!)) { this.life[i] = 0; continue; }
      dummy.position.set(this.p[i * 3]!, this.p[i * 3 + 1]!, this.p[i * 3 + 2]!); dummy.scale.setScalar(Math.min(1, this.life[i]! * 4)); dummy.updateMatrix(); this.mesh.setMatrixAt(live++, dummy.matrix);
    }
    this.active = live; this.mesh.count = live; this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}

/** The stream drawn as a glowing ribbon along the ballistic arc, with its flow shown by its width (alpha). */
export class Ribbon {
  readonly line: THREE.Line; private pos = new Float32Array(24 * 3); private mat: THREE.LineBasicMaterial;
  constructor() {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.LineBasicMaterial({ color: NEON.cyan, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.line = new THREE.Line(g, this.mat); this.line.frustumCulled = false; this.line.renderOrder = 6;
  }
  /** Draw the arc from `o` with velocity `v` for `t` seconds. */
  set(o: THREE.Vector3, v: THREE.Vector3, t: number, flow: number) {
    for (let i = 0; i < 24; i++) { const s = (i / 23) * t; this.pos[i * 3] = o.x + v.x * s; this.pos[i * 3 + 1] = o.y + v.y * s - 0.5 * GRAVITY * s * s; this.pos[i * 3 + 2] = o.z + v.z * s; }
    (this.line.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true; this.mat.opacity = Math.min(0.9, flow * 0.05);
  }
  off() { this.mat.opacity = 0; }
  dispose() { this.line.geometry.dispose(); this.mat.dispose(); }
}

/** Expanding rings where the stream lands and where bubbles pop. */
export class Ripples {
  readonly group = new THREE.Group(); private rings: { m: THREE.Mesh; t: number }[] = [];
  constructor(n = 10) {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: ringSprite(), transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending })); m.visible = false; m.renderOrder = 7; this.group.add(m); this.rings.push({ m, t: 1 }); }
  }
  at(p: THREE.Vector3, size = 0.02) { const r = this.rings.find((x) => x.t >= 1) ?? this.rings[0]!; r.t = 0; r.m.visible = true; r.m.position.copy(p); r.m.userData.size = size; }
  update(dt: number) { for (const r of this.rings) { if (r.t >= 1) continue; r.t = Math.min(1, r.t + dt * 1.6); const s = (r.m.userData.size as number) * (0.4 + 2.4 * r.t); r.m.scale.setScalar(s); (r.m.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - r.t); if (r.t >= 1) r.m.visible = false; } }
  dispose() { const g = this.rings[0]?.m.geometry; for (const r of this.rings) (r.m.material as THREE.Material).dispose(); g?.dispose(); }
}

/** An expanding shockwave ring and glow for key moments (lime water turns milky, clears). */
export class Shock {
  readonly mesh: THREE.Mesh; private t = 1;
  constructor() { this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ringSprite(), transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending, color: NEON.lime })); this.mesh.visible = false; this.mesh.renderOrder = 8; }
  fire(at: THREE.Vector3, color = NEON.lime) { this.t = 0; this.mesh.visible = true; this.mesh.position.copy(at); (this.mesh.material as THREE.MeshBasicMaterial).color.set(color); }
  update(dt: number) { if (this.t >= 1) return; this.t = Math.min(1, this.t + dt * 0.9); this.mesh.scale.setScalar(0.03 + 0.34 * this.t); (this.mesh.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - this.t) ** 1.5; if (this.t >= 1) this.mesh.visible = false; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

// ---------------------------------------------------------------- CO2 bubbles: down the straw, then up through the liquid
type Bubble = { mode: 0 | 1 | 2; u: number; x: number; y: number; z: number; vx: number; vz: number; size: number; phase: number };
export class Bubbles {
  readonly mesh: THREE.InstancedMesh; readonly n: number; private b: Bubble[]; private acc = 0; private cursor = 0; active = 0;
  constructor(n: number, fresnel: boolean) {
    this.n = n; this.b = Array.from({ length: n }, () => ({ mode: 0, u: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, size: 0.003, phase: 0 }));
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), glassMaterial({ tint: '#e8fbff', strength: 1.7, fresnel }), n);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 5;
  }
  /** Emit bubbles at `rate` per second, they travel the straw `curve` (world points) in `travelS`, then rise from its end. */
  update(dt: number, t: number, o: { rate: number; curve: THREE.Curve<THREE.Vector3> | null; tip: THREE.Vector3; surfaceY: number; floorY: number; radius: number; pop: (p: THREE.Vector3) => void }) {
    this.acc += o.rate * dt;
    while (this.acc >= 1) { this.acc -= 1; const k = this.cursor; this.cursor = (this.cursor + 1) % this.n; Object.assign(this.b[k]!, { mode: o.curve ? 1 : 2, u: 0, x: o.tip.x, y: o.tip.y, z: o.tip.z, size: 0.0016 + Math.random() * 0.0024, phase: Math.random() * 6.28 }); }
    const p = new THREE.Vector3(); let live = 0;
    for (const b of this.b) {
      if (b.mode === 0) continue;
      if (b.mode === 1 && o.curve) { b.u += dt / 0.55; if (b.u >= 1) { b.mode = 2; b.x = o.tip.x; b.y = o.tip.y; b.z = o.tip.z; b.vx = (Math.random() - 0.5) * 0.012; b.vz = (Math.random() - 0.5) * 0.012; } else o.curve.getPoint(b.u, p); if (b.mode === 1) { b.x = p.x; b.y = p.y; b.z = p.z; } }
      if (b.mode === 2) {
        b.y += (0.05 + b.size * 18) * dt; b.x += (b.vx + Math.sin(t * 7 + b.phase) * 0.006) * dt; b.z += (b.vz + Math.cos(t * 6 + b.phase) * 0.006) * dt;
        const rx = b.x - o.tip.x, rz = b.z - o.tip.z, rr = Math.hypot(rx, rz); if (rr > o.radius * 0.8) { b.x = o.tip.x + (rx / rr) * o.radius * 0.8; b.z = o.tip.z + (rz / rr) * o.radius * 0.8; }
        if (b.y >= o.surfaceY) { b.mode = 0; o.pop(p.set(b.x, o.surfaceY, b.z)); continue; }
      }
      dummy.position.set(b.x, b.y, b.z); dummy.scale.setScalar(b.size * (b.mode === 1 ? 1.3 : 1)); dummy.updateMatrix(); this.mesh.setMatrixAt(live++, dummy.matrix);
    }
    this.active = live; this.mesh.count = live; this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { for (const b of this.b) b.mode = 0; this.mesh.count = 0; }
  setFresnel(on: boolean) { (this.mesh.material as THREE.ShaderMaterial).uniforms.uFresnel!.value = on ? 1 : 0; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}

// ---------------------------------------------------------------- the milk: soft billboards swirling in the liquid
export class Cloud {
  readonly mesh: THREE.InstancedMesh; readonly n: number;
  private base: Float32Array; private ang: Float32Array; private scale: Float32Array; private seed: Float32Array; private visible = 0; private shown = 0;
  constructor(n: number) {
    this.n = n; this.base = new Float32Array(n * 3); this.ang = new Float32Array(n); this.scale = new Float32Array(n); this.seed = new Float32Array(n);
    let s = 12345; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    for (let i = 0; i < n; i++) { this.base[i * 3] = Math.sqrt(rnd()); this.base[i * 3 + 1] = rnd(); this.base[i * 3 + 2] = rnd() * 6.283; this.ang[i] = rnd() * 6.283; this.seed[i] = rnd(); }
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: softSprite(), transparent: true, depthWrite: false, opacity: 0.78, color: '#fbf9f2' }), n);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 4;
  }
  /** `fraction` of the particles shown (follows the CaCO3 present); they live inside the vessel between y0 and `level`, at radius up to r. */
  update(dt: number, t: number, o: { fraction: number; origin: THREE.Vector3; y0: number; level: number; r: number; tip: THREE.Vector3; activity: number; cam: THREE.Quaternion; maxN: number }) {
    const want = Math.round(Math.min(this.n, o.maxN) * o.fraction); this.visible = want;
    let live = 0; const k = 1 - Math.exp(-dt * 4);
    for (let i = 0; i < this.n; i++) {
      const target = i < want ? 1 : 0; this.scale[i]! += (target - this.scale[i]!) * k;
      if (this.scale[i]! < 0.02 && target === 0) continue;
      this.ang[i]! += dt * (0.35 + 0.9 * o.activity) * (0.6 + this.seed[i]! * 0.8);
      const rr = this.base[i * 3]! * o.r * 0.9, th = this.ang[i]!;
      // settle slowly when nothing is bubbling; bubbling stirs them up from the tip
      const settle = (1 - o.activity) * 0.55, yy = (this.base[i * 3 + 1]! * (1 - settle * 0.55 * (0.5 + this.seed[i]! * 0.5)));
      const y = o.origin.y + o.y0 + 0.002 + yy * Math.max(0.0, o.level - o.y0 - 0.004);
      const grow = Math.min(1, this.scale[i]!);
      const px = o.origin.x + Math.cos(th) * rr, pz = o.origin.z + Math.sin(th) * rr;
      dummy.position.set(px + (o.tip.x - px) * (1 - grow) * 0.7, y + (o.tip.y - y) * (1 - grow) * 0.5, pz + (o.tip.z - pz) * (1 - grow) * 0.7);
      dummy.quaternion.copy(o.cam); dummy.scale.setScalar((0.0095 + this.seed[i]! * 0.009) * (0.3 + grow * 0.9)); dummy.updateMatrix(); this.mesh.setMatrixAt(live++, dummy.matrix);
    }
    this.shown = live; this.mesh.count = live; this.mesh.instanceMatrix.needsUpdate = true;
  }
  get count() { return this.shown; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}

// ---------------------------------------------------------------- molecules (the zoom)
const CPK: Record<string, [string, number]> = { Ca: ['#7dff3a', 0.0058], C: ['#9aa6b2', 0.0036], O: ['#ff4d4d', 0.0032], H: ['#ffffff', 0.002], Cad: ['#2de6c4', 0.0058] };
type Role = 'Ca' | 'C' | 'Oa' | 'Ob' | 'Oc' | 'Od' | 'H1' | 'H2';
const ROLES: Role[] = ['Ca', 'C', 'Oa', 'Ob', 'Oc', 'Od', 'H1', 'H2'];
/** Each unit = one formula: Ca²⁺ + CO₂ + 2 OH⁻ → CaCO₃ + H₂O, eight atoms before and after (the atoms are conserved on screen). */
export class Molecules {
  readonly group = new THREE.Group(); readonly mesh: THREE.InstancedMesh; readonly units: number;
  private p: Float32Array; private v: Float32Array; private centre: Float32Array; private seed: Float32Array; private active = 0; private lattice: V3[]; private tPick = 0;
  private col = new THREE.Color();
  constructor(units: number, lattice: V3[]) {
    this.units = units; this.lattice = lattice; const n = units * 8;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.centre = new Float32Array(units * 4 * 3); this.seed = new Float32Array(units * 4);
    let s = 777; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    for (let i = 0; i < units * 4; i++) { this.seed[i] = rnd() * 6.28; this.centre[i * 3] = (rnd() - 0.5) * 0.05; this.centre[i * 3 + 1] = (rnd() - 0.5) * 0.05; this.centre[i * 3 + 2] = (rnd() - 0.5) * 0.05; }
    for (let i = 0; i < n; i++) { this.p[i * 3] = (rnd() - 0.5) * 0.05; this.p[i * 3 + 1] = (rnd() - 0.5) * 0.05; this.p[i * 3 + 2] = (rnd() - 0.5) * 0.05; }
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.1, emissive: '#101820', emissiveIntensity: 0.8 }), n);
    this.mesh.frustumCulled = false; this.group.add(this.mesh); this.group.visible = false;
    const key = new THREE.PointLight('#aef0ff', 0.9, 0.3); key.position.set(0.03, 0.05, 0.06); this.group.add(key);
    // fixed colours and sizes
    for (let u = 0; u < units; u++) ROLES.forEach((r, k) => this.setCol(u * 8 + k, r, false));
  }
  private setCol(i: number, role: Role, dissolved: boolean) { const el = role === 'Ca' ? (dissolved ? 'Cad' : 'Ca') : role === 'C' ? 'C' : role[0] === 'H' ? 'H' : 'O'; this.mesh.setColorAt(i, this.col.set(CPK[el]![0])); }
  /** `formed`: units in the crystal (a float: the last one is half-way); `dissolved`: units that have gone back into solution. */
  update(dt: number, t: number, formed: number, dissolved: number) {
    const a = 0.0105, k = 110, c = 12;
    const roam = (m: number, out: THREE.Vector3) => { const s = this.seed[m]!; return out.set(this.centre[m * 3]! + Math.sin(t * 0.7 + s) * 0.012, this.centre[m * 3 + 1]! + Math.cos(t * 0.9 + s * 1.7) * 0.012, this.centre[m * 3 + 2]! + Math.sin(t * 0.8 + s * 2.3) * 0.012); };
    const tgt = new THREE.Vector3(), cen = new THREE.Vector3(), off = new THREE.Vector3();
    let live = 0;
    for (let u = 0; u < this.units; u++) {
      const inLattice = u < Math.floor(formed) || (u === Math.floor(formed) && formed % 1 > 0.5), gone = u >= this.units - dissolved && !inLattice;
      const site = this.lattice[u % this.lattice.length]!;
      for (let k8 = 0; k8 < 8; k8++) {
        const idx = u * 8 + k8, role = ROLES[k8]!, i3 = idx * 3;
        let molecule = role === 'Ca' ? 0 : role === 'C' || role === 'Oa' || role === 'Ob' ? 1 : role === 'Oc' || role === 'H1' ? 2 : 3;
        // where this atom wants to be
        const ang = t * 0.8 + this.seed[u * 4 + molecule]!;
        if (inLattice && role !== 'Od' && role !== 'H1' && role !== 'H2') {
          // the crystal: Ca at its site, the carbonate (C with three O) beside it
          const cx = site[0], cy = site[1], cz = site[2];
          if (role === 'Ca') tgt.set(cx - a / 2, cy, cz); else if (role === 'C') tgt.set(cx + a / 2, cy, cz);
          else { const th = role === 'Oa' ? 0 : role === 'Ob' ? 2.094 : 4.189; tgt.set(cx + a / 2 + Math.cos(th) * 0.0063, cy, cz + Math.sin(th) * 0.0063); }
        } else {
          roam(u * 4 + molecule, cen);
          // a molecule's atoms keep their shape: offsets in its own little frame, turning slowly
          const lx = role === 'Ca' ? 0 : role === 'C' ? 0 : role === 'Oa' ? -0.0068 : role === 'Ob' ? 0.0068 : role === 'Oc' ? -0.0035 : role === 'H1' ? 0.0035 : role === 'Od' ? -0.0035 : 0.0035;
          const ly = role === 'H1' ? 0.003 : role === 'H2' ? 0.003 : 0;
          // after the reaction the water (Od, H1, H2) joins up as one bent molecule
          const water = inLattice && (role === 'Od' || role === 'H1' || role === 'H2');
          const wx = role === 'Od' ? 0 : role === 'H1' ? -0.0045 : 0.0045, wy = role === 'Od' ? 0 : 0.0035;
          if (water) { roam(u * 4 + 3, cen); off.set(wx, wy, 0); } else off.set(lx, ly, 0);
          off.applyAxisAngle(THREE.Object3D.DEFAULT_UP, ang); tgt.copy(cen).add(off);
        }
        for (let d = 0; d < 3; d++) { const tv = d === 0 ? tgt.x : d === 1 ? tgt.y : tgt.z; this.v[i3 + d]! += ((tv - this.p[i3 + d]!) * k - this.v[i3 + d]! * c) * dt; this.p[i3 + d]! += this.v[i3 + d]! * dt; }
        const el = role === 'Ca' ? 'Ca' : role === 'C' ? 'C' : role[0] === 'H' ? 'H' : 'O', r = CPK[el]![1];
        dummy.position.set(this.p[i3]!, this.p[i3 + 1]!, this.p[i3 + 2]!); dummy.scale.setScalar(r); dummy.updateMatrix(); this.mesh.setMatrixAt(idx, dummy.matrix);
        if (role === 'Ca') this.setCol(idx, 'Ca', gone);
        live++;
      }
    }
    this.active = live; this.mesh.count = this.units * 8; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  get sphereCount() { return this.units * 8; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
