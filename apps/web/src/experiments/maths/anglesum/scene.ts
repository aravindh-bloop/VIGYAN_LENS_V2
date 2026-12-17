// Triangle Angle Sum in AR: the triangle with the measured angles (an example until the first measurement), an arc at each
// corner that sweeps in as it is revealed, the outside angles, and the running sum written out. While turning, a needle shows the
// live turn since the last lock.
import * as THREE from 'three';
import type { ArScene, Kit, SceneInput } from '../../../ar/kit/scene';
import { NEON, glowDot, lineMat } from '../../../ar/kit/theme';
import { AngleArc } from '../../../ar/kit/measure';
import { trianglePoints } from './measure';

const DEG = Math.PI / 180;
export class AngleSumScene implements ArScene {
  private kit!: Kit; private grp = new THREE.Group(); private tri!: THREE.LineLoop; private arcs = [0, 1, 2].map(() => new AngleArc(NEON.amber, 32)); private exts = [0, 1, 2].map(() => new AngleArc(NEON.magenta, 32));
  private needle!: THREE.Line; private dots = [0, 1, 2].map(() => glowDot(NEON.cyan, 0.5)); private reveal = 0; private tgt: number[] = [50, 60, 70]; private shown = ''; private ang = 0; private pts: { x: number; y: number }[] = [];
  mount(kit: Kit) {
    this.kit = kit;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3).setUsage(THREE.DynamicDrawUsage));
    this.tri = new THREE.LineLoop(g, lineMat(NEON.cyan)); this.tri.frustumCulled = false;
    this.grp.add(this.tri, ...this.arcs.map((a) => a.line), ...this.exts.map((a) => a.line), ...this.dots); kit.scene.add(this.grp);
    const n = new THREE.BufferGeometry(); n.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0], 3)); this.needle = new THREE.Line(n, lineMat(NEON.lime)); this.needle.position.set(0, -this.kit.view.h * 0.36, 0); kit.scene.add(this.needle);
  }
  update(i: SceneInput, dt: number): boolean {
    const m = i.measure, L = this.kit.labels, v = this.kit.view, last = m.trials[m.trials.length - 1];
    if (i.phase !== this.shown) { this.shown = i.phase; L.hideAll(); this.reveal = 0; }
    const a = last ? [last.a1!, last.a2!, last.a3!] : this.tgt, example = !last;
    const p = trianglePoints(a, 3), maxY = Math.max(...p.map((q) => q.y)), s = Math.min((v.w - 1.6) / 4.6, (v.h * 0.55) / Math.max(maxY, 1) , 1.3);
    this.grp.scale.setScalar(s); this.grp.position.set(-1.5 * s - ((Math.max(...p.map((q) => q.x)) - 3) * s) / 2, v.h * 0.1 - (maxY * s) / 2, 0);
    const pos = (this.tri.geometry.getAttribute('position') as THREE.BufferAttribute); p.forEach((q, k) => pos.setXYZ(k, q.x, q.y, 0)); pos.needsUpdate = true;
    this.pts = p;
    this.reveal = Math.min(1, this.reveal + dt / 1.4);
    const r = this.reveal, R = 0.55;
    // interior arcs: at vertex k between the two sides leaving it; the sweep grows with `reveal`
    const dirs = (k: number) => { const P = p[k]!, Q = p[(k + 1) % 3]!, S = p[(k + 2) % 3]!; return [Math.atan2(Q.y - P.y, Q.x - P.x), Math.atan2(S.y - P.y, S.x - P.x)] as const; };
    for (let k = 0; k < 3; k++) {
      const [d1, d2] = dirs(k); let sweep = d2 - d1; while (sweep > Math.PI) sweep -= 2 * Math.PI; while (sweep < -Math.PI) sweep += 2 * Math.PI;
      this.arcs[k]!.line.position.set(p[k]!.x, p[k]!.y, 0); this.arcs[k]!.set(d1, d1 + sweep * r, R);
      // outside angle: from the extension of the incoming side to the next side
      const inDir = Math.atan2(p[k]!.y - p[(k + 2) % 3]!.y, p[k]!.x - p[(k + 2) % 3]!.x), outDir = Math.atan2(p[(k + 1) % 3]!.y - p[k]!.y, p[(k + 1) % 3]!.x - p[k]!.x); let es = outDir - inDir; while (es > Math.PI) es -= 2 * Math.PI; while (es < -Math.PI) es += 2 * Math.PI;
      this.exts[k]!.line.visible = i.phase === 'triangle' && !!last && m.live.showExt === 1; this.exts[k]!.line.position.set(p[k]!.x, p[k]!.y, 0); this.exts[k]!.set(inDir, inDir + es * r, R * 1.5);
      this.dots[k]!.position.set(p[k]!.x, p[k]!.y, 0);
    }
    const sc = this.grp.scale.x, o = this.grp.position;
    const lab = (k: number, text: string) => L.set('a' + k, text, { x: o.x + (p[k]!.x + (p[(k + 1) % 3]!.x + p[(k + 2) % 3]!.x - 2 * p[k]!.x) * 0.16) * sc, y: o.y + (p[k]!.y + (p[(k + 1) % 3]!.y + p[(k + 2) % 3]!.y - 2 * p[k]!.y) * 0.16) * sc, z: 0 }, 'amber');
    for (let k = 0; k < 3; k++) lab(k, `${a[k]!.toFixed(0)}°`);
    L.set('sum', `${a.map((x) => x.toFixed(0)).join(' + ')} = ${a.reduce((x, y) => x + y, 0).toFixed(0)}°${example ? '  (example)' : ''}`, { x: 0, y: v.h * 0.43, z: 0 }, 'lime');
    if (last) L.set('ext', `outside angles ${last.e1!.toFixed(0)} + ${last.e2!.toFixed(0)} + ${last.e3!.toFixed(0)} = ${last.extSum!.toFixed(0)}°`, { x: 0, y: -v.h * 0.12 - 0.2, z: 0 }, 'magenta'); else L.hide('ext');
    // the live needle (turn since the last lock)
    const turn = (m.live.turn ?? 0) * DEG; this.ang += (turn - this.ang) * Math.min(1, dt * 12); this.needle.rotation.z = this.ang; this.needle.scale.setScalar(0.8);
    this.needle.visible = m.status === 'running' || m.status === 'calibrating';
    if (this.needle.visible) { L.set('turn', `turned ${Math.abs(m.live.turn ?? 0).toFixed(0)}°  ·  locks ${m.live.locks ?? 0}/4`, { x: 0, y: -v.h * 0.36 - 0.6, z: 0 }, 'cyan'); if (m.hint) L.set('hint', m.hint.en, { x: 0, y: -v.h * 0.44, z: 0 }, 'amber'); } else { L.hide('turn'); L.hide('hint'); }
    return r < 1 || m.status === 'running' || Math.abs(turn - this.ang) > 0.002;
  }
  resize() { this.shown = ''; }
  dispose() {}
}
