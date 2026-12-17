// Pulse Lab in AR: a procedural heart (an extruded heart outline with a glowing wireframe) that beats at the measured
// rate with a "lub-dub" shape, blood particles pumped out (red) and returning (blue), the live pulse wave, and a graph
// of the trials (rest against after exercise).
import * as THREE from 'three';
import type { ArScene, Kit, SceneInput } from '../../../ar/kit/scene';
import { NEON, glowDot, neon } from '../../../ar/kit/theme';
import { Particles } from '../../../ar/kit/particles';
import { LivePlot } from '../../../ar/kit/plot';
import { makeRing } from '../../../ar/kit/measure';

const lubdub = (p: number) => Math.exp(-(((p - 0.1) / 0.06) ** 2)) + 0.6 * Math.exp(-(((p - 0.34) / 0.07) ** 2));

function heartShape(): THREE.Shape {
  const s = new THREE.Shape(), k = 0.06;
  for (let i = 0; i <= 64; i++) {
    const t = (i / 64) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3 * k, y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * k;
    i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  return s;
}

export class PulseScene implements ArScene {
  private kit!: Kit; private heart = new THREE.Group();
  private red = new Particles(120, NEON.coral, 0.05); private blue = new Particles(120, NEON.blue, 0.05);
  private wave!: LivePlot; private trials!: LivePlot;
  private ring = makeRing(1, NEON.coral); private ripple = 1; private lastTrace: number[] | undefined; private phase = 0; private bpm = 72; private lastBeat = -1; private shown = '';

  mount(kit: Kit) {
    this.kit = kit;
    const geo = new THREE.ExtrudeGeometry(heartShape(), { depth: 0.5, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 3, curveSegments: 24 });
    geo.center();
    const solid = new THREE.Mesh(geo, neon('#7f1d3a', { transparent: true, opacity: 0.85 }));
    const wire = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: NEON.coral, wireframe: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    wire.scale.setScalar(1.003);
    this.heart.add(solid, wire, glowDot(NEON.coral, 4.2));
    this.heart.position.y = 0.5;
    kit.scene.add(this.heart);
    this.ring.material = new THREE.LineBasicMaterial({ color: NEON.coral, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }); kit.scene.add(this.ring);
    for (const p of [this.red, this.blue]) { p.drag = 0.9; p.mesh.position.copy(this.heart.position); kit.scene.add(p.mesh); }
    const w = Math.min(kit.view.w - 0.4, 6);
    this.wave = new LivePlot({ w, h: 1.5, xLabel: 'time', yLabel: 'pulse', xMin: 0, xMax: 300, yMin: -1, yMax: 1, px: 256 });
    this.wave.mesh.position.y = -1.9;
    this.trials = new LivePlot({ w, h: 3, xLabel: 'trial', yLabel: 'beats per minute', xMin: 0.5, xMax: 4.5, yMin: 40, yMax: 180 });
    kit.scene.add(this.wave.mesh, this.trials.mesh);
  }

  update(i: SceneInput, dt: number): boolean {
    const m = i.measure, L = this.kit.labels;
    if (i.phase !== this.shown) { this.shown = i.phase; this.heart.visible = i.phase !== 'graph'; this.wave.mesh.visible = i.phase === 'trace'; this.trials.mesh.visible = i.phase === 'graph'; L.hideAll(); this.heart.position.y = i.phase === 'trace' ? 0.9 : 0.4; this.red.mesh.position.copy(this.heart.position); this.blue.mesh.position.copy(this.heart.position); this.wave.mesh.position.y = -1.85; }
    const last = m.trials[m.trials.length - 1]?.bpm;
    const live = m.live.bpm;
    const target = live ?? last;
    if (target && Number.isFinite(target)) this.bpm = target;
    const beating = !!target || i.phase === 'heart';
    let moving = false;
    if (this.heart.visible) {
      if (beating) { this.phase = (this.phase + (dt * this.bpm) / 60) % 1; }
      const s = 1 + 0.13 * lubdub(this.phase);
      this.heart.scale.setScalar(s * Math.min(1, this.kit.view.w / 5.2));
      // each beat pushes blood out
      const b = this.phase < 0.2 ? 1 : 0;
      if (b && this.lastBeat !== 1) { for (let k = 0; k < 10; k++) { const a = 0.4 + Math.random() * 1.2; this.red.spawn(0.3, 0.4, 0, Math.cos(a) * 2.4, Math.sin(a) * 2.4, (Math.random() - 0.5), 2.2, 1); } }
      if (b && this.lastBeat !== 1) { for (let k = 0; k < 8; k++) this.blue.spawn(-2.4 - Math.random() * 0.6, -0.8 + Math.random() * 1.6, 0, 1.6, 0.1 * (Math.random() - 0.5), 0, 2.0, 1); }
      if (b && this.lastBeat !== 1) this.ripple = 0; // hero moment: a ripple leaves the heart with every beat
      this.lastBeat = b;
      moving = beating;
    }
    const a = this.red.step(dt), c = this.blue.step(dt);
    if (this.ripple < 1) { this.ripple = Math.min(1, this.ripple + dt / 0.7); this.ring.position.copy(this.heart.position); this.ring.scale.setScalar((1.3 + 2.4 * this.ripple) * this.heart.scale.x); (this.ring.material as THREE.LineBasicMaterial).opacity = 0.7 * (1 - this.ripple); }
    else if (this.ring.visible && (this.ring.material as THREE.LineBasicMaterial).opacity !== 0) (this.ring.material as THREE.LineBasicMaterial).opacity = 0;
    if (this.wave.mesh.visible && m.trace?.length && m.trace !== this.lastTrace) { // only when a new trace arrived (about once a second), not every frame
      this.lastTrace = m.trace;
      const t = m.trace, mx = Math.max(1e-6, ...t.map(Math.abs));
      this.wave.setSeries('w', { points: t.map((v, k) => ({ x: k, y: v / mx })), color: NEON.coral });
      this.wave.setRange({ xMax: Math.max(300, t.length) });
    }
    if (this.wave.mesh.visible) this.wave.tick(performance.now());
    if (this.trials.mesh.visible) {
      const pts = m.trials.map((t, k) => ({ x: k + 1, y: t.bpm! }));
      this.trials.setSeries('t', { points: pts, color: NEON.coral, dots: true });
      this.trials.tick(performance.now());
      pts.forEach((p, k) => L.set('b' + k, `${k === 0 ? 'rest' : 'trial ' + (k + 1)}: ${p.y.toFixed(0)}`, { x: (p.x - 2.5) * (this.kit.view.w / 5.3), y: 1.7 - (p.y - 40) / 140 * 3.3, z: 0 }, 'coral'));
    }
    if (this.heart.visible) {
      L.set('bpm', target ? `${target.toFixed(0)} bpm` : '– bpm', { x: 0, y: 2.3, z: 0 }, 'coral');
      if (m.status === 'calibrating') L.set('hint', m.hint?.en ?? '', { x: 0, y: -2.5, z: 0 }, 'amber'); else L.hide('hint');
      if (i.phase === 'heart' && i.prediction !== undefined && last) L.set('g', `you guessed ${i.prediction} · measured ${last.toFixed(0)}`, { x: 0, y: -1.2, z: 0 }, 'lime'); else L.hide('g');
    }
    return moving || a || c || this.ripple < 1 || m.status === 'running' || m.status === 'calibrating';
  }
  resize() { this.shown = ''; }
  dispose() { this.wave.dispose(); this.trials.dispose(); }
}
