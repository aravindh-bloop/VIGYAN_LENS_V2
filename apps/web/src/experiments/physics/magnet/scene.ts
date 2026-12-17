// Magnet Hunt in AR: a glowing arrow for the field's direction, a ring that grows with its strength, a bar-magnet with
// illustrative dipole field lines, and the field-against-distance graph. The field lines are drawn from the dipole
// shape (r = L sin²θ): an illustration, not a measurement.
import * as THREE from 'three';
import type { ArScene, Kit, SceneInput } from '../../../ar/kit/scene';
import { NEON, lineMat, glowDot, neon } from '../../../ar/kit/theme';
import { VectorArrow } from '../../../ar/kit/arrow';
import { LivePlot } from '../../../ar/kit/plot';
import { makeRing } from '../../../ar/kit/measure';
import { powerLaw } from './measure';

export class MagnetScene implements ArScene {
  private kit!: Kit;
  private field = new THREE.Group();
  private hunt = new THREE.Group();
  private arrow = new VectorArrow(NEON.cyan, 0.05);
  private ring = makeRing(1, NEON.cyan);
  private halo = glowDot(NEON.cyan, 1);
  private plot!: LivePlot;
  private from = new THREE.Vector3(); private to = new THREE.Vector3();
  private spin = 0; private shown = ''; private lines: THREE.Line[] = []; private draw = 0;
  private shownRing = 0;

  mount(kit: Kit) {
    this.kit = kit;
    // the bar magnet: N half red, S half blue
    const half = (c: string, x: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.4), neon(c)); m.position.x = x; return m; };
    this.field.add(half(NEON.coral, 0.35), half(NEON.blue, -0.35));
    // dipole field lines: r = L sin²θ for a few L, mirrored; drawn as thin glowing lines
    for (const L of [0.9, 1.4, 2.0, 2.8]) for (const flip of [1, -1]) {
      const pts: number[] = [];
      for (let i = 0; i <= 48; i++) { const th = 0.12 + ((Math.PI - 0.24) * i) / 48, r = L * Math.sin(th) ** 2; pts.push(r * Math.cos(th), flip * r * Math.sin(th), 0); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const ln = new THREE.Line(g, lineMat(NEON.cyan, 0.7)); this.lines.push(ln); this.field.add(ln);
    }
    this.field.add(glowDot(NEON.coral, 0.9).translateX(0.7), glowDot(NEON.blue, 0.9).translateX(-0.7));
    kit.scene.add(this.field);
    this.hunt.add(this.arrow.group, this.ring, this.halo);
    kit.scene.add(this.hunt);
    this.plot = new LivePlot({ w: Math.min(kit.view.w - 0.4, 6), h: 3, xLabel: 'distance (cm)', yLabel: 'field (µT)', xMin: 0, xMax: 10, yMin: 0, yMax: 100 });
    kit.scene.add(this.plot.mesh);
    this.show('field');
  }

  private show(p: string) {
    this.shown = p; this.draw = 0; // hero moment: the field lines draw themselves in
    this.field.visible = p === 'field' || p === 'result';
    this.hunt.visible = p === 'hunt' || p === 'calibrate';
    this.plot.mesh.visible = p === 'graph';
    this.kit.labels.hideAll();
    if (this.field.visible) { this.field.scale.setScalar(Math.min(1, this.kit.view.w / 6.5) * 1.1); this.kit.labels.set('n', 'N', { x: 0.7 * this.field.scale.x + 0.05, y: -0.55, z: 0 }, 'coral'); this.kit.labels.set('s', 'S', { x: -0.7 * this.field.scale.x - 0.05, y: -0.55, z: 0 }, 'cyan'); }
  }

  update(i: SceneInput, dt: number): boolean {
    if (i.phase !== this.shown) this.show(i.phase);
    const m = i.measure, L = this.kit.labels;
    let moving = false;
    if (this.field.visible) { this.draw = Math.min(1, this.draw + dt / 1.6); for (let k = 0; k < this.lines.length; k++) this.lines[k]!.geometry.setDrawRange(0, Math.ceil(49 * Math.min(1, Math.max(0, this.draw * 1.6 - k * 0.075)))); this.spin += dt * 0.5; this.field.rotation.y = Math.sin(this.spin) * 0.5; this.field.rotation.x = Math.sin(this.spin * 0.7) * 0.2; moving = true; }
    if (i.phase === 'calibrate' || i.phase === 'hunt') {
      const s = m.live.strength ?? 0;
      const target = Math.min(2.4, 0.25 + Math.log1p(s) * 0.5);
      this.shownRing += (target - this.shownRing) * Math.min(1, dt * 8);
      this.ring.scale.setScalar(this.shownRing); this.halo.scale.setScalar(this.shownRing * 2.2);
      this.from.set(0, 0, 0); this.to.set((m.live.vx ?? 0), (m.live.vy ?? 0), 0);
      const len = this.to.length(); if (len > 1e-6) this.to.multiplyScalar(Math.min(2.2, 0.35 + Math.log1p(len) * 0.5) / len);
      this.arrow.set(this.from, this.to);
      const col = s > 30 ? NEON.coral : s > 8 ? NEON.amber : NEON.cyan;
      this.arrow.setColor(col);
      if (m.status === 'calibrating') L.set('v', i.measure.hint?.en ?? 'Hold still…', { x: 0, y: -2, z: 0 }, 'amber');
      else L.set('v', `${s.toFixed(1)} µT`, { x: 0, y: -2, z: 0 }, 'cyan');
      if (m.live.peak) L.set('p', `peak ${m.live.peak.toFixed(1)} µT`, { x: 0, y: 2, z: 0 }, 'lime');
      moving = m.status === 'running' || m.status === 'calibrating' || Math.abs(target - this.shownRing) > 0.01;
    }
    if (i.phase === 'result' && m.trials.length) {
      const last = m.trials[m.trials.length - 1]!;
      L.set('r', `${last.peak_ut!.toFixed(1)} µT`, { x: 0, y: 2.1, z: 0 }, 'lime');
    }
    if (i.phase === 'graph') {
      const pts = m.series?.field ?? [];
      const ymax = Math.max(20, ...pts.map((p) => p.y)) * 1.15, xmax = Math.max(8, ...pts.map((p) => p.x)) + 1;
      this.plot.setRange({ xMax: xmax, yMax: ymax });
      this.plot.setSeries('pts', { points: pts, color: NEON.cyan, dots: true });
      const f = powerLaw(pts);
      if (f && pts.length > 2) {
        const x0 = pts[0]!.x, y0 = pts[0]!.y, curve: { x: number; y: number }[] = [];
        for (let k = 0; k <= 30; k++) { const x = x0 + ((xmax - x0) * k) / 30; curve.push({ x, y: y0 * (x / x0) ** f.exponent }); }
        this.plot.setSeries('fit', { points: curve, color: NEON.magenta });
        L.set('e', `B ∝ d^${f.exponent.toFixed(1)}`, { x: 0, y: 2.1, z: 0 }, 'magenta');
      }
      this.plot.mesh.position.y = 0;
      this.plot.tick(performance.now());
    }
    return moving;
  }

  resize() { this.shown = ''; }
  dispose() { this.plot.dispose(); }
}
