import type { ExperimentModule, MeasureContext } from '../../../engine/module';
import { BaseMeasurer } from '../../../engine/measurer';
import { failedGate } from '../../../engine/gates';
import type { Lang } from '../../../engine/spec';
import type { MotionSample } from '../../../physics/period';
import { FS, analyseBreathing } from './measure';
import { BreathingScene } from './scene';

const AUTO_S = 60, LIVE_S = 12;
const T = (en: string, ta: string) => ({ en, ta });

class BreathMeasurer extends BaseMeasurer {
  private ts: number[] = []; private acc: { x: number; y: number; z: number }[] = []; private lastLive = 0; private wait = 0; private t0 = 0;
  constructor(private ctx: MeasureContext) { super(); ctx.sensors.setSim('motion', simulate); }
  async start() {
    this.ts = []; this.acc = []; this.lastLive = 0; this.t0 = 0; this.state = { ...this.state, live: {}, trace: [] };
    this.set({ status: 'running', hint: T('Breathe calmly. Do not talk or move.', 'அமைதியாக மூச்சு விடுங்கள். பேசவோ அசையவோ வேண்டாம்.') });
    this.hold(this.ctx.sensors.on('motion', (s) => this.onSample(s)));
    this.wait = window.setTimeout(() => { if (!this.ts.length) { this.releaseSensors(); this.set({ status: 'failed', hint: T('No motion data. Use the demo mode, or check the sensor permission.', 'இயக்கத் தரவு இல்லை. டெமோ முறை, அல்லது அனுமதியைப் பாருங்கள்.') }); } }, 2500);
  }
  private onSample(s: MotionSample) {
    if (!s.acc) return;
    this.t0 ||= s.t; this.ts.push(s.t); this.acc.push(s.acc);
    const secs = (s.t - this.t0) / 1000; this.state.live.seconds = secs;
    if (secs > 6 && s.t - this.lastLive > 250) {
      this.lastLive = s.t;
      const cut = this.ts.findIndex((t) => s.t - t <= LIVE_S * 1000 * 2.5), a = analyseBreathing(this.ts.slice(cut), this.acc.slice(cut));
      if (a && a.signal.length) {
        const sig = a.signal, mx = Math.max(1e-6, ...sig.slice(-100).map(Math.abs));
        this.state.live.breath = Math.max(-1, Math.min(1, sig[sig.length - 1]! / mx)); this.state.live.breaths = a.breaths;
        this.state.trace = sig.slice(-600).map((v) => v / mx);
        if (secs > 20 && Number.isFinite(a.bpm) && a.quality > 0.6) this.state.live.bpm = a.bpm;
      }
      this.touch();
    }
    if (secs >= AUTO_S) this.stop();
  }
  protected finish() {
    clearTimeout(this.wait);
    const a = this.ts.length > FS * 12 ? analyseBreathing(this.ts, this.acc) : null;
    if (!a) { this.set({ status: 'failed', hint: this.ctx.spec.gates[0]!.message }); return; }
    const m = { bpm: a.bpm, quality: a.quality, breaths: a.breaths, motion: a.motion, amplitude: a.amplitude, seconds: a.seconds };
    const g = failedGate(this.ctx.spec, m);
    if (g) { this.set({ status: 'failed', hint: g.message, result: m }); return; }
    this.set({ status: 'done', hint: undefined, result: m, trials: [...this.state.trials, m], trace: a.signal.map((v) => v / (Math.max(...a.signal.map(Math.abs)) || 1)) });
  }
}

/** Demo: a person breathing calmly at 14 a minute with a little sensor noise. */
export function simulate(emit: (s: MotionSample) => void) {
  const t0 = performance.now(), id = window.setInterval(() => {
    const t = (performance.now() - t0) / 1000, b = Math.sin((2 * Math.PI * 14 * t) / 60), n = () => (Math.random() - 0.5) * 0.02;
    emit({ t: performance.now(), rot: null, acc: { x: 0.008 * b + n(), y: 0.024 * b + n(), z: 9.81 + 0.08 * b + n() } });
  }, 20);
  return () => clearInterval(id);
}

const mod: ExperimentModule = {
  createMeasurer: (ctx) => new BreathMeasurer(ctx),
  createScene: () => new BreathingScene(),
  minTrials: 1,
  record(state, lang: Lang) {
    const ta = lang === 'ta', out = state.trials.map((t, i) => (ta ? `${i + 1}. ${t.bpm!.toFixed(0)} மூச்சு/நிமிடம் (${t.breaths} எண்ணப்பட்டன, ${t.seconds!.toFixed(0)} வி)` : `${i + 1}. ${t.bpm!.toFixed(0)} breaths a minute (${t.breaths} counted over ${t.seconds!.toFixed(0)} s)`));
    if (state.trials.length >= 2) { const d = state.trials[state.trials.length - 1]!.bpm! - state.trials[0]!.bpm!; out.push(ta ? `மாற்றம்: ${d >= 0 ? '+' : ''}${d.toFixed(0)}` : `Change: ${d >= 0 ? '+' : ''}${d.toFixed(0)}`); }
    return out.length ? out : [ta ? 'இன்னும் அளவீடு இல்லை.' : 'No measurement yet.'];
  },
};
export default mod;
