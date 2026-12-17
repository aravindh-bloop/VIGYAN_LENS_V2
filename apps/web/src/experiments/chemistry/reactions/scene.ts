// Reaction Builder in AR: atoms as ONE instanced sphere mesh in CPK colours, bonds as ONE instanced cylinder mesh. The
// reactants move to the products by a smooth arc, bonds shrink away and grow back, and a counter compares the atoms on
// the two sides (computed in code from the molecules).
import * as THREE from 'three';
import type { ArScene, Kit, SceneInput } from '../../../ar/kit/scene';
import { NEON, neon } from '../../../ar/kit/theme';
import { CPK, REACTIONS, countAtoms, formatCounts, layoutSide, pairAtoms, balanced, type Layout } from './reactions';

const MAX_ATOMS = 12, MAX_BONDS = 24;
const ease = (t: number) => t * t * (3 - 2 * t);
const UP = new THREE.Vector3(0, 1, 0);

export class ReactionScene implements ArScene {
  private kit!: Kit; private grp = new THREE.Group(); private atoms!: THREE.InstancedMesh; private bonds!: THREE.InstancedMesh;
  private idx = -1; private from!: Layout; private to!: Layout; private map: number[] = []; private p = 0; private target = 0; private spinX = 0.25; private spinY = 0; private drag: { x: number; y: number } | null = null;
  private pos = Array.from({ length: MAX_ATOMS }, () => new THREE.Vector3()); private inv = new Array<number>(MAX_ATOMS); private d = new THREE.Object3D(); private v1 = new THREE.Vector3(); private v2 = new THREE.Vector3(); private col = new THREE.Color(); private q = new THREE.Quaternion(); private dirty = true; private pulse = 0;

