// The Experiment Spec: everything that makes one experiment, as data. Shared by the app (which runs specs) and the
// server (which validates the ones a model plans). A spec is a small JSON file (pre-baked in the
// app, or planned from a scanned page) plus a measurement module and an AR scene named by id. Content is written in
// English and Tamil so a built-in experiment opens offline with no model call.
//
// validateSpec() is the runtime schema check (hand-written: a schema library would cost more than all the specs do).

export type Lang = 'en' | 'ta';
export type L10n = { en: string; ta: string };
export const SUBJECTS = ['physics', 'chemistry', 'biology', 'maths'] as const;
export type SubjectId = (typeof SUBJECTS)[number];
export const SENSORS = ['motion', 'magnet', 'mic', 'camera', 'touch', 'none'] as const;
export type SensorKind = (typeof SENSORS)[number];

/** The nine phases, in order. Names follow the pendulum chapter (see architecture.md). */
export const PHASES = ['learn', 'predict', 'setup', 'measure', 'compare', 'analyse', 'explore', 'explain', 'quiz'] as const;
export type PhaseId = (typeof PHASES)[number];

export type QuizItem = { q: L10n; options: L10n[]; answer: number; why: L10n };

/** What the student is asked to guess before measuring. `truth` names the measured value the guess is compared to. */
export type Ask =
  | { kind: 'choice'; prompt: L10n; options: L10n[]; /** index of the right option, when there is one */ right?: number }
  | { kind: 'number'; prompt: L10n; unit: string; min: number; max: number; step: number; start: number; /** result key to compare with */ truth: string };

export type Phase = {
  id: PhaseId;
  goal: L10n;
  /** what the tutor says, read aloud by the phone's own voice */
  script: L10n;
  sensor: SensorKind;
  /** the state the AR scene is put in (the scene decides what the word means) */
  ar: string;
  ask?: Ask;
  quiz?: QuizItem[];
};

/** A rule a trial must pass to count. The measurement module reports `metrics`; the runner checks them. */
export type Gate = { metric: string; min?: number; max?: number; message: L10n };

/** The generic AR modules a planned (non built-in) experiment can use. Data is described; the maths is done in code. */
export type GenericAr =
  | { kind: 'graph'; xLabel: string; yLabel: string; fn: 'linear' | 'quadratic' | 'sqrt' | 'sine' | 'inverse'; a: number; b: number; xMin: number; xMax: number }
  | { kind: 'vectors'; arrows: { x: number; y: number; label: string }[] }
  | { kind: 'trace'; fn: 'parabola' | 'circle' | 'wave'; a: number; b: number }
  | { kind: 'shape'; shape: 'cube' | 'sphere' | 'cone' | 'cylinder'; labels: string[] };

export type ExperimentSpec = {
  id: string;
  subject: SubjectId;
  /** school class the content is pitched at */
  level: 6 | 7 | 8;
  title: L10n;
  /** lower-case concept words; a scanned page that shares tags with a spec is routed to it */
  tags: string[];
  phases: Phase[];
  /** ids of the measurement module and AR scene (folder-relative: measure.ts / scene.ts, or 'generic') */
  measure: string;
  scene: string;
  gates: Gate[];
  /** true when the experiment needs no network at all */
  offline: boolean;
  /** the one-line formula or key idea shown on the lab record */
  formula?: string;
  generic?: GenericAr;
};

