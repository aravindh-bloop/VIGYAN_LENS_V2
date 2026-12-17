// The clinometer in AR: the right triangle you are measuring, drawn to scale, with the angle arc, a label for each side
// and the height the phone has worked out. The observer's eye is at the left corner, the object's foot at the right.
import * as THREE from 'three';
import type { ArScene, Kit, SceneInput } from '../../../ar/kit/scene';
import { NEON, lineMat, glowDot } from '../../../ar/kit/theme';
import { AngleArc } from '../../../ar/kit/measure';
import { DEG, heightFrom } from './measure';

const seg = (g: THREE.BufferGeometry, pts: number[]) => { g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); return g; };

export class ClinometerScene implements ArScene {
  private kit!: Kit; private grp = new THREE.Group();
  private ground!: THREE.Line; private legV!: THREE.Line; private hyp!: THREE.Line; private obj!: THREE.Line; private eyeLine!: THREE.Line;
  private arc = new AngleArc(NEON.amber); private dot = glowDot(NEON.cyan, 0.5); private top = glowDot(NEON.lime, 0.6);
  private flash = 0; private seenTrials = 0; private angle = 35; private shownAngle = 35;

  mount(kit: Kit) {
    this.kit = kit;
    const mk = (c: string, o = 1) => new THREE.Line(new THREE.BufferGeometry(), lineMat(c, o));
    this.ground = mk(NEON.white, 0.6); this.legV = mk(NEON.cyan); this.hyp = mk(NEON.coral); this.obj = mk(NEON.lime); this.eyeLine = mk(NEON.blue, 0.8);
    this.grp.add(this.ground, this.legV, this.hyp, this.obj, this.eyeLine, this.arc.line, this.dot, this.top);
    kit.scene.add(this.grp);
  }

  update(i: SceneInput, dt: number): boolean {
    const m = i.measure, L = this.kit.labels;
    const last = m.trials[m.trials.length - 1];
    const d = i.params.distance ?? 10, eye = i.params.eye ?? 1.2;
    const locked = i.phase === 'triangle' && m.status !== 'running' && last;
    const a = locked ? last!.angle! : (m.live.angle ?? last?.angle ?? this.angle);
    this.angle = a;
    this.shownAngle += (a - this.shownAngle) * Math.min(1, dt * 10);
    const th = this.shownAngle * DEG, rise = d * Math.tan(th), H = rise + eye;
    // fit the drawing to the screen
    const W = this.kit.view.w - 1.4, Hh = this.kit.view.h - 2.0;
    const s = Math.min(W / Math.max(d, 1), Hh / Math.max(H, 1));
    const x0 = -W / 2 + 0.2, y0 = -Hh / 2 + 0.2 + eye * s * 0.0, x1 = x0 + d * s;
    const eyeY = y0 + eye * s, topY = eyeY + rise * s;
    const set = (l: THREE.Line, p: number[]) => { const g = l.geometry as THREE.BufferGeometry; seg(g, p); g.computeBoundingSphere(); };
    set(this.ground, [x0 - 0.3, y0, 0, x1 + 0.3, y0, 0]);
    set(this.eyeLine, [x0, y0, 0, x0, eyeY, 0]);
    set(this.legV, [x0, eyeY, 0, x1, eyeY, 0]);
    set(this.hyp, [x0, eyeY, 0, x1, topY, 0]);
    set(this.obj, [x1, y0, 0, x1, topY, 0]);
    this.arc.line.position.set(x0, eyeY, 0); this.arc.set(0, th, Math.min(1.1, d * s * 0.3));
    this.dot.position.set(x0, eyeY, 0); this.top.position.set(x1, topY, 0);
    if (m.trials.length > this.seenTrials) this.flash = 1; this.seenTrials = m.trials.length; // hero moment: the top of the object flashes when the angle is locked
    this.flash = Math.max(0, this.flash - dt * 1.5); this.top.scale.setScalar(0.6 + 2.2 * this.flash);
    L.set('ang', `θ = ${this.shownAngle.toFixed(1)}°`, { x: x0 + 1.5, y: eyeY + 0.35, z: 0 }, 'amber');
    L.set('d', `d = ${d} m`, { x: (x0 + x1) / 2, y: eyeY - 0.3, z: 0 }, 'cyan');
    L.set('h', `+${rise.toFixed(1)} m`, { x: x1 + 0.55, y: (eyeY + topY) / 2, z: 0 }, 'lime');
    L.set('H', `H = ${heightFrom(d, this.shownAngle, eye).toFixed(1)} m`, { x: x1 - 0.2, y: topY + 0.4, z: 0 }, 'lime');
    if (i.phase === 'triangle' && i.prediction !== undefined && last) L.set('g', `guess ${i.prediction} m`, { x: 0, y: this.kit.view.h / 2 - 0.5, z: 0 }, 'magenta'); else L.hide('g');
    if (m.status === 'running' || m.status === 'calibrating') L.set('hint', m.hint?.en ?? '', { x: 0, y: -this.kit.view.h / 2 + 0.4, z: 0 }, 'amber'); else L.hide('hint');
    return m.status === 'running' || this.flash > 0 || Math.abs(a - this.shownAngle) > 0.02;
  }
  dispose() {}
}
