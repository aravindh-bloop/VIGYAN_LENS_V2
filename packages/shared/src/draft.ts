// A planned experiment, compact: what a model writes when a student scans a chapter that has no built-in experiment.
// The model writes only content (words, a few numbers); `draftToSpec` builds the full nine-phase spec from it in code,
// so the structure is always valid and every number on screen is computed on the phone, never by the model.
import { PHASES, validateSpec, type ExperimentSpec, type GenericAr, type L10n, type Phase, type QuizItem, type SubjectId } from './experiment';

export type ExperimentDraft = {
  page_quality: 'ok' | 'blurry' | 'dark' | 'not_a_page';
  subject: SubjectId;
  level: number;
  /** a built-in experiment's id when the topic is one of them, else "none" */
  builtin: string;
  tags: string[];
  title: L10n;
  formula: string;
  learn: L10n;
  predict_prompt: L10n;
  predict_options: L10n[];
  predict_right: number;
  setup: L10n;
  measure: L10n;
  explain: L10n;
  quiz: QuizItem[];
  g_kind: 'graph' | 'vectors' | 'trace' | 'shape';
  g_fn: string; g_a: number; g_b: number; g_xmin: number; g_xmax: number; g_xlabel: string; g_ylabel: string;
  g_shape: string; g_labels: string[]; g_arrows: { x: number; y: number; label: string }[];
};

const num = (v: unknown, d: number, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const pick = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);
const bi = (v: unknown, fallback: L10n): L10n => {
  const o = v as Partial<L10n> | null;
  const en = typeof o?.en === 'string' && o.en.trim() ? o.en.trim() : fallback.en;
  return { en, ta: typeof o?.ta === 'string' && o.ta.trim() ? o.ta.trim() : en };
};

/** The generic AR module the draft asks for, with every number kept in a range the drawing can show. */
export function genericFrom(d: Partial<ExperimentDraft>): GenericAr {
  const labels = (Array.isArray(d.g_labels) ? d.g_labels : []).map((s) => String(s).slice(0, 24)).filter(Boolean).slice(0, 5);
  switch (d.g_kind) {
    case 'graph': {
      const xMin = num(d.g_xmin, 0, -1000, 1000), xMax = Math.max(xMin + 1e-3, num(d.g_xmax, 10, -1000, 1000));
      return { kind: 'graph', xLabel: String(d.g_xlabel || 'x').slice(0, 24), yLabel: String(d.g_ylabel || 'y').slice(0, 24), fn: pick(d.g_fn, ['linear', 'quadratic', 'sqrt', 'sine', 'inverse'] as const, 'linear'), a: num(d.g_a, 1, -100, 100), b: num(d.g_b, 0, -100, 100), xMin, xMax };
    }
    case 'vectors': {
      const arrows = (Array.isArray(d.g_arrows) ? d.g_arrows : []).slice(0, 4).map((a) => ({ x: num(a?.x, 1, -5, 5), y: num(a?.y, 0, -5, 5), label: String(a?.label ?? '').slice(0, 20) }));
      return { kind: 'vectors', arrows: arrows.length ? arrows : [{ x: 2, y: 1, label: 'force' }] };
    }
    case 'trace': return { kind: 'trace', fn: pick(d.g_fn, ['parabola', 'circle', 'wave'] as const, 'parabola'), a: num(d.g_a, 1, -10, 10), b: num(d.g_b, 1, -10, 10) };
    default: return { kind: 'shape', shape: pick(d.g_shape, ['cube', 'sphere', 'cone', 'cylinder'] as const, 'cube'), labels: labels.length ? labels : ['face', 'edge', 'vertex'] };
  }
}

const ph = (id: Phase['id'], goal: L10n, script: L10n, ar = 'model', extra: Partial<Phase> = {}): Phase => ({ id, goal, script, sensor: 'none', ar, ...extra });