  mount(kit: Kit) {
    this.kit = kit;
    this.atoms = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), neon('#ffffff'), MAX_ATOMS);
    this.bonds = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1), neon('#9fb3d1', { transparent: true, opacity: 0.9 }), MAX_BONDS);
    this.atoms.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.bonds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.atoms.frustumCulled = this.bonds.frustumCulled = false;
    this.grp.add(this.atoms, this.bonds); kit.scene.add(this.grp);
    kit.onPointer((pt, kind) => { if (kind === 'down' && pt) this.drag = { x: pt.x, y: pt.y }; else if (kind === 'move' && pt && this.drag) { this.spinY += (pt.x - this.drag.x) * 0.9; this.spinX -= (pt.y - this.drag.y) * 0.9; this.drag = { x: pt.x, y: pt.y }; this.dirty = true; } else this.drag = null; });
  }
  private load(k: number) {
    const r = REACTIONS[k]!; this.idx = k; this.from = layoutSide(r.reactants); this.to = layoutSide(r.products); this.map = pairAtoms(this.from, this.to); this.p = 0; this.target = 0;
    for (let i = 0; i < this.from.atoms.length; i++) this.atoms.setColorAt(i, this.col.set(CPK[this.from.atoms[i]!.el].color));
    if (this.atoms.instanceColor) this.atoms.instanceColor.needsUpdate = true;
    this.atoms.count = this.from.atoms.length; this.dirty = true;
    const w = this.kit.view.w, span = Math.max(this.from.atoms.length ? 3.9 * Math.max(r.reactants.reduce((s, x) => s + x.n, 0), r.products.reduce((s, x) => s + x.n, 0)) : 4, 4);
    this.grp.scale.setScalar(Math.min(1.1, (w - 0.8) / span, this.kit.view.h * 0.2));
  }
  update(i: SceneInput, dt: number): boolean {
    const k = Math.max(0, Math.min(REACTIONS.length - 1, Math.round(i.params.reaction ?? 1) - 1));
    if (k !== this.idx) { this.load(k); this.kit.labels.hideAll(); }
    const m = i.measure, L = this.kit.labels, v = this.kit.view, r = REACTIONS[k]!;
    this.target = m.live.react ? 1 : 0;
    const gx = m.live.rx ?? 0, gy = m.live.ry ?? 0; // the gyroscope's turning, integrated by the measurer
    let moving = Math.abs(this.target - this.p) > 0.002;
    if (moving) { this.p += Math.sign(this.target - this.p) * Math.min(Math.abs(this.target - this.p), dt / 2.2); if (Math.abs(this.target - this.p) <= 0.002) { this.p = this.target; this.pulse = 1; } }
    if (this.pulse > 0) { this.pulse = Math.max(0, this.pulse - dt * 1.6); moving = true; }
    this.grp.rotation.set(this.spinX + gx, this.spinY + gy, 0);
    const e = ease(this.p), n = this.from.atoms.length;
    // atoms: along an arc from the reactant place to the product place
    for (let a = 0; a < n; a++) {
      const A = this.from.atoms[a]!, B = this.to.atoms[this.map[a]!]!, lift = Math.sin(Math.PI * e) * 0.9 * (A.mol % 2 ? 1 : -1);
      this.pos[a]!.set(A.x + (B.x - A.x) * e, A.y + (B.y - A.y) * e + lift, A.z + (B.z - A.z) * e); this.d.position.copy(this.pos[a]!);
      this.d.scale.setScalar(CPK[A.el].radius * (1 + 0.25 * this.pulse)); this.d.quaternion.identity(); this.d.updateMatrix(); this.atoms.setMatrixAt(a, this.d.matrix);
    }
    this.atoms.instanceMatrix.needsUpdate = true;
    // bonds: the old ones fade away in the first half, the new ones grow in the second half
    let nb = 0;
    const put = (L2: Layout, atomOf: (idx: number) => THREE.Vector3, strength: number) => {
      if (strength <= 0.01) return;
      for (const b of L2.bonds) {
        if (nb >= MAX_BONDS) return;
        const pa = atomOf(b.a), pb = atomOf(b.b), len = pa.distanceTo(pb);
        for (let o = 0; o < b.order && nb < MAX_BONDS; o++) {
          const off = (o - (b.order - 1) / 2) * 0.16;
          this.d.position.copy(pa).add(pb).multiplyScalar(0.5); this.d.position.y += off;
          this.q.setFromUnitVectors(UP, this.v2.copy(pb).sub(pa).normalize()); this.d.quaternion.copy(this.q); this.d.scale.set(0.07 * strength, len * strength, 0.07 * strength);
          this.d.updateMatrix(); this.bonds.setMatrixAt(nb++, this.d.matrix);
        }
      }
    };
    this.map.forEach((j, a) => (this.inv[j] = a));
    put(this.from, (a) => this.pos[a]!, Math.max(0, 1 - e * 2));
    put(this.to, (j) => this.pos[this.inv[j]!]!, Math.max(0, e * 2 - 1));
    this.bonds.count = nb; this.bonds.instanceMatrix.needsUpdate = true;
    // labels
    const left = formatCounts(countAtoms(r.reactants)), right = formatCounts(countAtoms(r.products));
    L.set('eq', r.equation, { x: 0, y: v.h * 0.42, z: 0 }, 'cyan');
    L.set('cl', `before ${left}`, { x: -v.w * 0.25, y: -v.h * 0.42, z: 0 }, e < 0.5 ? 'lime' : '');
    L.set('cr', `after ${right}`, { x: v.w * 0.25, y: -v.h * 0.42, z: 0 }, e > 0.5 ? 'lime' : '');
    L.set('ok', balanced(r) ? (e > 0.95 ? '✓ same atoms before and after' : '= same atoms') : '≠', { x: 0, y: -v.h * 0.34, z: 0 }, 'amber');
    const was = this.dirty; this.dirty = false;
    return moving || was || !!this.drag || Math.abs(gx) + Math.abs(gy) > 0;
  }
  resize() { this.idx = -1; }
  dispose() {}
}
