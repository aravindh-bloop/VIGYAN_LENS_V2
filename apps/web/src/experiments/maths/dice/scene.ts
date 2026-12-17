// The dice lab in AR: a die that really tumbles (scripted rotation that slows and settles on the rolled face, no physics
// engine), a bar chart of how often each face came up with the theory line at 1/6, and the law-of-large-numbers curve.
import * as THREE from 'three';
import type { ArScene, Kit, SceneInput } from '../../../ar/kit/scene';
import { NEON, lineMat, neon } from '../../../ar/kit/theme';
import { LivePlot } from '../../../ar/kit/plot';

// face normals: opposite faces add to 7
const NORMAL: Record<number, THREE.Vector3> = { 1: new THREE.Vector3(0, 0, 1), 6: new THREE.Vector3(0, 0, -1), 2: new THREE.Vector3(1, 0, 0), 5: new THREE.Vector3(-1, 0, 0), 3: new THREE.Vector3(0, 1, 0), 4: new THREE.Vector3(0, -1, 0) };
const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
const TUMBLE = 0.9, SETTLE = 0.4;

export class DiceScene implements ArScene {
  private kit!: Kit; private die = new THREE.Group(); private bars!: THREE.InstancedMesh; private theory!: THREE.Line;
  private plot!: LivePlot; private dummy = new THREE.Object3D();
  private q0 = new THREE.Quaternion(); private q1 = new THREE.Quaternion(); private qT = new THREE.Quaternion(); private axis = new THREE.Vector3(0.6, 0.7, 0.3).normalize();
  private t = 99; private face = 1; private lastRollId = -1; private shown = ''; private barH = new Float32Array(6); private barTarget = new Float32Array(6);
  private baseY = -0.4;

