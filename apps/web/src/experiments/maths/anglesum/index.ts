import type { ExperimentModule, MeasureContext } from '../../../engine/module';
import { BaseMeasurer } from '../../../engine/measurer';
import { failedGate } from '../../../engine/gates';
import type { Lang } from '../../../engine/spec';
import type { MotionSample } from '../../../physics/period';
import { YawTracker, estimateBias, triangleFromTurns } from './measure';
import { AngleSumScene } from './scene';

const T = (en: string, ta: string) => ({ en, ta });
const CAL_MS = 1500;
const STEP = [T('Lay the phone along side 1 and tap Lock.', 'போனை பக்கம் 1 வழியே வைத்து பூட்டு தட்டுங்கள்.'), T('Turn it along side 2 and tap Lock.', 'பக்கம் 2 வழியே திருப்பி பூட்டு தட்டுங்கள்.'), T('Turn it along side 3 and tap Lock.', 'பக்கம் 3 வழியே திருப்பி பூட்டு தட்டுங்கள்.'), T('Turn back along side 1 and tap Lock.', 'மீண்டும் பக்கம் 1 வழியே திருப்பி பூட்டு தட்டுங்கள்.')];

class AngleMeasurer extends BaseMeasurer {
  private cal: number[] = []; private t0 = 0; private yaw: YawTracker | null = null; private turns: number[] = []; private locks = 0; private noise = 0;
  constructor(private ctx: MeasureContext) { super(); ctx.sensors.setSim('motion', (emit) => simulate(emit, () => this.locks)); }
  async start() {
    this.cal = []; this.t0 = 0; this.yaw = null; this.turns = []; this.locks = 0; this.state = { ...this.state, live: { locks: 0, turn: 0 } };
    this.set({ status: 'calibrating', hint: T('Keep the phone still on the table…', 'போனை மேசையில் அசையாமல் வையுங்கள்…') });
    this.hold(this.ctx.sensors.on('motion', (s) => this.onSample(s)));
    window.setTimeout(() => { if (this.state.status === 'calibrating' && !this.cal.length) { this.releaseSensors(); this.set({ status: 'failed', hint: T('No gyroscope data. Use the demo mode, or check the sensor permission.', 'கைரோ தரவு இல்லை. டெமோ முறை, அல்லது அனுமதியைப் பாருங்கள்.') }); } }, 2500);
  }
  private onSample(s: MotionSample) {
    if (!s.rot) return;
    const rate = s.rot.alpha; // turning about the vertical, deg/s (the phone lies flat)
    this.t0 ||= s.t;
    if (!this.yaw) {
      this.cal.push(rate);
      if (s.t - this.t0 >= CAL_MS) {
        const b = estimateBias(this.cal); this.noise = b.noise;
        const g = failedGate(this.ctx.spec, { noise: b.noise, sameWay: 1, minExt: 90, maxExt: 90, sumErr: 0 });
        if (g) { this.releaseSensors(); this.set({ status: 'failed', hint: g.message }); return; }
        this.yaw = new YawTracker(b.bias); this.set({ status: 'running', hint: STEP[0] });
      }
      return;
    }
    this.yaw.push(s.t, rate); this.state.live.turn = this.yaw.angle; this.touch();
  }
  poke(kind: string) {
    if (kind !== 'lock' || !this.yaw || this.state.status !== 'running') return;
    const turn = this.yaw.lock();
    if (this.locks > 0) this.turns.push(turn); // the first lock only starts the first turn
    this.locks++; this.state.live.locks = this.locks; this.state.live.turn = 0;
    if (this.locks < 4) { this.set({ hint: STEP[this.locks] }); return; }
    this.stop();
  }
  protected finish() {
    if (this.turns.length < 3) { this.set({ status: 'idle' }); return; }
    const t = triangleFromTurns(this.turns), ext = t.exterior;
    const m = { a1: t.interior[0]!, a2: t.interior[1]!, a3: t.interior[2]!, e1: ext[0]!, e2: ext[1]!, e3: ext[2]!, sum: t.interiorSum, extSum: t.exteriorSum, sumErr: t.sumErr, sameWay: t.sameWay ? 1 : 0, minExt: Math.min(...ext), maxExt: Math.max(...ext), noise: this.noise };
    const g = failedGate(this.ctx.spec, m);
    this.state.live.showExt = 1;
    this.set(g ? { status: 'failed', hint: g.message, result: m } : { status: 'done', hint: undefined, result: m, trials: [...this.state.trials, m] });
  }
}

/** Demo: a person turning the phone along the sides of a 50-60-70 triangle; each turn takes 1.4 s, with 1.5 s rests. */
export function simulate(emit: (s: MotionSample) => void, locks: () => number) {
  const turns = [130, 120, 110]; let phaseT = 0, k = 0, turning = false, turnT = 0, lastLocks = 0, fired = false, prev = performance.now();
  const id = window.setInterval(() => {
    const now = performance.now(), dt = (now - prev) / 1000; prev = now; phaseT += dt; // real elapsed time: timers run late under load, and the gyro integrates real time
    if (locks() !== lastLocks) { lastLocks = locks(); turning = false; fired = false; phaseT = 0; }
    if (!turning && !fired && locks() >= 1 && locks() <= 3 && phaseT > 1.2) { turning = true; fired = true; turnT = 0; k = locks() - 1; } // one turn per lock
    let rate = 0.7 + (Math.random() - 0.5) * 0.5;
    if (turning) { turnT += dt; const x = turnT / 1.4; if (x >= 1) turning = false; else rate += (turns[k]! * 2 * Math.sin(Math.PI * x) ** 2) / 1.4; }
    emit({ t: now, rot: { alpha: rate, beta: 0, gamma: 0 }, acc: null });
  }, 20);
  return () => clearInterval(id);
}

const mod: ExperimentModule = {
  createMeasurer: (ctx) => new AngleMeasurer(ctx),
  createScene: () => new AngleSumScene(),
  minTrials: 1,
  actions: [{ id: 'lock', label: { en: 'Lock', ta: 'பூட்டு' } }],
  record(state, lang: Lang) {
    const ta = lang === 'ta', out = state.trials.map((t, i) => (ta ? `${i + 1}. உள்கோணங்கள் ${t.a1!.toFixed(0)}° + ${t.a2!.toFixed(0)}° + ${t.a3!.toFixed(0)}° = ${t.sum!.toFixed(0)}° (வெளிக்கோணம் ${t.extSum!.toFixed(0)}°)` : `${i + 1}. inside angles ${t.a1!.toFixed(0)}° + ${t.a2!.toFixed(0)}° + ${t.a3!.toFixed(0)}° = ${t.sum!.toFixed(0)}° (outside ${t.extSum!.toFixed(0)}°)`));
    if (out.length) out.push(ta ? 'கோட்பாடு: 180° மற்றும் 360°. கைரோ பிழை சில பாகை.' : 'Theory: 180° and 360°. A gyroscope is good to a few degrees.');
    return out.length ? out : [ta ? 'இன்னும் அளவீடு இல்லை.' : 'No measurement yet.'];
  },
};
export default mod;