const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isL10n = (v: unknown): v is L10n => !!v && typeof v === 'object' && isStr((v as L10n).en) && isStr((v as L10n).ta);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Returns the list of problems; empty means the spec is valid. */
export function validateSpec(x: unknown): string[] {
  const e: string[] = [];
  const s = x as Partial<ExperimentSpec> | null;
  if (!s || typeof s !== 'object') return ['spec is not an object'];
  if (!isStr(s.id) || !/^[a-z0-9-]+$/.test(s.id)) e.push('id must be lower-case letters, digits and dashes');
  if (!SUBJECTS.includes(s.subject as SubjectId)) e.push(`subject must be one of ${SUBJECTS.join(', ')}`);
  if (![6, 7, 8].includes(s.level as number)) e.push('level must be 6, 7 or 8');
  if (!isL10n(s.title)) e.push('title needs en and ta');
  if (!Array.isArray(s.tags) || s.tags.length < 2 || !s.tags.every(isStr)) e.push('tags: at least two words');
  if (!isStr(s.measure)) e.push('measure id missing');
  if (!isStr(s.scene)) e.push('scene id missing');
  if (typeof s.offline !== 'boolean') e.push('offline flag missing');
  if (!Array.isArray(s.gates)) e.push('gates must be a list');
  else s.gates.forEach((g, i) => { if (!isStr(g?.metric) || !isL10n(g?.message) || (g.min == null && g.max == null)) e.push(`gate ${i}: metric, message and a min or max`); });
  if (!Array.isArray(s.phases) || s.phases.length !== PHASES.length) e.push(`phases must be exactly ${PHASES.length}`);
  else s.phases.forEach((p, i) => {
    const at = `phase ${i + 1}`;
    if (p?.id !== PHASES[i]) e.push(`${at} must be "${PHASES[i]}"`);
    if (!isL10n(p?.goal)) e.push(`${at}: goal needs en and ta`);
    if (!isL10n(p?.script)) e.push(`${at}: script needs en and ta`);
    if (!SENSORS.includes(p?.sensor as SensorKind)) e.push(`${at}: unknown sensor`);
    if (!isStr(p?.ar)) e.push(`${at}: ar state missing`);
    if (p?.ask) {
      if (!isL10n(p.ask.prompt)) e.push(`${at}: ask prompt`);
      if (p.ask.kind === 'choice' && !(Array.isArray(p.ask.options) && p.ask.options.length >= 2 && p.ask.options.every(isL10n))) e.push(`${at}: choice needs 2+ options`);
      if (p.ask.kind === 'number' && !(isNum(p.ask.min) && isNum(p.ask.max) && p.ask.min < p.ask.max && isStr(p.ask.truth) && isStr(p.ask.unit))) e.push(`${at}: number ask needs min<max, unit and truth`);
      if (p.ask.kind !== 'choice' && p.ask.kind !== 'number') e.push(`${at}: ask kind`);
    }
    p?.quiz?.forEach((q, j) => {
      if (!isL10n(q?.q) || !Array.isArray(q.options) || q.options.length < 2 || !q.options.every(isL10n) || !isL10n(q.why) || !Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) e.push(`${at}: quiz item ${j + 1} is malformed`);
    });
  });
  if (Array.isArray(s.phases) && s.phases[8] && !(s.phases[8].quiz?.length)) e.push('the quiz phase needs questions');
  return e;
}

/** How well a set of words fits a spec: the number of its tags found in the text (whole-word, lower-case). */
export function tagScore(spec: Pick<ExperimentSpec, 'tags'>, words: string[]): number {
  const have = new Set(words.map((w) => w.toLowerCase()));
  return spec.tags.filter((t) => have.has(t.toLowerCase())).length;
}
export const wordsOf = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
export const t = (l: L10n, lang: Lang) => l[lang] || l.en;

/** The built-in experiments and the concept words that route a chapter to them (two shared words are needed). */
export const BUILT_IN_TAGS: Record<string, string[]> = {
  pendulum: ['pendulum', 'oscillation', 'period', 'swing', 'time', 'length'],
  magnet: ['magnet', 'magnetic', 'field', 'poles', 'compass', 'magnetism'],
  ph: ['acid', 'base', 'ph', 'indicator', 'neutral', 'alkali', 'litmus'],
  pulse: ['pulse', 'heart', 'heartbeat', 'circulation', 'blood', 'bpm'],
  clinometer: ['angle', 'height', 'tangent', 'trigonometry', 'elevation', 'triangle'],
  dice: ['dice', 'probability', 'chance', 'random', 'outcome', 'statistics'],
  speedtrap: ['speed', 'velocity', 'distance', 'motion', 'gate', 'speedometer'],
  fizz: ['reaction', 'gas', 'bubbles', 'carbon', 'dioxide', 'fizz', 'vinegar', 'rate'],
  breathing: ['breathing', 'respiration', 'lungs', 'diaphragm', 'breath', 'inhale', 'oxygen'],
  reactions: ['reaction', 'atoms', 'molecules', 'equation', 'balanced', 'conservation', 'compound'],
  leaf: ['leaf', 'photosynthesis', 'stomata', 'chlorophyll', 'plant', 'area'],
  anglesum: ['triangle', 'angle', 'angles', 'sum', 'polygon', 'exterior', 'interior'],
  sound: ['sound', 'pitch', 'frequency', 'vibration', 'hertz', 'wave', 'note'],
};
/** The built-in experiment that best fits some concept words, or null. */
export function matchBuiltInId(words: string[]): string | null {
  const have = new Set(words.map((w) => w.toLowerCase()));
  let best: string | null = null, top = 1;
  for (const [id, tags] of Object.entries(BUILT_IN_TAGS)) { const n = tags.filter((x) => have.has(x)).length; if (n > top) { best = id; top = n; } }
  return best;
}
