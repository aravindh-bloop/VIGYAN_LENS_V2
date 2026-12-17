// Sound Lab in AR: 32 spectrum bars (ONE instanced mesh) that rise where the sound has energy, and a wave whose
// number of wiggles follows the pitch and whose height follows the loudness, with the note name and frequency.
import * as THREE from 'three';
import type { ArScene, Kit, SceneInput } from '../../../ar/kit/scene';
import { NEON, lineMat, neon } from '../../../ar/kit/theme';
import { noteOf } from '../../../dsp/signal';

const N = 32, W = 128;

export class SoundScene implements ArScene {
  private kit!: Kit; private bars!: THREE.InstancedMesh; private wave!: THREE.Line; private wpos = new Float32Array(W * 3);
  private d = new THREE.Object3D(); private col = new THREE.Color(); private h = new Float32Array(N); private phase = 0; private amp = 0; private cyc = 2;

  mount(kit: Kit) {
    this.kit = kit;
    this.bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.5), neon('#ffffff'), N);
    this.bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    kit.scene.add(this.bars);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.wpos, 3).setUsage(THREE.DynamicDrawUsage));
    this.wave = new THREE.Line(g, lineMat(NEON.cyan)); this.wave.frustumCulled = false; kit.scene.add(this.wave);
  }

  update(i: SceneInput, dt: number): boolean {
    const m = i.measure, L = this.kit.labels, v = this.kit.view;
    const bands = m.trace ?? [], hz = m.live.hz ?? m.trials[m.trials.length - 1]?.hz ?? 0, db = m.live.db ?? m.trials[m.trials.length - 1]?.db ?? -90;
    const w = Math.min(v.w - 0.6, 7), bw = w / N * 0.78, base = -v.h / 2 + 0.9, hMax = v.h * 0.34;
    let moving = false;
    for (let k = 0; k < N; k++) {
      const target = (bands[k] ?? 0) * hMax, d = target - this.h[k]!;
      if (Math.abs(d) > 0.004) { this.h[k]! += d * Math.min(1, dt * 14); moving = true; }
      const h = Math.max(0.03, this.h[k]!);
      this.d.position.set(-w / 2 + (k + 0.5) * (w / N), base + h / 2, 0); this.d.scale.set(bw, h, 1); this.d.updateMatrix(); this.bars.setMatrixAt(k, this.d.matrix);
      this.col.setHSL(0.52 - 0.5 * (h / hMax), 0.9, 0.55); this.bars.setColorAt(k, this.col);
    }
    this.bars.instanceMatrix.needsUpdate = true; if (this.bars.instanceColor) this.bars.instanceColor.needsUpdate = true;
    // the wave: cycles across the screen follow the pitch (a visible, slowed-down picture), height follows loudness
    const targetCyc = hz ? Math.min(14, Math.max(1.5, 2 + Math.log2(Math.max(hz, 80) / 80) * 3)) : 2, targetAmp = hz ? Math.min(1, Math.max(0.12, (db + 60) / 40)) * v.h * 0.16 : 0.05;
    this.cyc += (targetCyc - this.cyc) * Math.min(1, dt * 6); this.amp += (targetAmp - this.amp) * Math.min(1, dt * 6);
    this.phase += dt * 6;
    const y0 = v.h * 0.16;
    for (let k = 0; k < W; k++) { const x = (k / (W - 1) - 0.5) * w; this.wpos[k * 3] = x; this.wpos[k * 3 + 1] = y0 + Math.sin((k / (W - 1)) * this.cyc * Math.PI * 2 - this.phase) * this.amp; this.wpos[k * 3 + 2] = 0; }
    (this.wave.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    const last = m.trials[m.trials.length - 1];
    const hzShow = m.live.hz ?? last?.hz;
    if (hzShow) {
      L.set('hz', `${hzShow.toFixed(0)} Hz`, { x: -w / 2 + 0.7, y: v.h * 0.4, z: 0 }, 'cyan');
      const note = m.live.hz ? noteName(m.live.hz) : last ? noteName(last.hz!) : '';
      L.set('note', note, { x: w / 2 - 0.7, y: v.h * 0.4, z: 0 }, 'lime');
    } else { L.set('hz', m.status === 'calibrating' ? 'Quiet, please…' : 'Hum a note', { x: 0, y: v.h * 0.4, z: 0 }, 'amber'); L.hide('note'); }
    if (i.phase === 'sound' && i.prediction !== undefined && m.trials.length >= 2) L.set('oct', `ratio ${(Math.max(m.trials[0]!.hz!, m.trials[1]!.hz!) / Math.min(m.trials[0]!.hz!, m.trials[1]!.hz!)).toFixed(2)} (octave = 2)`, { x: 0, y: v.h * 0.4 - 0.6, z: 0 }, 'magenta'); else L.hide('oct');
    return moving || m.status === 'running' || m.status === 'calibrating' || Math.abs(targetCyc - this.cyc) > 0.02;
  }
  dispose() {}
}
const noteName = (hz: number) => { const n = noteOf(hz); return `${n.name} ${n.cents >= 0 ? '+' : ''}${n.cents}¢`; };