  mount(kit: Kit) {
    this.kit = kit;
    this.die.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), neon('#17233d')), new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), lineMat(NEON.cyan)));
    const pip = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075, 16), neon(NEON.white), 21);
    let k = 0;
    for (let f = 1; f <= 6; f++) {
      const n = NORMAL[f]!, q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      for (const [px, py] of PIPS[f]!) { this.dummy.position.set(px * 0.24, py * 0.24, 0.505).applyQuaternion(q); this.dummy.quaternion.copy(q); this.dummy.scale.setScalar(1); this.dummy.updateMatrix(); pip.setMatrixAt(k++, this.dummy.matrix); }
    }
    this.die.add(pip);
    this.die.position.y = 1.5; kit.scene.add(this.die);
    const colors = [NEON.cyan, NEON.blue, NEON.lime, NEON.amber, NEON.magenta, NEON.coral];
    this.bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.2), neon('#ffffff'), 6);
    colors.forEach((c, i) => this.bars.setColorAt(i, new THREE.Color(c)));
    kit.scene.add(this.bars);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0], 3));
    this.theory = new THREE.Line(g, lineMat(NEON.white, 0.9)); kit.scene.add(this.theory);
    const w = Math.min(kit.view.w - 0.4, 6);
    this.plot = new LivePlot({ w, h: 3.2, xLabel: 'rolls', yLabel: 'share of sixes', xMin: 0, xMax: 60, yMin: 0, yMax: 0.5 });
    kit.scene.add(this.plot.mesh);
  }

  private layout(show: string) {
    this.shown = show; this.kit.labels.hideAll();
    const dice = show === 'dice', graph = show === 'graph';
    this.die.visible = dice; this.bars.visible = dice; this.theory.visible = dice; this.plot.mesh.visible = graph;
  }

  update(i: SceneInput, dt: number): boolean {
    if (i.phase !== this.shown) this.layout(i.phase);
    const m = i.measure, L = this.kit.labels, tally = m.series?.freq ?? [];
    const rolls = m.live.rolls ?? 0;
    let moving = false;
    if (this.die.visible) {
      const id = m.live.rollId ?? 0;
      if (id !== this.lastRollId) {
        this.lastRollId = id; this.face = m.live.last ?? 1; this.t = 0;
        this.q0.random(); this.q1.setFromUnitVectors(NORMAL[this.face]!, new THREE.Vector3(0, 0, 1)); // the rolled face turns to the camera
        this.qT.copy(this.q0);
      }
      this.t += dt;
      if (this.t < TUMBLE) { this.qT.setFromAxisAngle(this.axis, (1 - this.t / TUMBLE) * 28 * dt); this.die.quaternion.premultiply(this.qT); this.die.position.y = 1.5 + Math.abs(Math.sin(this.t * 9)) * (1 - this.t / TUMBLE) * 0.9; moving = true; }
      else if (this.t < TUMBLE + SETTLE) { this.die.quaternion.slerp(this.q1, Math.min(1, dt * 12)); this.die.position.y = 1.5; moving = true; }
      else this.die.quaternion.copy(this.q1);
      if (this.lastRollId === -1) this.die.quaternion.copy(this.q1.setFromUnitVectors(NORMAL[1]!, new THREE.Vector3(0, 0, 1)));
      this.die.scale.setScalar(Math.min(1, this.kit.view.w / 5) * 0.95);
      // bars: the share of each face; the scale shows up to 40% so the theory line sits at 16.7%
      const w = Math.min(this.kit.view.w - 1.2, 5.4), bw = w / 6 - 0.12, hMax = 1.9;
      for (let f = 0; f < 6; f++) {
        this.barTarget[f] = (tally[f]?.y ?? 0) / 0.4 * hMax;
        const d = this.barTarget[f]! - this.barH[f]!; if (Math.abs(d) > 0.003) { this.barH[f]! += d * Math.min(1, dt * 8); moving = true; }
        const h = Math.max(0.01, this.barH[f]!);
        this.dummy.position.set(-w / 2 + (f + 0.5) * (w / 6), this.baseY - 1.5 + h / 2, 0); this.dummy.scale.set(bw, h, 1); this.dummy.quaternion.identity(); this.dummy.updateMatrix(); this.bars.setMatrixAt(f, this.dummy.matrix);
        L.set('n' + f, `${f + 1}`, { x: -w / 2 + (f + 0.5) * (w / 6), y: this.baseY - 1.75, z: 0 }, '');
        if (rolls) L.set('c' + f, String(m.series?.counts?.[f]?.y ?? 0), { x: -w / 2 + (f + 0.5) * (w / 6), y: this.baseY - 1.5 + h + 0.18, z: 0 }, 'cyan');
      }
      this.bars.instanceMatrix.needsUpdate = true;
      if (this.bars.instanceColor) this.bars.instanceColor.needsUpdate = true;
      const ty = this.baseY - 1.5 + (1 / 6 / 0.4) * hMax;
      this.theory.scale.x = w; this.theory.position.set(-w / 2, ty, 0.12);
      L.set('th', '1/6', { x: w / 2 + 0.3, y: ty, z: 0 }, 'amber');
      L.set('r', rolls ? `${rolls} rolls · last: ${m.live.last}` : 'Shake or tap Roll', { x: 0, y: this.kit.view.h / 2 - 0.35, z: 0 }, 'lime');
      if (i.phase === 'dice' && i.prediction !== undefined && rolls >= 10) L.set('g', `you guessed ~${[5, 10, 20, 30][i.prediction]} sixes in 60 · got ${((m.series?.freq?.[5]?.y ?? 0) * 60).toFixed(0)} per 60`, { x: 0, y: this.kit.view.h / 2 - 0.7, z: 0 }, 'magenta'); else L.hide('g');
    }
    if (this.plot.mesh.visible) {
      const pts = m.series?.law ?? [];
      this.plot.setRange({ xMax: Math.max(60, pts.length), yMax: 0.5 });
      this.plot.setSeries('law', { points: pts, color: NEON.coral });
      this.plot.setSeries('th', { points: [{ x: 0, y: 1 / 6 }, { x: Math.max(60, pts.length), y: 1 / 6 }], color: NEON.white });
      this.plot.tick(performance.now());
      L.set('lt', pts.length ? `after ${pts.length} rolls: ${(pts[pts.length - 1]!.y).toFixed(3)} (theory 0.167)` : 'Roll first to draw the curve', { x: 0, y: 2.3, z: 0 }, 'lime');
    }
    return moving;
  }
  resize() { this.shown = ''; }
  dispose() { this.plot.dispose(); }
}
