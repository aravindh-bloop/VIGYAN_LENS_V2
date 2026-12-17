import type { ExperimentModule, MeasureContext } from '../../../engine/module';
import { BaseMeasurer } from '../../../engine/measurer';
import { failedGate } from '../../../engine/gates';
import type { Lang } from '../../../engine/spec';
import type { MotionSample } from '../../../physics/period';
import { consistency, heightError, heightFrom, pitchDeg, settle } from './measure';
import { ClinometerScene } from './scene';

const KEEP = 20; // readings: 0.4 s at 50 Hz

class ClinoMeasurer extends BaseMeasurer {
  private recent: number[] = []; private smooth = NaN;
  constructor(private ctx: MeasureContext) { super(); ctx.sensors.setSim('motion', simulator); }
  async start() {
    this.recent = []; this.smooth = NaN;
    this.set({ status: 'running', live: {}, hint: { en: 'Sight along the top edge, hold steady, then tap Lock angle.', ta: 'மேல் விளிம்பு வழியே பாருங்கள், நிலையாக வைத்து, கோணத்தைப் பூட்டு தட்டுங்கள்.' } });
    this.hold(this.ctx.sensors.on('motion', (s) => this.onSample(s)));
    window.setTimeout(() => { if (this.state.status === 'running' && !this.recent.length) { this.releaseSensors(); this.set({ status: 'failed', hint: { en: 'No motion data. Use the demo mode, or check the sensor permission.', ta: 'இயக்கத் தரவு இல்லை. டெமோ முறையைப் பயன்படுத்துங்கள், அல்லது அனுமதியைப் பாருங்கள்.' } }); } }, 2500);
  }
  private onSample(s: MotionSample) {
    if (!s.acc) return;
    const a = pitchDeg(s.acc);
    this.smooth = Number.isNaN(this.smooth) ? a : this.smooth + (a - this.smooth) * 0.25;
    this.recent.push(a); if (this.recent.length > KEEP) this.recent.shift();
    const st = settle(this.recent);
    Object.assign(this.state.live, { angle: this.smooth, spread: st.spread });
    const d = this.ctx.params.distance ?? 10, eye = this.ctx.params.eye ?? 1.2;
    this.state.live.height = heightFrom(d, this.smooth, eye);
    this.touch();
  }
  poke(kind: string) { if (kind === 'lock' && this.state.status === 'running' && this.recent.length >= 10) this.stop(); }
  protected finish() {
    const st = settle(this.recent), d = this.ctx.params.distance ?? 10, eye = this.ctx.params.eye ?? 1.2, truth = this.ctx.params.truth ?? 0;
    const height = heightFrom(d, st.angle, eye);
    const m: Record<string, number> = { angle: st.angle, spread: st.spread, distance: d, eye, height, error: heightError(d, st.angle), truth };
    const g = failedGate(this.ctx.spec, m);
    this.set(g ? { status: 'failed', hint: g.message, result: m } : { status: 'done', hint: undefined, result: m, trials: [...this.state.trials, m] });
  }
}

/** Demo: a person sighting the top of a 9 m tree from where they stand: 38° with a slight hand tremor. */
function simulator(emit: (s: MotionSample) => void) {
  const id = window.setInterval(() => {
    const t = performance.now() / 1000, deg = 38 + 0.35 * Math.sin(t * 5.1) + 0.2 * Math.sin(t * 9.7) + (Math.random() - 0.5) * 0.15, r = (deg * Math.PI) / 180;
    emit({ t: performance.now(), rot: null, acc: { x: 0.02, y: 9.81 * Math.sin(r), z: 9.81 * Math.cos(r) } });
  }, 20);
  return () => clearInterval(id);
}

const mod: ExperimentModule = {
  createMeasurer: (ctx) => new ClinoMeasurer(ctx),
  createScene: () => new ClinometerScene(),
  minTrials: 1,
  actions: [{ id: 'lock', label: { en: 'Lock angle', ta: 'கோணத்தைப் பூட்டு' } }],
  params: [
    { key: 'distance', label: { en: 'Distance to the foot of the object', ta: 'பொருளின் அடிவரை தூரம்' }, unit: 'm', min: 1, max: 60, step: 0.5, start: 10 },
    { key: 'eye', label: { en: 'Height of your eyes', ta: 'உங்கள் கண் உயரம்' }, unit: 'm', min: 0.8, max: 1.9, step: 0.05, start: 1.2 },
    { key: 'truth', label: { en: 'True height, if you know it (0 = unknown)', ta: 'உண்மை உயரம் தெரிந்தால் (0 = தெரியாது)' }, unit: 'm', min: 0, max: 80, step: 0.5, start: 0 },
  ],
  record(state, lang: Lang) {
    const ta = lang === 'ta', out: string[] = [];
    state.trials.forEach((t, i) => out.push(ta ? `${i + 1}. தூரம் ${t.distance} மீ, கோணம் ${t.angle!.toFixed(1)}° → உயரம் ${t.height!.toFixed(1)} மீ (± ${t.error!.toFixed(1)})` : `${i + 1}. distance ${t.distance} m, angle ${t.angle!.toFixed(1)}° → height ${t.height!.toFixed(1)} m (± ${t.error!.toFixed(1)})`));
    if (state.trials.length > 1) { const c = consistency(state.trials.map((t) => t.height!)); out.push(ta ? `சராசரி ${c.mean.toFixed(1)} மீ; வேறுபாடு ${c.spreadPct.toFixed(0)}%` : `Average ${c.mean.toFixed(1)} m; spread ${c.spreadPct.toFixed(0)}%`); }
    const t = state.trials.find((x) => x.truth! > 0);
    if (t) out.push(ta ? `உண்மை உயரம் ${t.truth} மீ: பிழை ${(Math.abs(t.height! - t.truth!) / t.truth! * 100).toFixed(0)}%` : `True height ${t.truth} m: error ${(Math.abs(t.height! - t.truth!) / t.truth! * 100).toFixed(0)}%`);
    return out.length ? out : [ta ? 'இன்னும் அளவீடு இல்லை.' : 'No measurement yet.'];
  },
};
export default mod;
