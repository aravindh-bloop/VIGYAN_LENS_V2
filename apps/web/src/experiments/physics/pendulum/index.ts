import type { ExperimentModule, MeasureContext } from '../../../engine/module';
import { BaseMeasurer } from '../../../engine/measurer';
import { failedGate } from '../../../engine/gates';
import type { Lang } from '../../../engine/spec';
import type { MotionSample } from '../../../physics/period';
import { simulatePendulum } from '../../../physics/simulate';
import { dominantAxis, lawFromTrials, trialFromSamples } from './measure';
import { PendulumScene } from './scene';

const RECORD_S = 12, FAIL_TEXT: Record<string, { en: string; ta: string }> = {
  'no-swings': { en: 'No swinging was detected. Pull the phone a little aside, let go, and keep your hands away.', ta: 'ஆட்டம் எதுவும் கண்டறியப்படவில்லை. போனை சிறிது இழுத்து விட்டு, கைகளை விலக்கி வையுங்கள்.' },
  'too-few-swings': { en: 'Not enough swings were recorded. Let it swing for the whole time.', ta: 'போதிய ஆட்டங்கள் பதிவாகவில்லை. முழு நேரமும் ஆடட்டும்.' },
  'too-irregular': { en: 'The swings were uneven (the phone may have twisted or bumped). Swing it gently in one plane.', ta: 'ஆட்டங்கள் சீராக இல்லை (போன் முறுக்கியிருக்கலாம்). ஒரே தளத்தில் மெதுவாக ஆட்டுங்கள்.' },
  'no-sensor': { en: 'The phone sent no motion data. Check the sensor permission, or use the demo mode.', ta: 'போன் இயக்கத் தரவு அனுப்பவில்லை. அனுமதியைப் பாருங்கள், அல்லது டெமோ முறையைப் பயன்படுத்துங்கள்.' },
};

class PendulumMeasurer extends BaseMeasurer {
  private samples: MotionSample[] = []; private t0 = 0; private win: { beta: number; gamma: number; alpha: number }[] = []; private limit = 0;
  constructor(private ctx: MeasureContext) { super(); ctx.sensors.setSim('motion', (emit) => this.simulate(emit)); }
  async start() {
    this.samples = []; this.t0 = 0; this.win = [];
    this.state = { ...this.state, trace: [], live: { remaining: RECORD_S } };
    this.set({ status: 'running', hint: { en: 'Pull it aside, let go, and keep your hands away.', ta: 'பக்கமாக இழுத்து விட்டு, கைகளை விலக்கி வையுங்கள்.' } });
    this.hold(this.ctx.sensors.on('motion', (s) => this.onSample(s)));
    this.limit = window.setTimeout(() => { if (this.state.status === 'running') this.stop(); }, RECORD_S * 1000 + 300);
    window.setTimeout(() => { if (this.state.status === 'running' && !this.samples.length) { this.releaseSensors(); this.set({ status: 'failed', hint: FAIL_TEXT['no-sensor'] }); } }, 2500);
  }
  private onSample(s: MotionSample) {
    this.t0 ||= s.t; this.samples.push(s);
    if (s.rot) { this.win.push(s.rot); if (this.win.length > 100) this.win.shift(); }
    const tr = this.state.trace!;
    if (s.rot && this.win.length > 10) { tr.push(s.rot[dominantAxis(this.win)]); if (tr.length > 200) tr.shift(); }
    this.state.live.remaining = Math.max(0, RECORD_S - (s.t - this.t0) / 1000);
    this.touch();
    if (s.t - this.t0 >= RECORD_S * 1000) this.stop();
  }
  protected finish() {
    clearTimeout(this.limit);
    const length = this.ctx.params.length ?? 30;
    const r = trialFromSamples(this.samples, length);
    if (!r.ok) { this.set({ status: 'failed', hint: FAIL_TEXT[r.reason] ?? FAIL_TEXT['too-irregular'] }); return; }
    const g = failedGate(this.ctx.spec, r.metrics);
    if (g) { this.set({ status: 'failed', hint: g.message, result: r.metrics }); return; }
    const others = this.state.trials.filter((t) => t.length !== length);
    const trials = [...others, r.metrics].sort((a, b) => a.length! - b.length!);
    const law = lawFromTrials(trials);
    this.set({ status: 'done', hint: undefined, trials, result: law.ok ? { ...r.metrics, k: law.k, gFit: law.g, g: law.g } : r.metrics });
  }
  /** Demo: a swinging phone of the entered length (the same generator the unit tests use). */
  private simulate(emit: (s: MotionSample) => void) {
    const data = simulatePendulum({ lengthCm: this.ctx.params.length ?? 30, durationS: RECORD_S + 2, amplitudeDeg: 12, seed: Math.floor(Math.random() * 1e6) });
    const t0 = performance.now(), base = data[0]!.t; let i = 0;
    const id = window.setInterval(() => { const now = performance.now() - t0; while (i < data.length && data[i]!.t - base <= now) { emit({ ...data[i]!, t: t0 + data[i]!.t - base }); i++; } }, 16);
    return () => clearInterval(id);
  }
}

const mod: ExperimentModule = {
  createMeasurer: (ctx) => new PendulumMeasurer(ctx),
  createScene: () => new PendulumScene(),
  minTrials: 2,
  params: [{ key: 'length', label: { en: 'String length (hook to the middle of the phone)', ta: 'நூல் நீளம் (கொக்கியிலிருந்து போனின் நடு வரை)' }, unit: 'cm', min: 10, max: 120, step: 5, start: 30 }],
  record(state, lang: Lang) {
    const ta = lang === 'ta', out = state.trials.map((t) => (ta ? `L = ${t.length} செ.மீ → T = ${t.period!.toFixed(2)} ± ${t.uncertainty!.toFixed(2)} s (சூத்திரம் ${t.predicted!.toFixed(2)} s)` : `L = ${t.length} cm → T = ${t.period!.toFixed(2)} ± ${t.uncertainty!.toFixed(2)} s (formula ${t.predicted!.toFixed(2)} s)`));
    const law = lawFromTrials(state.trials);
    if (law.ok) out.push(ta ? `உங்கள் அளவீடுகளிலிருந்து g = ${law.g.toFixed(2)} m/s² (பாடப்புத்தகம் 9.8; பிழை ${law.errorPct.toFixed(0)}%)` : `From your measurements g = ${law.g.toFixed(2)} m/s² (textbook 9.8; error ${law.errorPct.toFixed(0)}%)`);
    return out.length ? out : [ta ? 'இன்னும் அளவீடு இல்லை.' : 'No measurement yet.'];
  },
};
export default mod;
