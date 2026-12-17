import type { ExperimentModule, MeasureContext } from '../../../engine/module';
import { BaseMeasurer } from '../../../engine/measurer';
import { failedGate } from '../../../engine/gates';
import type { Lang } from '../../../engine/spec';
import type { CamFrame } from '../../../sensors/service';
import { classify, hsvToRgb, hueFromPh, hueSpread, patchMean, readLiquid, type RGB } from './measure';
import { PhScene } from './scene';

const WINDOW = 15; // frames averaged for a reading (0.5 s at 30 fps)

class PhMeasurer extends BaseMeasurer {
  private white: RGB | null = null; private recent: RGB[] = []; private hues: number[] = [];
  constructor(private ctx: MeasureContext) { super(); ctx.sensors.setSim('camera', simulator); }
  async start() {
    this.white = null; this.recent = []; this.hues = [];
    ctx_camera(this.ctx);
    this.set({ status: 'calibrating', live: {}, hint: { en: 'Point the middle square at the white paper, then tap White.', ta: 'நடுச் சதுரத்தை வெள்ளைத் தாளில் காட்டி, வெள்ளை தட்டுங்கள்.' } });
    this.hold(this.ctx.sensors.on('camera', (f) => this.onFrame(f)));
    window.setTimeout(() => { if (this.state.status === 'calibrating' && !this.recent.length) { this.releaseSensors(); this.set({ status: 'failed', hint: { en: 'No camera picture. Allow the camera, or use the demo mode.', ta: 'கேமரா படம் இல்லை. கேமரா அனுமதியுங்கள், அல்லது டெமோ முறையைப் பயன்படுத்துங்கள்.' } }); } }, 3500);
  }
  private onFrame(f: CamFrame) {
    const c = patchMean(f.data, f.w, f.h);
    this.recent.push(c); if (this.recent.length > WINDOW) this.recent.shift();
    const avg = this.avg();
    if (!this.white) { this.state.live.white = 1; this.state.live.r = avg.r; this.state.live.g = avg.g; this.state.live.b = avg.b; delete this.state.live.ph; this.touch(); return; }
    const rd = readLiquid(avg, this.white);
    this.hues.push(rd.hue); if (this.hues.length > WINDOW) this.hues.shift();
    Object.assign(this.state.live, { ph: rd.ph, hue: rd.hue, sat: rd.sat, val: rd.val, r: rd.rgb.r, g: rd.rgb.g, b: rd.rgb.b, spread: this.hues.length > 4 ? hueSpread(this.hues) : 0 });
    delete this.state.live.white;
    this.touch();
  }
  private avg(): RGB { const n = this.recent.length; return { r: this.recent.reduce((s, c) => s + c.r, 0) / n, g: this.recent.reduce((s, c) => s + c.g, 0) / n, b: this.recent.reduce((s, c) => s + c.b, 0) / n }; }
  poke(kind: string) {
    if (!this.recent.length) return;
    if (kind === 'white') {
      this.white = this.avg(); this.hues = [];
      this.set({ status: 'running', hint: { en: 'Now point it at the liquid and tap Lock colour.', ta: 'இப்போது திரவத்தில் காட்டி, நிறத்தைப் பூட்டு தட்டுங்கள்.' } });
    } else if (kind === 'lock' && this.white) this.stop();
  }
  protected finish() {
    const l = this.state.live;
    if (!this.white || l.ph === undefined) { this.set({ status: 'idle' }); return; }
    const m = { ph: l.ph, hue: l.hue!, sat: l.sat!, val: l.val!, spread: l.spread ?? 0, r: l.r!, g: l.g!, b: l.b!, cls: ['acid', 'neutral', 'base'].indexOf(classify(l.ph)) };
    const g = failedGate(this.ctx.spec, m);
    this.set(g ? { status: 'failed', hint: g.message, result: m } : { status: 'done', hint: undefined, result: m, trials: [...this.state.trials, m] });
  }
}
function ctx_camera(ctx: MeasureContext) { ctx.sensors.configureCamera({ torch: false, fps: 30, facing: 'environment' }); }

/** Demo: white paper in warm light for 4 s, then lemon juice (pH 2.5), water (7), baking soda (9.5), 6 s each. */
function simulator(emit: (f: CamFrame) => void) {
  const t0 = performance.now(), warm = [1, 0.92, 0.78], W = 64, H = 48, data = new Uint8ClampedArray(W * H * 4);
  const id = window.setInterval(() => {
    const s = ((performance.now() - t0) / 1000) % 22, ph = s < 4 ? null : s < 10 ? 2.5 : s < 16 ? 7 : 9.5;
    const base = ph === null ? { r: 235, g: 235, b: 235 } : hsvToRgb({ h: hueFromPh(ph), s: 0.72, v: 0.68 });
    for (let i = 0; i < W * H; i++) { const n = (Math.random() - 0.5) * 6; data[i * 4] = base.r * warm[0]! + n; data[i * 4 + 1] = base.g * warm[1]! + n; data[i * 4 + 2] = base.b * warm[2]! + n; data[i * 4 + 3] = 255; }
    emit({ t: performance.now(), w: W, h: H, data });
  }, 33);
  return () => clearInterval(id);
}

const mod: ExperimentModule = {
  createMeasurer: (ctx) => new PhMeasurer(ctx),
  createScene: () => new PhScene(),
  minTrials: 2,
  preview: 'camera',
  actions: [{ id: 'white', label: { en: 'White (paper)', ta: 'வெள்ளை (தாள்)' } }, { id: 'lock', label: { en: 'Lock colour', ta: 'நிறத்தைப் பூட்டு' } }],
  record(state, lang: Lang) {
    const names = { acid: lang === 'ta' ? 'அமிலம்' : 'acid', neutral: lang === 'ta' ? 'நடுநிலை' : 'neutral', base: lang === 'ta' ? 'காரம்' : 'base' };
    const rows = [...state.trials].sort((a, b) => a.ph! - b.ph!).map((t, i) => `${i + 1}. pH ≈ ${t.ph!.toFixed(1)} ± 1 → ${names[classify(t.ph!)]}`);
    return rows.length ? rows : [lang === 'ta' ? 'இன்னும் அளவீடு இல்லை.' : 'No measurement yet.'];
  },
};
export default mod;