/** Builds and validates the spec. Returns the spec, or the list of problems. */
export function draftToSpec(d: Partial<ExperimentDraft>, id: string): { ok: true; spec: ExperimentSpec } | { ok: false; errors: string[] } {
  const title = bi(d.title, { en: 'Science idea', ta: 'அறிவியல் கருத்து' });
  const options = (Array.isArray(d.predict_options) ? d.predict_options : []).slice(0, 4).map((o) => bi(o, { en: '?', ta: '?' }));
  const right = Number.isInteger(d.predict_right) && d.predict_right! >= 0 && d.predict_right! < options.length ? d.predict_right : undefined;
  const quiz = (Array.isArray(d.quiz) ? d.quiz : []).slice(0, 4).map((q) => ({ q: bi(q?.q, { en: '', ta: '' }), options: (Array.isArray(q?.options) ? q.options : []).slice(0, 4).map((o) => bi(o, { en: '', ta: '' })), answer: Number(q?.answer), why: bi(q?.why, { en: '', ta: '' }) }));
  const generic = genericFrom(d);
  const spec: ExperimentSpec = {
    id, subject: pick(d.subject, ['physics', 'chemistry', 'biology', 'maths'] as const, 'physics'), level: ([6, 7, 8].includes(Number(d.level)) ? Number(d.level) : 7) as 6 | 7 | 8,
    title, tags: (Array.isArray(d.tags) ? d.tags : []).map((t) => String(t).toLowerCase().slice(0, 24)).filter(Boolean).slice(0, 8), measure: 'generic', scene: 'generic', gates: [], offline: true,
    formula: typeof d.formula === 'string' ? d.formula.slice(0, 120) : undefined, generic,
    phases: [
      ph('learn', { en: 'The idea', ta: 'கருத்து' }, bi(d.learn, title)),
      ph('predict', { en: 'Guess first', ta: 'முதலில் ஊகியுங்கள்' }, bi(d.predict_prompt, title), 'model', { ask: { kind: 'choice', prompt: bi(d.predict_prompt, title), options, ...(right !== undefined ? { right } : {}) } }),
      ph('setup', { en: 'Get ready', ta: 'தயாராகுங்கள்' }, bi(d.setup, title)),
      ph('measure', { en: 'Explore the model', ta: 'மாதிரியை ஆராயுங்கள்' }, bi(d.measure, title)),
      ph('compare', { en: 'Your guess and the model', ta: 'உங்கள் ஊகமும் மாதிரியும்' }, bi(d.measure, title)),
      ph('analyse', { en: 'What the model shows', ta: 'மாதிரி காட்டுவது' }, bi(d.explain, title)),
      ph('explore', { en: 'Try it', ta: 'முயலுங்கள்' }, bi(d.measure, title)),
      ph('explain', { en: 'Why?', ta: 'ஏன்?' }, bi(d.explain, title)),
      ph('quiz', { en: 'Quick quiz', ta: 'சிறு வினாடி வினா' }, { en: 'Answer these questions.', ta: 'இந்தக் கேள்விகளுக்குப் பதிலளியுங்கள்.' }, 'model', { quiz }),
    ],
  };
  if (spec.phases.length !== PHASES.length) return { ok: false, errors: ['internal: phase count'] };
  const errors = validateSpec(spec);
  return errors.length ? { ok: false, errors } : { ok: true, spec };
}

/** When no model can be reached: a small, honest scripted spec from the words the student typed. */
export function fallbackSpec(concept: string, id: string): ExperimentSpec {
  const t = concept.replace(/\s+/g, ' ').trim().slice(0, 60) || 'Science idea';
  const r = draftToSpec({
    subject: 'physics', level: 7, tags: ['science', 'idea'], title: { en: t, ta: t }, formula: '',
    learn: { en: `${t}: this experiment needs the internet to be planned. Here is a graph to explore meanwhile.`, ta: `${t}: இந்தச் சோதனையைத் திட்டமிட இணையம் தேவை. அதுவரை இந்த வரைபடத்தை ஆராயுங்கள்.` },
    predict_prompt: { en: 'When the value on the left grows, what does the curve do?', ta: 'இடப்புற மதிப்பு கூடும்போது வளைவு என்ன செய்யும்?' },
    predict_options: [{ en: 'Goes up', ta: 'ஏறும்' }, { en: 'Goes down', ta: 'இறங்கும்' }, { en: 'Stays flat', ta: 'தட்டையாக இருக்கும்' }], predict_right: 0,
    setup: { en: 'Nothing to set up. Use the slider.', ta: 'தயாரிப்பு எதுவும் இல்லை. ஸ்லைடரைப் பயன்படுத்துங்கள்.' },
    measure: { en: 'Move the slider and watch the point travel along the curve.', ta: 'ஸ்லைடரை நகர்த்தி புள்ளி வளைவில் செல்வதைப் பாருங்கள்.' },
    explain: { en: 'Scan the chapter again when you are online to get a full lesson.', ta: 'முழுப் பாடத்துக்கு இணைப்பில் இருக்கும்போது மீண்டும் ஸ்கேன் செய்யுங்கள்.' },
    quiz: [{ q: { en: 'Does this lesson need the internet to be planned?', ta: 'இந்தப் பாடத்தைத் திட்டமிட இணையம் தேவையா?' }, options: [{ en: 'Yes', ta: 'ஆம்' }, { en: 'No', ta: 'இல்லை' }], answer: 0, why: { en: 'New chapters are planned online; built-in experiments work offline.', ta: 'புதிய பாடங்கள் இணையத்தில் திட்டமிடப்படும்; உள்ளமைந்த சோதனைகள் இணையமின்றி இயங்கும்.' } }],
    g_kind: 'graph', g_fn: 'linear', g_a: 1, g_b: 0, g_xmin: 0, g_xmax: 10, g_xlabel: 'x', g_ylabel: 'y', g_shape: 'cube', g_labels: [], g_arrows: [],
  }, id);
  if (!r.ok) throw new Error('fallback spec is invalid: ' + r.errors[0]);
  return r.spec;
}

/** Value of a generic graph/trace function: computed in code, never by the model. */
export function evalFn(fn: string, a: number, b: number, x: number): number {
  switch (fn) {
    case 'linear': return a * x + b;
    case 'quadratic': return a * x * x + b;
    case 'sqrt': return a * Math.sqrt(Math.max(0, x)) + b;
    case 'sine': return a * Math.sin(x) + b;
    case 'inverse': return a / (Math.abs(x) < 1e-6 ? 1e-6 : x) + b;
    default: return 0;
  }
}
