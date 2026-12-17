import type { ExperimentModule, MeasureContext } from '../../../engine/module';
import { BaseMeasurer } from '../../../engine/measurer';
import type { Lang } from '../../../engine/spec';
import type { MotionSample } from '../../../physics/period';
import { REACTIONS, balanced, countAtoms, formatCounts } from './reactions';
import { ReactionScene } from './scene';

const T = (en: string, ta: string) => ({ en, ta });
const RAD = Math.PI / 180;

/** There is no number to measure here: the student runs reactions. A "trial" is one reaction run to the end, with the
 *  atom counts (computed from the molecules) before and after. The gyroscope's turning rotates the molecules. */
class ReactionMeasurer extends BaseMeasurer {
  private last = 0; private rx = 0; private ry = 0;
  constructor(private ctx: MeasureContext) { super(); ctx.sensors.setSim('motion', simulate); }
  async start() {
    this.state = { ...this.state, live: { react: 0, rx: this.rx, ry: this.ry } };
    this.set({ status: 'running', hint: T('Tap React. Turn the phone to spin the molecules.', 'வினை தட்டுங்கள். மூலக்கூறுகளைச் சுழற்ற போனைத் திருப்புங்கள்.') });
    this.hold(this.ctx.sensors.on('motion', (s) => this.onSample(s)));
  }
  private onSample(s: MotionSample) {
    if (!s.rot) return;
    const dt = this.last ? Math.min(0.1, (s.t - this.last) / 1000) : 0; this.last = s.t;
    // integrate the rotation rate (deg/s); a small dead zone stops sensor bias from slowly spinning the molecule
    const dz = (v: number) => (Math.abs(v) < 3 ? 0 : v);
    this.rx += dz(s.rot.beta) * RAD * dt * 0.8; this.ry += dz(s.rot.gamma) * RAD * dt * 0.8;
    this.state.live.rx = this.rx; this.state.live.ry = this.ry; this.touch();
  }
  poke(kind: string) {
    if (this.state.status !== 'running') return;
    const k = Math.round(this.ctx.params.reaction ?? 1) - 1, r = REACTIONS[k]!;
    if (kind === 'react' && !this.state.live.react) {
      this.state.live.react = 1;
      const a = countAtoms(r.reactants), b = countAtoms(r.products), atomsIn = Object.values(a).reduce((x, y) => x + y!, 0), atomsOut = Object.values(b).reduce((x, y) => x + y!, 0);
      const m = { reaction: k + 1, atomsIn, atomsOut, balanced: balanced(r) ? 1 : 0 };
      const done = this.state.trials.filter((t) => t.reaction !== k + 1);
      this.set({ result: m, trials: [...done, m].sort((x, y) => x.reaction! - y.reaction!) });
    } else if (kind === 'reset') { this.state.live.react = 0; this.set({}); }
  }
  protected finish() { this.set({ status: this.state.trials.length ? 'done' : 'idle' }); }
}

/** Demo: a hand slowly turning the phone. */
export function simulate(emit: (s: MotionSample) => void) {
  const t0 = performance.now(), id = window.setInterval(() => { const t = (performance.now() - t0) / 1000; emit({ t: performance.now(), rot: { alpha: 0, beta: 22 * Math.sin(t * 0.7), gamma: 30 * Math.cos(t * 0.5) }, acc: null }); }, 20);
  return () => clearInterval(id);
}

const mod: ExperimentModule = {
  createMeasurer: (ctx) => new ReactionMeasurer(ctx),
  createScene: () => new ReactionScene(),
  minTrials: 2,
  liveParams: true,
  actions: [{ id: 'react', label: { en: 'React', ta: 'வினை' } }, { id: 'reset', label: { en: 'Reset', ta: 'மீட்டமை' } }],
  params: [{ key: 'reaction', label: { en: 'Reaction (1 acid + base, 2 water, 3 carbon dioxide)', ta: 'வினை (1 அமிலம்+காரம், 2 நீர், 3 கார்பன் டை ஆக்சைடு)' }, unit: '', min: 1, max: 3, step: 1, start: 1 }],
  record(state, lang: Lang) {
    const ta = lang === 'ta', out = state.trials.map((t) => { const r = REACTIONS[t.reaction! - 1]!; return `${r.equation}: ${formatCounts(countAtoms(r.reactants))} → ${formatCounts(countAtoms(r.products))} ${t.balanced ? '✓' : '✗'}`; });
    out.push(ta ? 'அணுக்கள் முன்னும் பின்னும் சமம்: பொருண்மை மாறாது.' : 'The atoms are the same before and after: matter is conserved.');
    return state.trials.length ? out : [ta ? 'இன்னும் வினை இல்லை.' : 'No reaction run yet.'];
  },
};
export default mod;
