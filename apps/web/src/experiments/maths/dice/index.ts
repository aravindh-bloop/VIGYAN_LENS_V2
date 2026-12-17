import type { ExperimentModule, MeasureContext } from '../../../engine/module';
import { BaseMeasurer } from '../../../engine/measurer';
import { failedGate } from '../../../engine/gates';
import type { Lang } from '../../../engine/spec';
import type { MotionSample } from '../../../physics/period';
import { G, ShakeDetector, lawCurve, rollDie, tally } from './measure';
import { DiceScene } from './scene';

class DiceMeasurer extends BaseMeasurer {
  private rolls: number[] = []; private det = new ShakeDetector(); private id = 0;
  constructor(private ctx: MeasureContext) { super(); ctx.sensors.setSim('motion', simulator); }
  async start() {
    this.det.reset();
    this.set({ status: 'running', hint: { en: 'Shake the phone like a dice cup, or tap Roll.', ta: 'போனை பகடைக் கிண்ணம் போலக் குலுக்குங்கள், அல்லது உருட்டு தட்டுங்கள்.' } });
    this.hold(this.ctx.sensors.on('motion', (s: MotionSample) => { if (s.acc && this.det.push(s.acc, s.t)) this.roll(); }));
  }
  private roll(n = 1) {
    for (let k = 0; k < n; k++) this.rolls.push(rollDie());
    const t = tally(this.rolls);
    this.id++;
    Object.assign(this.state.live, { rolls: t.n, last: this.rolls[this.rolls.length - 1]!, rollId: this.id, maxDev: t.maxDev });
    this.state.series = { freq: t.freq.map((y, x) => ({ x, y })), counts: t.counts.map((y, x) => ({ x, y })), law: lawCurve(this.rolls, 6) };
    this.set({ hint: undefined });
  }
  poke(kind: string) {
    if (this.state.status !== 'running') return;
    if (kind === 'roll') this.roll(); else if (kind === 'fast') this.roll(50);
  }
  protected finish() {
    const t = tally(this.rolls);
    const m = { rolls: t.n, maxDev: t.maxDev, chi2: t.chi2, sixes: t.counts[5]!, sixFreq: t.freq[5]! };
    const g = failedGate(this.ctx.spec, m);
    this.set(g ? { status: 'failed', hint: g.message, result: m } : { status: 'done', hint: undefined, result: m, trials: [...this.state.trials, m] });
  }
}

/** Demo: a person shaking a dice cup every three seconds. */
function simulator(emit: (s: MotionSample) => void) {
  const t0 = performance.now();
  const id = window.setInterval(() => {
    const t = (performance.now() - t0) / 1000, ph = t % 3, shaking = ph < 0.8;
    const a = shaking ? 16 * Math.sin(ph * 2 * Math.PI * 4) : 0;
    emit({ t: performance.now(), rot: null, acc: { x: 0.05, y: a, z: G + 0.05 * Math.sin(t) } });
  }, 20);
  return () => clearInterval(id);
}

const mod: ExperimentModule = {
  createMeasurer: (ctx) => new DiceMeasurer(ctx),
  createScene: () => new DiceScene(),
  minTrials: 1,
  actions: [{ id: 'roll', label: { en: 'Roll', ta: 'உருட்டு' } }, { id: 'fast', label: { en: 'Fast roll ×50 (virtual)', ta: 'விரைவு உருட்டு ×50 (மெய்நிகர்)' } }],
  record(state, lang: Lang) {
    const t = state.trials[state.trials.length - 1];
    if (!t) return [lang === 'ta' ? 'இன்னும் அளவீடு இல்லை.' : 'No measurement yet.'];
    return lang === 'ta'
      ? [`${t.rolls} உருட்டல்; ஆறுகள் ${t.sixes} (${(t.sixFreq! * 100).toFixed(1)}%, கோட்பாடு 16.7%)`, `1/6-இலிருந்து அதிகபட்ச விலகல்: ${(t.maxDev! * 100).toFixed(1)} சதவீத புள்ளிகள்`]
      : [`${t.rolls} rolls; sixes ${t.sixes} (${(t.sixFreq! * 100).toFixed(1)}%, theory 16.7%)`, `Largest gap from 1/6: ${(t.maxDev! * 100).toFixed(1)} percentage points`];
  },
};
export default mod;
