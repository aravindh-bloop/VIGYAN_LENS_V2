// Fizz Rate Lab in AR: a beaker whose bubbles are spawned at the rate of the measured fizz, CO2 puffs rising out of
// it, the fizz curve of each trial, and bars comparing the trials.
import * as THREE from 'three';
import type { ArScene, Kit, SceneInput } from '../../../ar/kit/scene';
import { NEON, neon } from '../../../ar/kit/theme';
import { Beaker } from '../../../ar/kit/beaker';
import { Particles } from '../../../ar/kit/particles';
import { LivePlot } from '../../../ar/kit/plot';

export class FizzScene implements ArScene {
  private kit!: Kit; private beaker = new Beaker(0.8, 1.9); private bubbles = new Particles(160, '#e8fbff', 0.05); private co2 = new Particles(80, NEON.lime, 0.06);
  private plot!: LivePlot; private bars!: THREE.InstancedMesh; private d = new THREE.Object3D(); private acc = 0; private acc2 = 0; private shown = ''; private was = 0; private barH = new Float32Array(4);
  private box = new THREE.Box3(new THREE.Vector3(-0.7, -0.9, -0.5), new THREE.Vector3(0.7, 0.75, 0.5));

  mount(kit: Kit) {
    this.kit = kit; this.beaker.setLevel(0.55); this.beaker.setColor('#8bd3dd'); kit.scene.add(this.beaker.group);
    this.bubbles.bounds = this.box; this.bubbles.gravity.set(0, 0.5, 0); this.bubbles.drag = 0.4; this.beaker.group.add(this.bubbles.mesh);
    this.co2.gravity.set(0, 0.35, 0); this.co2.drag = 0.2; this.beaker.group.add(this.co2.mesh);
    this.plot = new LivePlot({ w: Math.min(kit.view.w - 0.4, 6), h: 3.4, xLabel: 'time (s)', yLabel: 'fizz (dB)', xMin: 0, xMax: 30, yMin: 0, yMax: 20 });
    kit.scene.add(this.plot.mesh);
    this.bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.3), neon('#ffffff'), 4);
    [NEON.cyan, NEON.amber, NEON.cyan, NEON.amber].forEach((c, i) => this.bars.setColorAt(i, new THREE.Color(c)));
    kit.scene.add(this.bars);
  }
  private layout(p: string) { this.shown = p; this.kit.labels.hideAll(); this.beaker.group.visible = p === 'beaker'; this.plot.mesh.visible = p === 'graph'; this.bars.visible = p === 'bars'; this.beaker.group.position.set(0, 0, 0); }
  update(i: SceneInput, dt: number): boolean {
    if (i.phase !== this.shown) this.layout(i.phase);
    const m = i.measure, L = this.kit.labels, v = this.kit.view;
    if (this.beaker.group.visible) {
      const fizz = m.live.fizz ?? 0;
      if (fizz > 6 && this.was <= 6) for (let k = 0; k < 40; k++) this.bubbles.spawn((Math.random() - 0.5) * 1.1, -0.85, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.6, 0.8 + Math.random() * 0.9, 0, 2.2, 1); // hero moment: it starts with a burst
      this.was = fizz;
      const rate = Math.min(1, fizz / 25) * 90; // bubbles a second
      this.acc += dt * rate; this.acc2 += dt * rate * 0.25;
      while (this.acc >= 1) { this.acc -= 1; this.bubbles.spawn((Math.random() - 0.5) * 1.1, -0.85, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.15, 0.4 + Math.random() * 0.4, 0, 2.4, 0.6 + Math.random() * 0.8); }
      while (this.acc2 >= 1) { this.acc2 -= 1; this.co2.spawn((Math.random() - 0.5) * 0.9, this.beaker.surfaceY, 0, (Math.random() - 0.5) * 0.3, 0.5, 0, 2.5, 1); }
      const a = this.bubbles.step(dt), b = this.co2.step(dt), c = this.beaker.step(dt);
      L.set('f', m.status === 'calibrating' ? 'Quiet, please…' : `fizz ${fizz.toFixed(1)} dB`, { x: 0, y: v.h * 0.42, z: 0 }, fizz > 6 ? 'lime' : 'cyan');
      if (m.live.elapsed !== undefined) L.set('t', `${m.live.elapsed.toFixed(0)} s`, { x: 1.4, y: 0, z: 0 }, 'amber');
      return a || b || c || m.status === 'running' || m.status === 'calibrating';
    }
    if (this.plot.mesh.visible) {
      const ser = m.series ?? {}; const cols = [NEON.cyan, NEON.amber]; let xm = 20, ym = 12;
      this.plot.clear();
      Object.keys(ser).filter((k) => k.startsWith('c')).forEach((k, n) => { const pts = ser[k]!; xm = Math.max(xm, ...pts.map((p) => p.x)); ym = Math.max(ym, ...pts.map((p) => p.y)); this.plot.setSeries(k, { points: pts, color: cols[n % 2]!, line: true }); L.set('l' + n, `${m.trials[n]?.ml ?? '?'} ml`, { x: -v.w * 0.25 + n * 1.6, y: v.h * 0.4, z: 0 }, n ? 'amber' : 'cyan'); });
      this.plot.setRange({ xMax: xm * 1.05, yMax: ym * 1.15 }); this.plot.tick(performance.now()); return false;
    }
    // bars: duration and area of each trial, scaled to the larger
    const t = m.trials.slice(0, 2), dMax = Math.max(1, ...t.map((x) => x.duration!)), aMax = Math.max(1, ...t.map((x) => x.area!));
    const w = Math.min(v.w - 1, 5), bw = 0.55, tops = v.h * 0.22; let moving = false;
    for (let k = 0; k < 4; k++) {
      const trial = t[k >> 1], val = trial ? (k % 2 === 0 ? trial.duration! / dMax : trial.area! / aMax) : 0, target = val * tops * 1.6, d = target - this.barH[k]!;
      if (Math.abs(d) > 0.004) { this.barH[k]! += d * Math.min(1, dt * 7); moving = true; }
      const h = Math.max(0.03, this.barH[k]!), x = -w / 2 + (k >> 1) * (w / 2) + (k % 2) * (bw + 0.1) + w * 0.18;
      this.d.position.set(x, -v.h * 0.28 + h / 2, 0); this.d.scale.set(bw, h, 1); this.d.updateMatrix(); this.bars.setMatrixAt(k, this.d.matrix);
      if (trial) L.set('b' + k, k % 2 === 0 ? `${trial.duration!.toFixed(0)} s` : `${trial.area!.toFixed(0)}`, { x, y: -v.h * 0.28 + h + 0.2, z: 0 }, 'lime');
    }
    this.bars.instanceMatrix.needsUpdate = true; if (this.bars.instanceColor) this.bars.instanceColor.needsUpdate = true;
    L.set('h', 'time lasted  ·  total fizz', { x: 0, y: -v.h * 0.28 - 0.4, z: 0 }, ''); t.forEach((x, n) => L.set('v' + n, `${x.ml} ml`, { x: -w / 2 + n * (w / 2) + w * 0.18 + 0.6, y: -v.h * 0.28 - 0.75, z: 0 }, n ? 'amber' : 'cyan'));
    return moving;
  }
  resize() { this.shown = ''; }
  dispose() { this.plot.dispose(); }
}
