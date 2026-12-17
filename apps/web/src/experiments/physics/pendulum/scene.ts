// The pendulum in AR: a glowing 3D pendulum with a fading trail, live kinetic and potential energy bars, the
// phase-space ellipse (angle against angular speed), the prediction ghost, and the length-against-period graph.
import * as THREE from 'three';
import type { ArScene, Kit, SceneInput } from '../../../ar/kit/scene';
import { NEON, lineMat, glowDot, neon } from '../../../ar/kit/theme';
import { GlowTrail } from '../../../ar/kit/trail';
import { LivePlot } from '../../../ar/kit/plot';
import { makeRing } from '../../../ar/kit/measure';
import { formulaPeriod } from '../../../physics/fit';
import { swingAt } from './measure';

type Bob = { group: THREE.Group; string: THREE.Line; bob: THREE.Mesh; glow: THREE.Sprite };
const GHOST = '#a78bfa';

export class PendulumScene implements ArScene {
  private kit!: Kit; private root = new THREE.Group();
  private real!: Bob; private ghost!: Bob; private trail = new GlowTrail(70, NEON.cyan);
  private ke!: THREE.Mesh; private pe!: THREE.Mesh; private phase = new GlowTrail(90, NEON.magenta); private axes = new THREE.Group();
  private plot!: LivePlot; private t = 0; private shown = ''; 
  private L = 3.2; private px = 0; private ex = 0; private phx = 0;

