// The generic AR modules a planned experiment can use: a function graph, vector arrows, a motion trace, a labelled 3D
// shape. The model only chooses which one and its parameters; every point is computed here.
import * as THREE from 'three';
import { evalFn, type GenericAr } from '@vigyan/shared';
import type { ArScene, Kit, SceneInput } from '../../ar/kit/scene';
import { NEON, glowDot, lineMat } from '../../ar/kit/theme';
import { LivePlot } from '../../ar/kit/plot';
import { VectorArrow } from '../../ar/kit/arrow';
import { GlowTrail } from '../../ar/kit/trail';

export class GenericScene implements ArScene {
  private kit!: Kit; private plot?: LivePlot; private arrows: VectorArrow[] = []; private trail?: GlowTrail; private dot = glowDot(NEON.lime, 0.5);
  private shape?: THREE.Group; private from = new THREE.Vector3(); private to = new THREE.Vector3(); private ready = false; private last = -1;
  constructor(private g: GenericAr) {}

  mount(kit: Kit) {
    this.kit = kit; const g = this.g;
    const w = Math.min(kit.view.w - 0.4, 6.4);
    if (g.kind === 'graph') {
      this.plot = new LivePlot({ w, h: 3.6, xLabel: g.xLabel, yLabel: g.yLabel, xMin: g.xMin, xMax: g.xMax, yMin: 0, yMax: 1 });
      const pts: { x: number; y: number }[] = []; let lo = Infinity, hi = -Infinity;
      for (let k = 0; k <= 60; k++) { const x = g.xMin + ((g.xMax - g.xMin) * k) / 60, y = evalFn(g.fn, g.a, g.b, x); if (Number.isFinite(y)) { pts.push({ x, y }); lo = Math.min(lo, y); hi = Math.max(hi, y); } }
      const pad = (hi - lo || 1) * 0.1; this.plot.setRange({ yMin: lo - pad, yMax: hi + pad });
      this.plot.setSeries('f', { points: pts, color: NEON.cyan });
      kit.scene.add(this.plot.mesh);
    } else if (g.kind === 'vectors') {
      g.arrows.forEach((a, i) => { const v = new VectorArrow([NEON.cyan, NEON.coral, NEON.lime, NEON.amber][i % 4]!, 0.06); this.arrows.push(v); kit.scene.add(v.group); void a; });
    } else if (g.kind === 'trace') {
      this.trail = new GlowTrail(120, NEON.magenta); kit.scene.add(this.trail.line, this.dot);
    } else {
      const geo = g.shape === 'sphere' ? new THREE.SphereGeometry(1.1, 18, 12) : g.shape === 'cone' ? new THREE.ConeGeometry(1, 2, 20) : g.shape === 'cylinder' ? new THREE.CylinderGeometry(0.9, 0.9, 2, 20) : new THREE.BoxGeometry(1.8, 1.8, 1.8);
      this.shape = new THREE.Group();
      this.shape.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#12203b', transparent: true, opacity: 0.8 })), new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), lineMat(NEON.cyan)));
      kit.scene.add(this.shape);
    }
  }

  /** `t` (0-100) is the slider: the position along the graph or path, the size of the arrows, the turn of the shape. */
  update(i: SceneInput, dt: number): boolean {
    const g = this.g, L = this.kit.labels, f = Math.min(1, Math.max(0, (i.params.t ?? 40) / 100));
    if (g.kind === 'graph' && this.plot) {
      const x = g.xMin + (g.xMax - g.xMin) * f, y = evalFn(g.fn, g.a, g.b, x);
      this.plot.setSeries('p', { points: [{ x, y }], color: NEON.lime, dots: true, line: false });
      this.plot.tick(performance.now());
      L.set('v', `${g.xLabel} = ${x.toFixed(2)}  →  ${g.yLabel} = ${y.toFixed(2)}`, { x: 0, y: 2.5, z: 0 }, 'lime');
      return false;
    }
    if (g.kind === 'vectors') {
      g.arrows.forEach((a, k) => { this.from.set(0, 0, 0); this.to.set(a.x * f * 0.9, a.y * f * 0.9, 0); this.arrows[k]!.set(this.from, this.to); L.set('a' + k, a.label, { x: a.x * f * 0.9 + 0.2, y: a.y * f * 0.9 + 0.2, z: 0 }, ['cyan', 'coral', 'lime', 'amber'][k % 4]); });
      return this.last !== f && ((this.last = f), true);
    }
    if (g.kind === 'trace' && this.trail) {
      const p = this.point(f * 2 * Math.PI);
      if (this.last !== f) { this.last = f; this.trail.clear(); for (let k = 0; k <= 60; k++) { const q = this.point((f * 2 * Math.PI * k) / 60); this.trail.push(q.x, q.y, 0); } }
      this.dot.position.set(p.x, p.y, 0);
      return true;
    }
    if (this.shape) {
      this.shape.rotation.y += dt * 0.6 + f * 0.0; this.shape.rotation.x = 0.4;
      g.kind === 'shape' && g.labels.forEach((t, k) => L.set('s' + k, t, { x: -2.4 + (k % 2) * 4.8, y: 1.6 - Math.floor(k / 2) * 1.1, z: 0 }, 'cyan'));
      return true;
    }
    return false;
  }
  /** A point of the path at parameter s (0..2π): a parabola, a circle or a wave, scaled to the screen. */
  private point(s: number) {
    const g = this.g as Extract<GenericAr, { kind: 'trace' }>, u = s / (2 * Math.PI), a = Math.max(1, g.a) * 0.55, b = Math.max(1, g.b) * 0.5;
    if (g.fn === 'circle') return { x: Math.cos(s) * a * 1.6, y: Math.sin(s) * a * 1.6 };
    if (g.fn === 'wave') return { x: -3 + u * 6, y: Math.sin(s * b) * a * 0.9 };
    return { x: -3 + u * 6, y: 2 - (4 * (u - 0.5) ** 2 * 4) * (a / 2.2) };
  }
  dispose() { this.plot?.dispose(); }
}
