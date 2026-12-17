import type { ExperimentModule, MeasureContext } from '../../../engine/module';
import { BaseMeasurer } from '../../../engine/measurer';
import { failedGate } from '../../../engine/gates';
import type { Lang } from '../../../engine/spec';
import type { MicFrame } from '../../../sensors/service';
import { LOUD_ABOVE_DB, PitchTracker, bandLevels, noiseFloor, toneSpectrum } from './measure';
import { SoundScene } from './scene';

const QUIET_MS = 1200;

class SoundMeasurer extends BaseMeasurer {
  private quiet: number[] = []; private t0 = 0; private tracker: PitchTracker | null = null; private floor = -90; private peakDb = -120;
  constructor(private ctx: MeasureContext) { super(); ctx.sensors.setSim('mic', simulator); }
  async start() {
    this.quiet = []; this.t0 = 0; this.tracker = null; this.peakDb = -120;
    this.state = { ...this.state, live: {}, trace: [] };
    this.set({ status: 'calibrating', hint: { en: 'Quiet, please: listening to the room…', ta: 'அமைதி, அறையைக் கேட்கிறோம்…' } });
    this.hold(this.ctx.sensors.on('mic', (f) => this.onFrame(f)));
    window.setTimeout(() => { if (this.state.status === 'calibrating' && !this.quiet.length) { this.releaseSensors(); this.set({ status: 'failed', hint: { en: 'No microphone sound. Allow the microphone, or use the demo mode.', ta: 'மைக் ஒலி இல்லை. மைக் அனுமதியுங்கள், அல்லது டெமோ முறையைப் பயன்படுத்துங்கள்.' } }); } }, 3500);
  }
  private onFrame(f: MicFrame) {
    this.t0 ||= f.t;
    this.state.trace = bandLevels(f.spectrum, f.binHz);
    if (!this.tracker) {
      this.quiet.push(f.db);
      if (f.t - this.t0 >= QUIET_MS) { this.floor = noiseFloor(this.quiet); this.tracker = new PitchTracker(this.floor); this.set({ status: 'running', hint: { en: 'Now hum one steady note and hold it. Tap Stop when done.', ta: 'இப்போது ஒரே ஸ்வரத்தை நிறுத்தாமல் முனுமுனுங்கள். முடிந்ததும் நிறுத்து தட்டுங்கள்.' } }); }
      this.touch(); return;
    }
    const hz = this.tracker.push({ peakHz: f.peakHz, db: f.db, peakDb: f.peakDb });
    this.peakDb = Math.max(this.peakDb, f.db);
    this.state.live.db = f.db; this.state.live.floor = this.floor;
    if (hz) this.state.live.hz = hz; else if (f.db < this.floor + LOUD_ABOVE_DB) delete this.state.live.hz;
    this.touch();
  }
  protected finish() {
    const r = this.tracker?.result();
    if (!r) { this.set({ status: 'failed', hint: this.ctx.spec.gates[0]!.message }); return; }
    const m = { hz: r.hz, db: r.db, cents: r.cents, steady: r.steady, snr_db: r.db - this.floor, floor_db: this.floor };
    const g = failedGate(this.ctx.spec, m);
    this.set(g ? { status: 'failed', hint: g.message, result: m } : { status: 'done', hint: undefined, result: m, trials: [...this.state.trials, m] });
  }
}

/** Demo: a person humming one steady note after a second and a half of quiet: 220 Hz the first time, 330 Hz the next (a fifth higher). */
let runs = 0;
function simulator(emit: (f: MicFrame) => void) {
  const note = runs++ % 2 === 0 ? 220 : 330, t0 = performance.now(), rate = 48000, binHz = rate / 2048, time = new Float32Array(2048);
  const id = window.setInterval(() => {
    const s = ((performance.now() - t0) / 1000) % 12, hz = s > 1.5 && s < 8 ? note : 0;
    const spectrum = hz ? toneSpectrum(hz * (1 + (Math.random() - 0.5) * 0.006), binHz, 1024) : new Float32Array(1024).fill(-95 + (Math.random() - 0.5) * 3);
    const db = hz ? -28 + (Math.random() - 0.5) * 2 : -72 + (Math.random() - 0.5);
    emit({ t: performance.now(), rms: 10 ** (db / 20), db, peakHz: hz ? hz * (1 + (Math.random() - 0.5) * 0.006) : null, peakDb: hz ? -35 : -95, spectrum, binHz, sampleRate: rate, time });
  }, 50);
  return () => clearInterval(id);
}

const mod: ExperimentModule = {
  createMeasurer: (ctx) => new SoundMeasurer(ctx),
  createScene: () => new SoundScene(),
  minTrials: 2,
  record(state, lang: Lang) {
    const ta = lang === 'ta', out = state.trials.map((t, i) => (ta ? `${i + 1}. ${t.hz!.toFixed(0)} Hz, ${t.db!.toFixed(0)} dB` : `${i + 1}. ${t.hz!.toFixed(0)} Hz, ${t.db!.toFixed(0)} dB`));
    if (state.trials.length >= 2) { const a = state.trials[0]!.hz!, b = state.trials[1]!.hz!; out.push(ta ? `விகிதம் ${(Math.max(a, b) / Math.min(a, b)).toFixed(2)} (ஓர் அட்டவ் = 2)` : `Ratio ${(Math.max(a, b) / Math.min(a, b)).toFixed(2)} (an octave is 2)`); }
    return out.length ? out : [ta ? 'இன்னும் அளவீடு இல்லை.' : 'No measurement yet.'];
  },
};
export default mod;
