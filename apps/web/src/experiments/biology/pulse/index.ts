import type { ExperimentModule, MeasureContext } from '../../../engine/module';
import { BaseMeasurer } from '../../../engine/measurer';
import { failedGate } from '../../../engine/gates';
import type { Lang } from '../../../engine/spec';
import type { CamFrame } from '../../../sensors/service';
import { analysePulse, WINDOW_S } from './measure';
import { PulseScene } from './scene';

const FIRST_READING_S = 7, AUTO_STOP_S = 20, KEEP_S = 25;

class PulseMeasurer extends BaseMeasurer {
  private ts: number[] = []; private red: number[] = []; private green: number[] = [];
  private startedAt = 0; private lastAnalysis = 0; private wait = 0;
  constructor(private ctx: MeasureContext) { super(); ctx.sensors.setSim('camera', simulator); }
  async start() {
    this.ts = []; this.red = []; this.green = []; this.startedAt = 0; this.lastAnalysis = 0;
    this.ctx.sensors.configureCamera({ torch: true, fps: 30, facing: 'environment' });
    this.state = { ...this.state, live: {}, trace: [] };
    this.set({ status: 'calibrating', hint: { en: 'Cover the camera and torch with your fingertip and keep still…', ta: 'கேமரா, டார்ச்சை விரல் நுனியால் மூடி அசையாமல் இருங்கள்…' } });
    this.hold(this.ctx.sensors.on('camera', (f) => this.onFrame(f)));
    this.wait = window.setTimeout(() => { if (!this.ts.length) { this.releaseSensors(); this.set({ status: 'failed', hint: { en: 'No camera picture. Allow the camera, or use the demo mode.', ta: 'கேமரா படம் இல்லை. கேமரா அனுமதியுங்கள், அல்லது டெமோ முறையைப் பயன்படுத்துங்கள்.' } }); } }, 3500);
  }
  private onFrame(f: CamFrame) {
    let r = 0, g = 0; const d = f.data, n = f.w * f.h;
    for (let i = 0; i < d.length; i += 4) { r += d[i]!; g += d[i + 1]!; }
    this.startedAt ||= f.t;
    this.ts.push(f.t); this.red.push(r / n); this.green.push(g / n);
    while (this.ts.length && f.t - this.ts[0]! > KEEP_S * 1000) { this.ts.shift(); this.red.shift(); this.green.shift(); }
    const secs = (f.t - this.startedAt) / 1000;
    if (this.state.status === 'calibrating' && secs > 1.5 && r / n > 100) this.set({ status: 'running', hint: { en: 'Good. Keep still…', ta: 'நல்லது. அசையாமல் இருங்கள்…' } });
    this.state.live.progress = Math.min(1, secs / AUTO_STOP_S);
    if (secs >= FIRST_READING_S && f.t - this.lastAnalysis > 1000) {
      this.lastAnalysis = f.t;
      const cut = this.ts.findIndex((t) => f.t - t <= WINDOW_S * 1000);
      const a = analysePulse(this.ts.slice(cut), this.red.slice(cut), this.green.slice(cut));
      if (a) { if (Number.isFinite(a.bpm)) this.state.live.bpm = a.bpm; this.state.live.quality = a.quality; this.state.trace = a.signal.slice(-300); }
    }
    this.touch();
    if (secs >= AUTO_STOP_S) this.stop();
  }
  protected finish() {
    clearTimeout(this.wait);
    this.ctx.sensors.setTorch(false);
    const cut = this.ts.findIndex((t) => this.ts[this.ts.length - 1]! - t <= 15000);
    const a = cut >= 0 ? analysePulse(this.ts.slice(cut), this.red.slice(cut), this.green.slice(cut)) : null;
    if (!a) { this.set({ status: 'failed', hint: { en: 'Not enough signal. Keep your finger on the camera for the full time.', ta: 'போதிய சமிக்ஞை இல்லை. முழு நேரமும் விரலை கேமராவில் வைத்திருங்கள்.' } }); return; }
    const m = { bpm: a.bpm, quality: a.quality, beats: a.beats, perfusion: a.perfusion, finger: a.finger };
    const g = failedGate(this.ctx.spec, m);
    this.set(g ? { status: 'failed', hint: g.message, result: m } : { status: 'done', hint: undefined, result: m, trials: [...this.state.trials, m] });
  }
}

/** Demo: a fingertip signal. The first run is 72 bpm (rest), the next 112 (after exercise), alternating. */
let runs = 0;
function simulator(emit: (f: CamFrame) => void) {
  const bpm = runs++ % 2 === 0 ? 72 : 112, t0 = performance.now(), W = 64, H = 48, data = new Uint8ClampedArray(W * H * 4);
  const id = window.setInterval(() => {
    const t = (performance.now() - t0) / 1000, f = bpm / 60;
    const red = 205 + 1.3 * Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(4 * Math.PI * f * t + 1) + 2 * Math.sin(2 * Math.PI * 0.08 * t) + (Math.random() - 0.5) * 0.4;
    for (let i = 0; i < W * H; i++) { data[i * 4] = red; data[i * 4 + 1] = 60; data[i * 4 + 2] = 40; data[i * 4 + 3] = 255; }
    emit({ t: performance.now(), w: W, h: H, data });
  }, 33);
  return () => clearInterval(id);
}

const mod: ExperimentModule = {
  createMeasurer: (ctx) => new PulseMeasurer(ctx),
  createScene: () => new PulseScene(),
  minTrials: 2,
  record(state, lang: Lang) {
    const rows = state.trials.map((t, i) => (lang === 'ta' ? `${i === 0 ? 'ஓய்வு' : `முயற்சி ${i + 1}`}: ${t.bpm!.toFixed(0)} துடிப்பு/நிமிடம்` : `${i === 0 ? 'Rest' : `Trial ${i + 1}`}: ${t.bpm!.toFixed(0)} beats per minute`));
    if (state.trials.length >= 2) { const d = state.trials[1]!.bpm! - state.trials[0]!.bpm!; rows.push(lang === 'ta' ? `வேறுபாடு: ${d >= 0 ? '+' : ''}${d.toFixed(0)} துடிப்பு/நிமிடம்` : `Change: ${d >= 0 ? '+' : ''}${d.toFixed(0)} beats per minute`); }
    return rows.length ? rows : [lang === 'ta' ? 'இன்னும் அளவீடு இல்லை.' : 'No measurement yet.'];
  },
};
export default mod;
