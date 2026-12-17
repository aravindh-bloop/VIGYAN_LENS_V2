// Speed Trap in AR: two glowing gates that flash when something crosses, a speedometer needle, and the
// distance-time graph (the slope of its line is the speed).
import * as THREE from 'three';
import type { ArScene, Kit, SceneInput } from '../../../ar/kit/scene';
import { NEON, glowDot, lineMat } from '../../../ar/kit/theme';
import { AngleArc, makeRing } from '../../../ar/kit/measure';
import { LivePlot } from '../../../ar/kit/plot';

const MAX = 5; // m/s at the end of the dial
export class SpeedScene implements ArScene {
  private kit!: Kit; private gates = new THREE.Group(); private glowA = glowDot(NEON.cyan, 1.2); private glowB = glowDot(NEON.cyan, 1.2);
  private lineA!: THREE.Line; private lineB!: THREE.Line; private dial = new THREE.Group(); private needle!: THREE.Line; private arc = new AngleArc(NEON.cyan, 40);
  private plot!: LivePlot; private flashA = 0; private flashB = 0; private lastFa = -1; private lastFb = -1; private ang = Math.PI * 7 / 6; private shown = '';

  mount(kit: Kit) {
    this.kit = kit;
    const vline = (c: string) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0], 3)); return new THREE.Line(g, lineMat(c)); };
    this.lineA = vline(NEON.cyan); this.lineB = vline(NEON.cyan);
    this.gates.add(this.lineA, this.lineB, this.glowA, this.glowB); kit.scene.add(this.gates);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0], 3));
    this.needle = new THREE.Line(g, lineMat(NEON.coral));
    this.arc.set(Math.PI * 7 / 6, -Math.PI / 6, 1.2);
    this.dial.add(this.arc.line, this.needle, makeRing(0.08, NEON.coral)); kit.scene.add(this.dial);
    this.plot = new LivePlot({ w: Math.min(kit.view.w - 0.4, 6), h: 3.4, xLabel: 'time (s)', yLabel: 'distance (m)', xMin: 0, xMax: 2, yMin: 0, yMax: 2 });
    kit.scene.add(this.plot.mesh);
  }
  private layout(p: string) {
    this.shown = p; this.kit.labels.hideAll();
    const trap = p === 'trap'; this.gates.visible = this.dial.visible = trap; this.plot.mesh.visible = p === 'graph';
    const v = this.kit.view, x = v.w * 0.3, h = v.h * 0.32;
    this.lineA.position.set(-x, v.h * 0.12, 0); this.lineB.position.set(x, v.h * 0.12, 0); this.lineA.scale.y = this.lineB.scale.y = h;
    this.glowA.position.set(-x, v.h * 0.12, 0); this.glowB.position.set(x, v.h * 0.12, 0);
    this.dial.position.set(0, -v.h * 0.18, 0); this.dial.scale.setScalar(Math.min(1.5, v.h * 0.3));
  }
  update(i: SceneInput, dt: number): boolean {
    if (i.phase !== this.shown) this.layout(i.phase);
    const m = i.measure, L = this.kit.labels, v = this.kit.view, last = m.trials[m.trials.length - 1];
    if (this.plot.mesh.visible) {
      const pts = m.trials.slice(-4).map((t) => [{ x: 0, y: 0 }, { x: t.dt!, y: t.distance! }]);
      const cols = [NEON.cyan, NEON.lime, NEON.amber, NEON.magenta];
      this.plot.clear();
      const tmax = Math.max(1, ...pts.map((p) => p[1]!.x)) * 1.15, dmax = Math.max(1, ...pts.map((p) => p[1]!.y)) * 1.15;
      this.plot.setRange({ xMax: tmax, yMax: dmax });
      pts.forEach((p, k) => this.plot.setSeries('t' + k, { points: p, color: cols[k % 4]!, dots: true }));
      this.plot.tick(performance.now());
      if (last) L.set('s', `${last.speed!.toFixed(2)} m/s  (slope of the line)`, { x: 0, y: v.h * 0.42, z: 0 }, 'lime');
      return false;
    }
    // gates flash when the measurer says a gate saw something
    if (m.live.fa !== this.lastFa) { this.lastFa = m.live.fa ?? -1; this.flashA = 1; }
    if (m.live.fb !== this.lastFb) { this.lastFb = m.live.fb ?? -1; this.flashB = 1; }
    this.flashA = Math.max(0, this.flashA - dt * 2.5); this.flashB = Math.max(0, this.flashB - dt * 2.5);
    const live = Math.min(1, (m.live.actA ?? 0) / 40), liveB = Math.min(1, (m.live.actB ?? 0) / 40);
    this.glowA.scale.setScalar(0.6 + 1.6 * Math.max(this.flashA, live)); this.glowB.scale.setScalar(0.6 + 1.6 * Math.max(this.flashB, liveB));
    (this.lineA.material as THREE.LineBasicMaterial).color.set(this.flashA > 0.2 ? NEON.lime : NEON.cyan); (this.lineB.material as THREE.LineBasicMaterial).color.set(this.flashB > 0.2 ? NEON.lime : NEON.cyan);
    const speed = m.live.speed ?? last?.speed ?? 0, target = Math.PI * 7 / 6 - (Math.min(MAX, speed) / MAX) * Math.PI * 4 / 3;
    this.ang += (target - this.ang) * Math.min(1, dt * 7); this.needle.rotation.z = this.ang - Math.PI / 2;
    const gx = v.w * 0.3;
    L.set('a', 'A', { x: -gx, y: v.h * 0.12 + v.h * 0.36, z: 0 }, 'cyan'); L.set('b', 'B', { x: gx, y: v.h * 0.12 + v.h * 0.36, z: 0 }, 'cyan');
    L.set('sp', speed ? `${speed.toFixed(2)} m/s` : '– m/s', { x: 0, y: -v.h * 0.18 - v.h * 0.12, z: 0 }, 'lime');
    L.set('d', `${i.params.distance ?? 2} m`, { x: 0, y: v.h * 0.12, z: 0 }, 'amber');
    if (m.status === 'calibrating') L.set('h', 'Learning the room…', { x: 0, y: v.h * 0.42, z: 0 }, 'amber'); else if (m.status === 'running') L.set('h', 'Ready: roll it across', { x: 0, y: v.h * 0.42, z: 0 }, 'lime'); else L.hide('h');
    return m.status !== 'idle' || this.flashA > 0 || this.flashB > 0 || Math.abs(target - this.ang) > 0.01;
  }
  resize() { this.shown = ''; }
  dispose() { this.plot.dispose(); }
}