  private makeBob(color: string, o = 1): Bob {
    const group = new THREE.Group();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, -1, 0], 3));
    const string = new THREE.Line(g, lineMat(color, 0.9 * o));
    const bob = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), neon(color, { transparent: o < 1, opacity: o }));
    const glow = glowDot(color, 1.1 * o);
    group.add(string, bob, glow);
    return { group, string, bob, glow };
  }
  mount(kit: Kit) {
    this.kit = kit;
    this.real = this.makeBob(NEON.cyan); this.ghost = this.makeBob(GHOST, 0.45);
    this.root.add(this.real.group, this.ghost.group, this.trail.line, glowDot(NEON.white, 0.35));
    kit.scene.add(this.root);
    const bar = (c: string) => new THREE.Mesh(new THREE.BoxGeometry(0.4, 1, 0.12), neon(c));
    this.ke = bar(NEON.lime); this.pe = bar(NEON.amber); kit.scene.add(this.ke, this.pe);
    // phase space: axes and the trail of (angle, angular speed)
    this.axes.add(makeRing(0.95, '#1f3354'));
    const ax = new THREE.BufferGeometry(); ax.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 0, -1, 0, 0, 1, 0], 3));
    this.axes.add(new THREE.LineSegments(ax, lineMat('#2a4570')), this.phase.line);
    kit.scene.add(this.axes);
    const w = Math.min(kit.view.w - 0.4, 6.4);
    this.plot = new LivePlot({ w, h: 3.4, xLabel: 'length (cm)', yLabel: 'period (s)', xMin: 0, xMax: 100, yMin: 0, yMax: 2.2 });
    kit.scene.add(this.plot.mesh);
  }
  private layout(p: string) {
    this.shown = p; this.kit.labels.hideAll();
    const g = p === 'graph';
    this.root.visible = !g; this.ke.visible = this.pe.visible = this.axes.visible = !g; this.plot.mesh.visible = g;
    this.ghost.group.visible = p === 'swing';
    if (!g) {
      const v = this.kit.view, wide = v.w > 5.5;
      this.px = wide ? -v.w * 0.26 : -v.w * 0.14; this.ex = wide ? v.w * 0.08 : v.w * 0.16; this.phx = wide ? v.w * 0.33 : v.w * 0.36;
      this.L = Math.min(3.3, v.h * 0.55);
      this.root.position.set(this.px, v.h * 0.4, 0);
      this.ke.position.x = this.ex - 0.4; this.pe.position.x = this.ex + 0.4;
      this.axes.position.set(this.phx, v.h * 0.18, 0); this.axes.scale.setScalar(Math.min(1.1, v.w * 0.1));
      this.trail.clear(); this.phase.clear();
    }
  }
  update(i: SceneInput, dt: number): boolean {
    if (i.phase !== this.shown) this.layout(i.phase);
    const m = i.measure, L = this.kit.labels, last = m.trials[m.trials.length - 1];
    if (this.plot.mesh.visible) {
      const pts = m.trials.map((t) => ({ x: t.length!, y: t.period! }));
      const curve: { x: number; y: number }[] = []; for (let l = 5; l <= 110; l += 5) curve.push({ x: l, y: formulaPeriod(l) });
      this.plot.setRange({ xMax: Math.max(100, ...pts.map((p) => p.x + 10)), yMax: Math.max(2.2, ...pts.map((p) => p.y * 1.1), formulaPeriod(100)) });
      this.plot.setSeries('formula', { points: curve, color: NEON.magenta });
      this.plot.setSeries('you', { points: pts, color: NEON.cyan, dots: true, line: false });
      this.plot.tick(performance.now());
      const law = m.result;
      if (law?.g) L.set('g', `g ≈ ${law.g.toFixed(2)} m/s²  (textbook 9.8)`, { x: 0, y: 2.55, z: 0 }, 'lime');
      if (m.trials.length < 2) L.set('need', 'Measure two or more lengths', { x: 0, y: 2.55, z: 0 }, 'amber');
      return false;
    }
    const length = i.params.length ?? last?.length ?? 30, Lm = length / 100;
    const T = last?.period ?? formulaPeriod(length), A = Math.min(0.35, Math.max(0.14, ((last?.amplitude ?? 12) * Math.PI) / 180));
    this.t += dt;
    const s = swingAt(this.t, A, T, Lm);
    const R = this.L, th = s.theta * 1.6; // the drawn swing is exaggerated a little so it reads on a small screen
    this.setBob(this.real, th, R);
    this.real.glow.scale.setScalar(1.0 + 1.3 * s.pe ** 4); // the bob blooms at the top of each swing, where all its energy is stored
    this.trail.push(R * Math.sin(th), -R * Math.cos(th), 0); // local to the pivot group, like the bob
    this.ke.scale.y = Math.max(0.02, s.ke * 1.8); this.ke.position.y = this.kit.view.h * 0.4 - R * 0.45 - 0.9 + this.ke.scale.y / 2;
    this.pe.scale.y = Math.max(0.02, s.pe * 1.8); this.pe.position.y = this.ke.position.y - this.ke.scale.y / 2 + this.pe.scale.y / 2;
    this.phase.push((s.theta / A) * 0.9, (s.omega / (A * (2 * Math.PI / T))) * 0.9, 0);
    L.set('ke', 'KE', { x: this.ex - 0.4, y: this.kit.view.h * 0.4 - R * 0.45 - 1.15, z: 0 }, 'lime');
    L.set('pe', 'PE', { x: this.ex + 0.4, y: this.kit.view.h * 0.4 - R * 0.45 - 1.15, z: 0 }, 'amber');
    L.set('T', `T = ${T.toFixed(2)} s · L = ${length} cm`, { x: this.px, y: this.kit.view.h * 0.4 - R - 0.7, z: 0 }, 'cyan');
    L.set('ps', 'phase space', { x: this.phx, y: this.kit.view.h * 0.18 + 1.3 * this.axes.scale.x, z: 0 }, '');
    if (this.ghost.group.visible) {
      const pred = i.prediction ?? T;
      const gs = swingAt(this.t, A, pred, Lm);
      this.setBob(this.ghost, gs.theta * 1.6, R);
      L.set('gh', `ghost ${pred.toFixed(2)} s`, { x: this.px + 1.1, y: this.kit.view.h * 0.4 - R * 0.5, z: 0 }, 'magenta');
      if (last) { const drift = (Math.abs(pred - T) / T) * 100; L.set('dr', `${drift.toFixed(0)}% apart`, { x: this.px, y: this.kit.view.h * 0.4 - R - 1.0, z: 0 }, drift < 15 ? 'lime' : 'coral'); }
    }
    if (m.status === 'running') L.set('t', `${(m.live.remaining ?? 0).toFixed(0)} s left`, { x: this.px, y: this.kit.view.h * 0.4 + 0.5, z: 0 }, 'amber'); else L.hide('t');
    return true; // the pendulum keeps swinging while this scene shows (30 fps; idle when the page is hidden)
  }
  private setBob(b: Bob, th: number, R: number) {
    b.group.rotation.z = th;
    b.string.scale.y = R; b.bob.position.y = -R; b.glow.position.y = -R;
  }
  resize() { this.shown = ''; }
  dispose() { this.plot.dispose(); }
}
