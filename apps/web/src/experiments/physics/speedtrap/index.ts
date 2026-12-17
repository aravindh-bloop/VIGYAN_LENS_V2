import type { ExperimentModule, MeasureContext } from '../../../engine/module';
import { BaseMeasurer } from '../../../engine/measurer';
import { failedGate } from '../../../engine/gates';
import type { Lang } from '../../../engine/spec';
import type { CamFrame } from '../../../sensors/service';
import { H, TrapDetector, W, toGrey } from './measure';
import { SpeedScene } from './scene';

const FAIL = (en: string, ta: string) => ({ en, ta });

class TrapMeasurer extends BaseMeasurer {
  private det: TrapDetector | null = null; private grey = new Float32Array(W * H); private got = 0; private limit = 0; private fa = 0; private fb = 0; private seen = 0;
  constructor(private ctx: MeasureContext) { super(); ctx.sensors.setSim('camera', (emit) => simulate(emit, () => this.ctx.params.distance ?? 2)); }
  async start() {
    this.det = new TrapDetector(this.ctx.params.distance ?? 2); this.got = 0; this.seen = 0;
    this.ctx.sensors.configureCamera({ torch: false, fps: 60, facing: 'environment' });
    this.state = { ...this.state, live: {} };
    this.set({ status: 'calibrating', hint: FAIL('Hold the phone still: learning the room…', 'போனை அசையாமல் பிடியுங்கள்: அறையைக் கற்கிறது…') });
    this.hold(this.ctx.sensors.on('camera', (f) => this.onFrame(f)));
    this.limit = window.setTimeout(() => { if (!this.got) { this.releaseSensors(); this.set({ status: 'failed', hint: FAIL('No camera picture. Allow the camera, or use the demo mode.', 'கேமரா படம் இல்லை. கேமரா அனுமதியுங்கள், அல்லது டெமோ முறையைப் பயன்படுத்துங்கள்.') }); } }, 3500);
  }
  private onFrame(f: CamFrame) {
    this.got++; toGrey(f.data, this.grey);
    const d = this.det!, wasCal = d.calibrated, r = d.push(this.grey, f.t);
    if (!r) return;
    this.state.live.actA = r.act.a; this.state.live.actB = r.act.b;
    if (!wasCal && d.calibrated) {
      const m = { noise: d.noise, bright: d.bright, frame_ms: d.frameMs };
      const g = failedGate(this.ctx.spec, { ...m, dt: 1 });
      if (g) { this.releaseSensors(); this.set({ status: 'failed', hint: g.message, result: m }); return; }
      this.set({ status: 'running', hint: FAIL('Ready. Roll the object across both gates.', 'தயார். பொருளை இரு வாயில்கள் வழியே உருட்டுங்கள்.') });
    }
    if (r.crossing) {
      const c = r.crossing, m = { speed: c.speed, dt: c.dt, uncertainty: c.uncertainty, distance: this.ctx.params.distance ?? 2, noise: d.noise, bright: d.bright, direction: c.direction };
      this.fa++; this.fb++; this.state.live.fa = this.fa; this.state.live.fb = this.fb; this.state.live.speed = c.speed;
      const g = failedGate(this.ctx.spec, m);
      if (g) this.set({ hint: g.message, result: m });
      else this.set({ status: 'running', hint: undefined, result: m, trials: [...this.state.trials, m] });
    } else if (++this.seen % 3 === 0) this.touch();
  }
  protected finish() {
    clearTimeout(this.limit);
    this.set({ status: this.state.trials.length ? 'done' : 'failed', hint: this.state.trials.length ? undefined : FAIL('No crossing detected. Check the side view, line the marks with the gates, and roll it across again.', 'எந்தக் கடப்பும் கண்டறியப்படவில்லை. பக்கக் காட்சி, குறிகள்–வாயில் பொருத்தம் பாருங்கள்; மீண்டும் உருட்டுங்கள்.') });
  }
}

/** Demo: a bright toy crosses both gates every 5 s, at speeds that cycle 1.0, 2.0 and 3.0 m/s. */
export function simulate(emit: (f: CamFrame) => void, distance: () => number) {
  let k = 0, cycleStart = performance.now(), speed = 1;
  const data = new Uint8ClampedArray(W * H * 4), id = window.setInterval(() => {
    const now = performance.now(), s = (now - cycleStart) / 1000;
    if (s > 5) { cycleStart = now; speed = [1, 2, 3][k++ % 3]!; }
    const pxPerS = (32 / distance()) * speed, x = -12 + Math.max(0, s - 1.5) * pxPerS;
    for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { const on = y >= 12 && y < 34 && xx >= x && xx < x + 8 && s > 1.5; const v = on ? 220 : 70 + (Math.random() - 0.5) * 3, i = (y * W + xx) * 4; data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255; }
    emit({ t: now, w: W, h: H, data });
  }, 1000 / 30);
  return () => clearInterval(id);
}

const mod: ExperimentModule = {
  createMeasurer: (ctx) => new TrapMeasurer(ctx),
  createScene: () => new SpeedScene(),
  minTrials: 1,
  preview: 'camera',
  params: [{ key: 'distance', label: { en: 'Distance between the two marks', ta: 'இரு குறிகளுக்கு இடையிலான தூரம்' }, unit: 'm', min: 0.5, max: 10, step: 0.5, start: 2 }],
  record(state, lang: Lang) {
    const ta = lang === 'ta', out = state.trials.map((t, i) => (ta ? `${i + 1}. ${t.distance} மீ ÷ ${t.dt!.toFixed(2)} வி = ${t.speed!.toFixed(2)} ± ${t.uncertainty!.toFixed(2)} மீ/வி` : `${i + 1}. ${t.distance} m ÷ ${t.dt!.toFixed(2)} s = ${t.speed!.toFixed(2)} ± ${t.uncertainty!.toFixed(2)} m/s`));
    return out.length ? out : [ta ? 'இன்னும் அளவீடு இல்லை.' : 'No measurement yet.'];
  },
};
export default mod;
