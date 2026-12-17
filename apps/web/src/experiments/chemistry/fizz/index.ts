import type { ExperimentModule, MeasureContext } from '../../../engine/module';
import { BaseMeasurer } from '../../../engine/measurer';
import { failedGate } from '../../../engine/gates';
import type { Lang } from '../../../engine/spec';
import type { MicFrame } from '../../../sensors/service';
import { FizzTracker, bandDb, floorOf } from './measure';
import { FizzScene } from './scene';

const QUIET_S = 1.5, MAX_S = 150;
const T = (en: string, ta: string) => ({ en, ta });

class FizzMeasurer extends BaseMeasurer {
  private quiet: number[] = []; private t0 = 0; private tracker: FizzTracker | null = null; private spread = 0; private floor = 0; private limit = 0; private lastT = 0;
  constructor(private ctx: MeasureContext) { super(); ctx.sensors.setSim('mic', (emit) => simulate(emit, () => this.ctx.params.ml ?? 20)); }
  async start() {
    this.quiet = []; this.t0 = 0; this.tracker = null; this.state = { ...this.state, live: {} };
    this.set({ status: 'calibrating', hint: T('Quiet, please: listening to the room…', 'அமைதி: அறையைக் கேட்கிறோம்…') });
    this.hold(this.ctx.sensors.on('mic', (f) => this.onFrame(f)));
    this.limit = window.setTimeout(() => { if (this.state.status === 'calibrating' && !this.quiet.length) { this.releaseSensors(); this.set({ status: 'failed', hint: T('No microphone sound. Allow the microphone, or use the demo mode.', 'மைக் ஒலி இல்லை. மைக் அனுமதியுங்கள், அல்லது டெமோ முறையைப் பயன்படுத்துங்கள்.') }); } }, 3500);
  }
  private onFrame(f: MicFrame) {
    const t = f.t / 1000, db = bandDb(f.spectrum, f.binHz); this.t0 ||= t; this.lastT = t;
    if (!this.tracker) {
      this.quiet.push(db);
      if (t - this.t0 >= QUIET_S) {
        const fl = floorOf(this.quiet); this.floor = fl.level; this.spread = fl.spread;
        const g = failedGate(this.ctx.spec, { spread: fl.spread, peak: 99, duration: 99 });
        if (g) { this.releaseSensors(); this.set({ status: 'failed', hint: g.message }); return; }
        this.tracker = new FizzTracker(fl.level); this.t0 = t;
        this.set({ status: 'running', hint: T('Now pour in the vinegar.', 'இப்போது வினிகரை ஊற்றுங்கள்.') });
      }
      return;
    }
    const sm = this.tracker.push(db, t); this.state.live.fizz = sm; this.state.live.elapsed = t - this.t0;
    this.touch();
    if (this.tracker.finished || t - this.t0 > MAX_S) this.stop();
  }
  protected finish() {
    clearTimeout(this.limit);
    const r = this.tracker?.result(this.lastT);
    if (!r) { this.set({ status: 'failed', hint: this.ctx.spec.gates[1]!.message }); return; }
    const m = { ml: this.ctx.params.ml ?? 20, peak: r.peakDb, area: r.area, duration: r.duration, spread: this.spread, finished: r.finished ? 1 : 0 };
    const g = failedGate(this.ctx.spec, m);
    if (g) { this.set({ status: 'failed', hint: g.message, result: m }); return; }
    const n = this.state.trials.length;
    this.set({ status: 'done', hint: undefined, result: m, trials: [...this.state.trials, m], series: { ...this.state.series, [`c${n}`]: this.tracker!.curve.slice() } });
  }
}

/** Demo: a quiet room for 3 s, then a fizz whose size and length follow the vinegar amount (more vinegar, bigger and longer). */
export function simulate(emit: (f: MicFrame) => void, ml: () => number) {
  const t0 = performance.now(), binHz = 48000 / 2048, time = new Float32Array(2048), k = ml() / 20, tau = 4 + 3 * k, size = 8 + 12 * k;
  const id = window.setInterval(() => {
    const t = (performance.now() - t0) / 1000, fz = t < 3 ? 0 : size * Math.exp(-(t - 3) / tau), spectrum = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const f = i * binHz, inBand = f >= 2000 && f <= 8000; spectrum[i] = -85 + (Math.random() - 0.5) * 2 + (inBand ? 10 * Math.log10(1 + fz) : 0) ; }
    emit({ t: performance.now(), rms: 0.001, db: -60, peakHz: null, peakDb: -90, spectrum, binHz, sampleRate: 48000, time });
  }, 50);
  return () => clearInterval(id);
}

const mod: ExperimentModule = {
  createMeasurer: (ctx) => new FizzMeasurer(ctx),
  createScene: () => new FizzScene(),
  minTrials: 2,
  params: [{ key: 'ml', label: { en: 'Vinegar for this trial', ta: 'இந்த முயற்சிக்கான வினிகர்' }, unit: 'ml', min: 5, max: 100, step: 5, start: 20 }],
  record(state, lang: Lang) {
    const ta = lang === 'ta', out = state.trials.map((t, i) => (ta ? `${i + 1}. ${t.ml} மி.லி வினிகர்: நீடித்தது ${t.duration!.toFixed(0)} வி, உச்சம் ${t.peak!.toFixed(0)} dB, மொத்தம் ${t.area!.toFixed(0)}` : `${i + 1}. ${t.ml} ml vinegar: lasted ${t.duration!.toFixed(0)} s, peak ${t.peak!.toFixed(0)} dB, total ${t.area!.toFixed(0)}`));
    if (state.trials.length >= 2) { const a = state.trials[0]!, b = state.trials[1]!; out.push(ta ? `மொத்த குமிழ் விகிதம் ${(b.area! / a.area!).toFixed(1)} மடங்கு (வினிகர் ${(b.ml! / a.ml!).toFixed(1)} மடங்கு)` : `Total fizz ratio ${(b.area! / a.area!).toFixed(1)}× (vinegar ${(b.ml! / a.ml!).toFixed(1)}×)`); }
    out.push(ta ? 'குறிப்பு: மைக் ஒலி மதிப்பீடு, வாயுவின் அளவல்ல.' : 'Note: the microphone gives an estimate of the rate from sound, not the amount of gas.');
    return state.trials.length ? out : [ta ? 'இன்னும் அளவீடு இல்லை.' : 'No measurement yet.'];
  },
};
export default mod;
