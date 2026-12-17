// Leaf Lab in AR: a cutaway of a leaf (upper skin, tall palisade cells, loose spongy cells, lower skin with stomata) with
// sunlight arrows, guard cells that open and close, CO₂ drifting in and O₂ out through the stomata; and, after a
// measurement, the green mask of the pixels that were counted as leaf.
import * as THREE from 'three';
import type { ArScene, Kit, SceneInput } from '../../../ar/kit/scene';
import { NEON, neon, glowDot } from '../../../ar/kit/theme';
import { Particles } from '../../../ar/kit/particles';
import { VectorArrow } from '../../../ar/kit/arrow';

const STOMATA = [-1.7, 0, 1.7], W = 5.4;
export class LeafScene implements ArScene {
  private kit!: Kit; private grp = new THREE.Group(); private guards!: THREE.InstancedMesh; private d = new THREE.Object3D(); private t = 0; private shown = '';
  private co2 = new Particles(60, NEON.amber, 0.07); private o2 = new Particles(60, NEON.cyan, 0.07); private arrows: VectorArrow[] = [];
  private maskMesh!: THREE.Mesh; private maskTex: THREE.DataTexture | null = null; private maskKey: unknown = null; private acc = 0;

  mount(kit: Kit) {
    this.kit = kit;
    const slab = (y: number, h: number, c: string, o: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(W, h, 1.6), neon(c, { transparent: true, opacity: o, depthWrite: false })); m.position.y = y; return m; };
    this.grp.add(slab(1.0, 0.16, '#86efac', 0.7), slab(0.2, 1.1, '#15803d', 0.35), slab(-0.7, 0.9, '#4ade80', 0.22), slab(-1.3, 0.16, '#86efac', 0.7));
    // palisade cells: tall capsules; spongy cells: loose spheres (instanced, fixed)
    const pal = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.17, 0.55, 3, 8), neon('#22c55e', { transparent: true, opacity: 0.85 }), 24), spo = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 10, 8), neon('#bbf7d0', { transparent: true, opacity: 0.6 }), 16);
    for (let i = 0; i < 24; i++) { this.d.position.set(-W / 2 + 0.3 + (i % 12) * 0.43, 0.25, i < 12 ? -0.35 : 0.35); this.d.scale.setScalar(1); this.d.updateMatrix(); pal.setMatrixAt(i, this.d.matrix); }
    for (let i = 0; i < 16; i++) { this.d.position.set(-W / 2 + 0.4 + (i % 8) * 0.64 + (i < 8 ? 0 : 0.3), -0.7 + ((i * 37) % 5) * 0.08, i < 8 ? -0.3 : 0.35); this.d.updateMatrix(); spo.setMatrixAt(i, this.d.matrix); }
    this.guards = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 12, 8), neon(NEON.lime), STOMATA.length * 2);
    this.guards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.grp.add(pal, spo, this.guards);
    for (let k = 0; k < 3; k++) { const a = new VectorArrow(NEON.amber, 0.04); a.set(new THREE.Vector3(-1.8 + k * 1.8, 3.3, 0.6), new THREE.Vector3(-1.8 + k * 1.8, 1.4, 0.6)); this.arrows.push(a); this.grp.add(a.group); }
    this.grp.add(glowDot(NEON.amber, 1.4).translateY(3.5));
    this.grp.rotation.x = 0.35; this.grp.rotation.y = -0.3;
    this.co2.drag = 0.1; this.o2.drag = 0.1; this.grp.add(this.co2.mesh, this.o2.mesh);
    kit.scene.add(this.grp);
    this.maskMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true })); kit.scene.add(this.maskMesh);
  }
  private layout(p: string) {
    this.shown = p; this.kit.labels.hideAll(); const v = this.kit.view;
    this.grp.visible = p === 'cutaway'; this.maskMesh.visible = p === 'area' && !!this.maskTex;
    this.grp.scale.setScalar(Math.min(1, (v.w - 0.6) / W, v.h * 0.12)); this.grp.position.y = -0.2;
  }
  update(i: SceneInput, dt: number): boolean {
    if (i.phase !== this.shown) this.layout(i.phase);
    const m = i.measure, L = this.kit.labels, v = this.kit.view, last = m.trials[m.trials.length - 1];
    const ex = m.extra as { mask?: Uint8Array; w?: number; h?: number } | undefined;
    if (ex?.mask && ex.mask !== this.maskKey) {
      this.maskKey = ex.mask; this.maskTex?.dispose();
      const w = ex.w!, h = ex.h!, px = new Uint8Array(w * h * 4);
      for (let k = 0; k < w * h; k++) { px[k * 4] = ex.mask[k] ? 90 : 14; px[k * 4 + 1] = ex.mask[k] ? 240 : 24; px[k * 4 + 2] = ex.mask[k] ? 120 : 40; px[k * 4 + 3] = 255; }
      this.maskTex = new THREE.DataTexture(px, w, h, THREE.RGBAFormat); this.maskTex.flipY = true; this.maskTex.needsUpdate = true;
      (this.maskMesh.material as THREE.MeshBasicMaterial).map = this.maskTex; (this.maskMesh.material as THREE.MeshBasicMaterial).needsUpdate = true;
      const s = Math.min((v.w - 0.6) / (w / h), v.h * 0.62); this.maskMesh.scale.set(s * (w / h), s, 1); this.maskMesh.position.y = -0.1; this.maskMesh.visible = this.shown === 'area';
    }
    if (this.shown === 'area') {
      if (last) { L.set('a', `leaf area ≈ ${last.area!.toFixed(1)} cm²  (± ${last.uncertainty!.toFixed(0)}% from the edge)`, { x: 0, y: v.h * 0.42, z: 0 }, 'lime'); L.set('n', 'approximate: tilt, shadow and a curled leaf add error', { x: 0, y: -v.h * 0.42, z: 0 }, 'amber'); if (i.prediction !== undefined) L.set('g', `you guessed ${i.prediction} cm²`, { x: 0, y: v.h * 0.35, z: 0 }, 'magenta'); }
      else L.set('a', m.hint?.en ?? 'Capture a leaf to see its area', { x: 0, y: 0, z: 0 }, 'amber');
      return false;
    }
    this.t += dt; this.acc += dt;
    // guard cells: two ellipsoids per stoma, the gap between them opens and closes slowly
    const open = 0.5 + 0.5 * Math.sin(this.t * 0.8);
    STOMATA.forEach((x, k) => { for (const s of [-1, 1]) { this.d.position.set(x + s * (0.1 + 0.2 * open), -1.3, 0.1); this.d.scale.set(0.8, 1.4, 0.8); this.d.quaternion.identity(); this.d.updateMatrix(); this.guards.setMatrixAt(k * 2 + (s < 0 ? 0 : 1), this.d.matrix); } });
    this.guards.instanceMatrix.needsUpdate = true;
    if (this.acc > 0.18) { this.acc = 0; const x = STOMATA[(Math.random() * 3) | 0]!;
      if (open > 0.35) { this.co2.spawn(x + (Math.random() - 0.5) * 0.3, -2.0, 0.1, 0, 0.9, 0, 2.2, 1); this.o2.spawn(x + (Math.random() - 0.5) * 0.3, -0.6, 0.1, (Math.random() - 0.5) * 0.2, -0.9, 0, 2.2, 1); } }
    this.co2.step(dt); this.o2.step(dt);
    const s = this.grp.scale.x;
    L.set('sun', 'sunlight', { x: -1.8 * s, y: 3.6 * s - 0.3, z: 0 }, 'amber'); L.set('pal', 'palisade cells', { x: 1.5 * s, y: 0.9 * s - 0.2, z: 0 }, 'lime'); L.set('st', 'stoma', { x: -1.7 * s, y: -1.2 * s - 0.5, z: 0 }, 'lime');
    L.set('c', 'CO₂ in', { x: 0.2 * s, y: -2.3 * s, z: 0 }, 'amber'); L.set('o', 'O₂ out', { x: 2.2 * s, y: -2.3 * s, z: 0 }, 'cyan');
    return true; // the cutaway is always moving
  }
  resize() { this.shown = ''; }
  dispose() { this.maskTex?.dispose(); }
}
