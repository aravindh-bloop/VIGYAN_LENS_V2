// The module for planned experiments (the model chose a generic AR model and its numbers). There is no sensor: the
// student moves a slider through the model. The measurer records one "trial" per use of the slider so the nine phases
// run the same as for a built-in experiment.
import type { ExperimentModule, MeasureContext } from '../../engine/module';
import { BaseMeasurer } from '../../engine/measurer';
import type { Lang } from '../../engine/spec';
import { GenericScene } from './scene';

class SliderMeasurer extends BaseMeasurer {
  constructor(private ctx: MeasureContext) { super(); }
  async start() { this.set({ status: 'running', hint: { en: 'Move the slider, then tap Done.', ta: 'ஸ்லைடரை நகர்த்தி, முடிந்தது தட்டுங்கள்.' } }); }
  poke(kind: string) { if (kind === 'done') this.stop(); }
  protected finish() {
    const t = this.ctx.params.t ?? 40;
    this.set({ status: 'done', hint: undefined, result: { t }, trials: [...this.state.trials, { t }] });
  }
}

const mod = {
  createMeasurer: (ctx) => new SliderMeasurer(ctx),
  createScene: (spec) => new GenericScene(spec.generic ?? { kind: 'shape', shape: 'cube', labels: [] }),
  liveParams: true,
  minTrials: 1,
  actions: [{ id: 'done', label: { en: 'Done', ta: 'முடிந்தது' } }],
  params: [{ key: 't', label: { en: 'Move through the model', ta: 'மாதிரியில் நகருங்கள்' }, unit: '%', min: 0, max: 100, step: 5, start: 40 }],
  record(state, lang: Lang) { return [lang === 'ta' ? `${state.trials.length} முறை மாதிரியை ஆராய்ந்தீர்கள்.` : `You explored the model ${state.trials.length} time(s).`]; },
} satisfies ExperimentModule;
export default mod;
