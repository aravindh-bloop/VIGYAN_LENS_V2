// pH lab in AR: a beaker whose liquid takes the measured colour, H⁺ / OH⁻ ion particles scaled to how acidic or
// basic it is, and a pH scale bar with a marker.
import * as THREE from 'three';
import type { ArScene, Kit, SceneInput } from '../../../ar/kit/scene';
import { NEON, glowDot, neon } from '../../../ar/kit/theme';
import { Beaker } from '../../../ar/kit/beaker';
import { Particles } from '../../../ar/kit/particles';
import { TABLE, hsvToRgb, hueFromPh, toHex, classify } from './measure';

const NAMES = { acid: ['Acid', 'அமிலம்'], neutral: ['Neutral', 'நடுநிலை'], base: ['Base', 'காரம்'] } as const;

export class PhScene implements ArScene {
  private kit!: Kit; private beaker = new Beaker(0.8, 1.9);
  private hPlus = new Particles(80, NEON.coral, 0.045); private ohMinus = new Particles(80, NEON.blue, 0.045);
  private bar = new THREE.Group(); private marker = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 3), neon(NEON.white));
  private ph = 7; private shownPh = 7; private colour = new THREE.Color('#8b5cf6'); private acc = 0; private side = 0;
  private box = new THREE.Box3(new THREE.Vector3(-0.7, -0.9, -0.7), new THREE.Vector3(0.7, 0.9, 0.7));
  private barW = 4.2;

  mount(kit: Kit) {
    this.kit = kit;
    this.beaker.group.position.set(-0.2 * Math.min(1, kit.view.w / 4), 0.3, 0);
    kit.scene.add(this.beaker.group);
    for (const p of [this.hPlus, this.ohMinus]) { p.bounds = this.box; p.drag = 0.6; this.beaker.group.add(p.mesh); }
    // the scale bar: 13 coloured cells, pH 1…13, the colours the cabbage dye really has
    const w = Math.min(this.barW, kit.view.w - 0.5); this.barW = w;
    for (let i = 0; i < 13; i++) {
      const c = toHex(hsvToRgb({ h: hueFromPh(i + 1), s: 0.75, v: 0.8 }));
      const cell = new THREE.Mesh(new THREE.PlaneGeometry(w / 13 - 0.02, 0.22), neon(c)); cell.position.x = -w / 2 + (i + 0.5) * (w / 13); this.bar.add(cell);
    }
    this.bar.position.y = -1.75; this.marker.rotation.z = Math.PI; this.marker.position.y = -1.5;
    kit.scene.add(this.bar, this.marker);
    for (const [ph, txt] of [[1, '1'], [7, '7'], [13, '13']] as const) kit.labels.set('t' + ph, txt, { x: -w / 2 + ((ph - 0.5) / 13) * w, y: -2.05, z: 0 });
    void TABLE; void glowDot;
  }

  update(i: SceneInput, dt: number): boolean {
    const m = i.measure, L = this.kit.labels;
    const live = m.live, last = m.trials[m.trials.length - 1];
    const showing = i.phase === 'read' ? (live.ph !== undefined ? live : undefined) : (last ?? live);
    if (showing && showing.ph !== undefined) {
      this.ph = showing.ph;
      this.colour.setRGB((showing.r ?? 128) / 255, (showing.g ?? 90) / 255, (showing.b ?? 200) / 255, THREE.SRGBColorSpace);
    }
    this.beaker.setColor('#' + this.colour.getHexString(THREE.SRGBColorSpace));
    this.beaker.setLevel(0.58);
    this.shownPh += (this.ph - this.shownPh) * Math.min(1, dt * 6);
    const w = this.barW;
    this.marker.position.x = -w / 2 + ((Math.min(13, Math.max(1, this.shownPh)) - 0.5) / 13) * w;
    // ions: more of the kind that matches the liquid, none when it is neutral
    const acidity = Math.max(0, 7 - this.ph), basicity = Math.max(0, this.ph - 7);
    const side = this.ph < 6 ? -1 : this.ph > 8 ? 1 : 0;
    if (side !== this.side) { // hero moment: the old ions leave, a burst of the new kind appears from the middle
      const fresh = side < 0 ? this.hPlus : side > 0 ? this.ohMinus : null; (side < 0 ? this.ohMinus : this.hPlus).clear();
      if (fresh) for (let k = 0; k < 30; k++) fresh.spawn(0, -0.2, 0, (Math.random() - 0.5) * 2.2, (Math.random() - 0.3) * 2.2, (Math.random() - 0.5) * 1.4, 3, 1.3);
      this.side = side;
    }
    this.acc += dt;
    if (this.acc > 0.05) {
      this.acc = 0;
      this.spawn(this.hPlus, acidity); this.spawn(this.ohMinus, basicity);
    }
    const a = this.hPlus.step(dt), b = this.ohMinus.step(dt);
    const cls = classify(this.ph);
    L.set('ph', `pH ≈ ${this.shownPh.toFixed(1)}  (±1)`, { x: 0, y: 2.4, z: 0 }, cls === 'acid' ? 'coral' : cls === 'base' ? 'cyan' : 'lime');
    L.set('cls', NAMES[cls][0], { x: this.beaker.group.position.x, y: -1.0, z: 0 }, 'amber');
    if (i.phase === 'result' && i.prediction !== undefined && m.trials[0]) {
      // the guess was about the first liquid (lemon juice), so it is compared with the first trial, not the latest
      const guess = (['acid', 'neutral', 'base'] as const)[i.prediction]!, first = classify(m.trials[0].ph!);
      L.set('g', `${guess === first ? '✓' : '✗'} you guessed ${guess}; the first liquid was ${first}`, { x: 0, y: 2.0, z: 0 }, guess === first ? 'lime' : 'coral');
    } else L.hide('g');
    if (m.status === 'calibrating') L.set('hint', m.hint?.en ?? '', { x: 0, y: -2.4, z: 0 }, 'amber'); else L.hide('hint');
    return a || b || m.status === 'running' || m.status === 'calibrating' || Math.abs(this.ph - this.shownPh) > 0.02 || this.beaker.step(dt);
  }
  private spawn(p: Particles, level: number) {
    const target = Math.min(70, level * 10), want = target - p.count;
    for (let k = 0; k < Math.min(3, want); k++) {
      const s = 0.35;
      p.spawn((Math.random() - 0.5) * 1.3, -0.8 + Math.random() * 1.0, (Math.random() - 0.5) * 1.0, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s, 4 + Math.random() * 3, 1);
    }
  }
  dispose() {}
}
