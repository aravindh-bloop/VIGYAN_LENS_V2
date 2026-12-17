import { describe, expect, it } from 'vitest';
import { draftToSpec, evalFn, fallbackSpec, genericFrom, matchBuiltInId, validateSpec, wordsOf } from '@vigyan/shared';

const draft = {
  subject: 'maths', level: 7, builtin: 'none', tags: ['area', 'circle'], title: { en: 'Area of a circle', ta: 'வட்டத்தின் பரப்பு' }, formula: 'A = πr²',
  learn: { en: 'Area grows with the square of the radius.', ta: 'பரப்பு ஆரத்தின் வர்க்கத்துடன் கூடும்.' },
  predict_prompt: { en: 'Double the radius: the area becomes…', ta: 'ஆரம் இரு மடங்கு: பரப்பு…' },
  predict_options: [{ en: '2×', ta: '2×' }, { en: '4×', ta: '4×' }], predict_right: 1,
  setup: { en: 'Nothing to set up.', ta: 'தயாரிப்பு இல்லை.' }, measure: { en: 'Slide the radius.', ta: 'ஆரத்தை நகர்த்து.' }, explain: { en: 'A = πr².', ta: 'A = πr².' },
  quiz: [{ q: { en: 'r = 2, A = ?', ta: 'r = 2, A = ?' }, options: [{ en: '4π', ta: '4π' }, { en: '2π', ta: '2π' }], answer: 0, why: { en: 'π × 2² = 4π', ta: 'π × 2² = 4π' } }],
  g_kind: 'graph', g_fn: 'quadratic', g_a: 3.14, g_b: 0, g_xmin: 0, g_xmax: 5, g_xlabel: 'radius', g_ylabel: 'area', g_shape: '', g_labels: [], g_arrows: [],
};

describe('planned experiments (draft → spec)', () => {
  it('a good draft becomes a valid nine-phase spec', () => { const r = draftToSpec(draft as never, 'plan-abc'); expect(r.ok).toBe(true); if (r.ok) { expect(validateSpec(r.spec)).toEqual([]); expect(r.spec.phases).toHaveLength(9); expect(r.spec.generic?.kind).toBe('graph'); } });
  it('a missing Tamil text falls back to the English, so the spec still validates', () => { const r = draftToSpec({ ...draft, learn: { en: 'Only English' } } as never, 'plan-x'); expect(r.ok).toBe(true); if (r.ok) expect(r.spec.phases[0]!.script.ta).toBe('Only English'); });
  it('a quiz answer out of range is refused, so the server asks again', () => { const bad = { ...draft, quiz: [{ ...draft.quiz[0]!, answer: 9 }] }; const r = draftToSpec(bad as never, 'plan-x'); expect(r.ok).toBe(false); });
  it('no quiz at all is refused', () => { expect(draftToSpec({ ...draft, quiz: [] } as never, 'plan-x').ok).toBe(false); });
  it('wild generic numbers are clamped into drawable ranges', () => {
    const g = genericFrom({ g_kind: 'graph', g_fn: 'nonsense', g_a: 1e9, g_xmin: 5, g_xmax: 1 } as never);
    expect(g.kind === 'graph' && g.fn === 'linear' && g.a === 100 && g.xMax > g.xMin).toBe(true);
  });
  it('the scripted fallback is always a valid spec', () => { expect(validateSpec(fallbackSpec('photosynthesis', 'plan-f'))).toEqual([]); });
  it('graph points are computed in code', () => { expect(evalFn('quadratic', 3.14, 0, 2)).toBeCloseTo(12.56); expect(evalFn('inverse', 12, 0, 4)).toBe(3); expect(evalFn('sqrt', 2, 1, 9)).toBe(7); });
});
describe('typed words route to a built-in', () => {
  it('"how does a magnet field work" opens the magnet lab', () => { expect(matchBuiltInId(wordsOf('How does a magnet field work?'))).toBe('magnet'); });
  it('"photosynthesis" matches nothing', () => { expect(matchBuiltInId(wordsOf('photosynthesis in leaves'))).toBeNull(); });
  it('one stray tag is not enough', () => { expect(matchBuiltInId(wordsOf('the time of the French revolution'))).toBeNull(); });
});
