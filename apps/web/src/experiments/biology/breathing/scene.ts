// Breathing Lab in AR: procedural lungs (two ellipsoids and a windpipe) and a diaphragm that move with the live breathing
// signal, and the breathing wave with its counted breaths.
import * as THREE from 'three';
import type { ArScene, Kit, SceneInput } from '../../../ar/kit/scene';
import { NEON, glowDot, lineMat, neon } from '../../../ar/kit/theme';
import { LivePlot } from '../../../ar/kit/plot';

export class BreathingScene implements ArScene {
  private kit!: Kit; private grp = new THREE.Group(); private left!: THREE.Mesh; private right!: THREE.Mesh; private dia!: THREE.Mesh; private plot!: LivePlot;
  private lastTrace: number[] | undefined; private b = 0; private t = 0; private shown = ''; private lastPhase = '';
  mount(kit: Kit) {
    this.kit = kit;
    const lobe = () => { const g = new THREE.SphereGeometry(1, 20, 14), m = new THREE.Mesh(g, neon('#be185d', { transparent: true, opacity: 0.55 })); m.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: NEON.coral, wireframe: true, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }))); return m; };
    this.left = lobe(); this.right = lobe(); this.left.position.set(-0.75, 0.2, 0); this.right.position.set(0.75, 0.2, 0);
    const trachea = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.3, 10), neon(NEON.white, { transparent: true, opacity: 0.7 })); trachea.position.set(0, 1.35, 0);
    const bronchiL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 8), neon(NEON.white, { transparent: true, opacity: 0.6 })), bronchiR = bronchiL.clone();
    bronchiL.position.set(-0.4, 0.95, 0); bronchiL.rotation.z = 0.7; bronchiR.position.set(0.4, 0.95, 0); bronchiR.rotation.z = -0.7;
    this.dia = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.08, 36, 1), neon(NEON.cyan, { transparent: true, opacity: 0.55 })); this.dia.scale.set(1, 1, 0.45); this.dia.position.set(0, -1.15, 0);
    this.grp.add(this.left, this.right, trachea, bronchiL, bronchiR, this.dia, glowDot(NEON.coral, 4.5));
    kit.scene.add(this.grp);
    this.plot = new LivePlot({ w: Math.min(kit.view.w - 0.4, 6), h: 3.2, xLabel: 'time (s)', yLabel: 'breathing', xMin: 0, xMax: 60, yMin: -1.2, yMax: 1.2 });
    kit.scene.add(this.plot.mesh);
  }
  update(i: SceneInput, dt: number): boolean {
    const m = i.measure, L = this.kit.labels, v = this.kit.view;
    if (i.phase !== this.shown) { this.shown = i.phase; L.hideAll(); this.grp.visible = i.phase === 'lungs'; this.plot.mesh.visible = i.phase === 'graph'; this.grp.scale.setScalar(Math.min(1.1, v.h * 0.15)); this.grp.position.y = -0.2; }
    const last = m.trials[m.trials.length - 1];
    if (this.plot.mesh.visible) {
      if (m.trace !== this.lastTrace) { // rebuild the curve only when a new trace arrived
        this.lastTrace = m.trace; const sig = m.trace ?? [], pts = sig.map((y, k) => ({ x: k / 10, y }));
        this.plot.setRange({ xMax: Math.max(30, pts.length / 10) }); this.plot.setSeries('b', { points: pts, color: NEON.coral });
      }
      this.plot.tick(performance.now());
      if (last) L.set('r', `${last.bpm!.toFixed(0)} breaths a minute · ${last.breaths} counted`, { x: 0, y: v.h * 0.42, z: 0 }, 'lime');
      return false;
    }
    this.t += dt;
    // live breathing (-1..1) while measuring; otherwise a calm demonstration at the measured (or a typical) rate
    const rate = last?.bpm ?? 15;
    const target = m.live.breath !== undefined && m.status === 'running' ? (m.live.breath + 1) / 2 : 0.5 + 0.5 * Math.sin(this.t * 2 * Math.PI * rate / 60 - Math.PI / 2);
    this.b += (target - this.b) * Math.min(1, dt * 10);
    const s = 1 + 0.2 * this.b;
    this.left.scale.set(0.8 * s, 1.3 * s, 0.7 * s); this.right.scale.set(0.8 * s, 1.3 * s, 0.7 * s);
    this.dia.position.y = -1.15 - 0.35 * this.b; this.dia.scale.x = 1 - 0.12 * this.b;
    L.set('lungs', this.b > 0.5 ? 'breathe in' : 'breathe out', { x: 0, y: -v.h * 0.42, z: 0 }, this.b > 0.5 ? 'cyan' : 'coral');
    L.set('n', m.live.bpm ? `${m.live.bpm.toFixed(0)} per min` : m.status === 'running' ? `${(m.live.seconds ?? 0).toFixed(0)} s · ${m.live.breaths ?? 0} breaths` : last ? `${last.bpm!.toFixed(0)} per min` : '', { x: 0, y: v.h * 0.43, z: 0 }, 'lime');
    return true;
  }
  resize() { this.shown = ''; }
  dispose() { this.plot.dispose(); }
}
