import type { ExperimentModule, MeasureContext } from '../../../engine/module';
import { BaseMeasurer } from '../../../engine/measurer';
import { failedGate } from '../../../engine/gates';
import type { Lang } from '../../../engine/spec';
import type { MagSample } from '../../../sensors/service';
import { anomaly, baselineOf, dipoleField, huntResult, powerLaw, steady, type Baseline, type V3 } from './measure';
import { MagnetScene } from './scene';

const CALIBRATE_MS = 2000, TRACE = 120;

class MagnetMeasurer extends BaseMeasurer {
  private cal: V3[] = []; private calStart = 0; private base: Baseline | null = null;
  private strengths: number[] = []; private recent: number[] = [];
  private lastVec: V3 = { x: 0, y: 0, z: 0 };
  private points: { x: number; y: number }[] = [];
  constructor(private ctx: MeasureContext) {
    super();
    this.state.series = { field: [] };
    ctx.sensors.setSim('magnet', simulator);
  }
  async start() {
    this.cal = []; this.calStart = 0; this.base = null; this.strengths = []; this.recent = [];
    this.state = { ...this.state, trace: [], live: {} };
    this.set({ status: 'calibrating', hint: { en: 'Hold the phone flat and still for two seconds…', ta: 'போனைத் தட்டையாக இரண்டு விநாடி அசையாமல் பிடியுங்கள்…' } });
    this.hold(this.ctx.sensors.on('magnet', (s) => this.onSample(s)));
    // no data in 3 s: the sensor is not delivering
    window.setTimeout(() => { if (this.state.status === 'calibrating' && !this.cal.length) { this.releaseSensors(); this.set({ status: 'failed', hint: { en: 'No compass data arrived. Try again, or use the demo mode.', ta: 'திசைகாட்டி தரவு வரவில்லை. மீண்டும் முயலுங்கள், அல்லது டெமோ முறையைப் பயன்படுத்துங்கள்.' } }); } }, 3000);
  }
  private onSample(s: MagSample) {
    if (!this.base) {
      this.calStart ||= s.t; this.cal.push(s);
      if (s.t - this.calStart >= CALIBRATE_MS) {
        const b = baselineOf(this.cal);
        if (!steady(b)) { this.cal = []; this.calStart = 0; this.set({ hint: { en: 'The phone moved. Hold it still…', ta: 'போன் அசைந்தது. அசையாமல் பிடியுங்கள்…' } }); return; }
        this.base = b;
        this.set({ status: 'running', hint: { en: 'Now slide the phone slowly, flat, without turning it.', ta: 'இப்போது போனை திருப்பாமல், தட்டையாக, மெதுவாக நகர்த்துங்கள்.' } });
      }
      return;
    }
    const a = anomaly(s, this.base);
    this.strengths.push(a.strength); this.lastVec = a.vec;
    this.recent.push(a.strength); if (this.recent.length > 10) this.recent.shift();
    const live = this.state.live, tr = this.state.trace!;
    live.strength = a.strength; live.vx = a.vec.x; live.vy = a.vec.y; live.peak = Math.max(live.peak ?? 0, a.strength);
    live.pole = a.vec.z >= 0 ? 1 : -1;
    tr.push(a.strength); if (tr.length > TRACE) tr.shift();
    this.touch();
  }
  poke(kind: string) {
    if (kind !== 'add' || this.state.status !== 'running' || !this.recent.length) return;
    const avg = this.recent.reduce((s, v) => s + v, 0) / this.recent.length; // the last half second, steadier than one reading
    this.points.push({ x: this.points.length + 1, y: avg });
    this.state.series = { field: [...this.points] };
    const fit = powerLaw(this.points);
    this.state.live.points = this.points.length; if (fit) this.state.live.exponent = fit.exponent;
    this.set({ result: fit ? { exponent: fit.exponent, r2: fit.r2, points: this.points.length } : this.state.result });
  }
  protected finish() {
    if (!this.base) { this.set({ status: 'idle' }); return; }
    const r = huntResult(this.strengths, this.base.noise);
    const metrics = { peak_ut: r.peak_ut, noise_ut: r.noise_ut, snr: r.snr, pole: this.lastVec.z >= 0 ? 1 : -1 };
    const g = failedGate(this.ctx.spec, metrics);
    if (g && !this.points.length) { this.set({ status: 'failed', hint: g.message, result: metrics }); return; }
    this.set({ status: 'done', result: { ...this.state.result, ...metrics }, trials: g ? this.state.trials : [...this.state.trials, metrics], hint: undefined });
  }
}

/** Demo: a hidden magnet. 0-3 s the phone is far away (calibration), 3-10 s it approaches, then it recedes 1 cm per second. */
function simulator(emit: (s: MagSample) => void) {
  const earth = { x: 18, y: -6, z: -38 }, t0 = performance.now();
  const id = window.setInterval(() => {
    const t = ((performance.now() - t0) / 1000) % 26;
    const d = t < 3 ? 90 : t < 10 ? 40 - (38 * (t - 3)) / 7 : 2 + (t - 10);
    const off = t < 3 ? 0 : 6 * Math.max(0, 1 - Math.abs(t - 8) / 4);
    const b = dipoleField(640, off, 0, Math.max(d, 1.5));
    const n = () => (Math.random() - 0.5) * 0.5;
    const s = { x: earth.x + b.x + n(), y: earth.y + b.y + n(), z: earth.z + b.z + n() };
    emit({ t: performance.now(), ...s, mag: Math.hypot(s.x, s.y, s.z) });
  }, 50);
  return () => clearInterval(id);
}

const mod: ExperimentModule = {
  createMeasurer: (ctx) => new MagnetMeasurer(ctx),
  createScene: () => new MagnetScene(),
  minTrials: 1,
  actions: [{ id: 'add', label: { en: 'Add point', ta: 'புள்ளி சேர்' } }],
  record(state, lang: Lang) {
    const r = state.trials[state.trials.length - 1], e = state.result;
    const out: string[] = [];
    if (r) out.push(lang === 'ta' ? `வலிமையான புலம்: ${r.peak_ut!.toFixed(1)} µT (பின்னணி இரைச்சல் ${r.noise_ut!.toFixed(2)} µT)` : `Strongest field: ${r.peak_ut!.toFixed(1)} µT (background noise ${r.noise_ut!.toFixed(2)} µT)`);
    if (e?.exponent !== undefined) out.push(lang === 'ta' ? `புலம் ∝ தூரம்^${e.exponent.toFixed(1)} (சிறிய காந்தத்துக்கு எதிர்பார்ப்பு ≈ −3)` : `Field ∝ distance^${e.exponent.toFixed(1)} (a small magnet should give about −3)`);
    if (!out.length) out.push(lang === 'ta' ? 'இன்னும் அளவீடு இல்லை.' : 'No measurement yet.');
    return out;
  },
};
export default mod;
