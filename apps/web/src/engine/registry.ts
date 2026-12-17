// The registry: which experiments exist and how to open one. Specs, measurement modules and AR scenes are separate
// lazy chunks, so the library costs only this list, and an experiment's code is fetched when it is opened (and is
// garbage once the runner lets go of it).
import type { ExperimentSpec, SubjectId, SensorKind, L10n } from './spec';
import type { ExperimentModule } from './module';

export type Listing = { id: string; subject: SubjectId; title: L10n; sensor: SensorKind; tags: string[]; blurb: L10n };

/** The list shown in the library: no JSON is loaded for it. */
export const LISTINGS: Listing[] = [
  { id: 'pendulum', subject: 'physics', sensor: 'motion', tags: ['pendulum', 'oscillation', 'period', 'swing', 'time', 'length'], title: { en: 'Pendulum: length and period', ta: 'ஊசல்: நீளமும் அலைவு நேரமும்' }, blurb: { en: 'Swing the phone, plot length against period', ta: 'போனை ஆட்டி நீளம்–அலைவு நேர வரைபடம்' } },
  { id: 'magnet', subject: 'physics', sensor: 'magnet', tags: ['magnet', 'magnetic', 'field', 'poles', 'compass', 'magnetism'], title: { en: 'Magnet Hunt', ta: 'காந்த வேட்டை' }, blurb: { en: 'Find a hidden magnet with the compass sensor', ta: 'திசைகாட்டி சென்சாரால் மறைந்த காந்தத்தைக் கண்டுபிடி' } },
  { id: 'ph', subject: 'chemistry', sensor: 'camera', tags: ['acid', 'base', 'ph', 'indicator', 'neutral', 'alkali', 'litmus'], title: { en: 'pH Indicator Lab', ta: 'pH காட்டி ஆய்வு' }, blurb: { en: 'Read acid or base from a cabbage-juice colour', ta: 'முட்டைக்கோஸ் சாற்று நிறத்தால் அமிலம்/காரம்' } },
  { id: 'pulse', subject: 'biology', sensor: 'camera', tags: ['pulse', 'heart', 'heartbeat', 'circulation', 'blood', 'bpm'], title: { en: 'Pulse Lab', ta: 'நாடித்துடிப்பு ஆய்வு' }, blurb: { en: 'Measure your heartbeat with the camera and torch', ta: 'கேமரா, டார்ச்சால் இதயத் துடிப்பை அளவிடு' } },
  { id: 'clinometer', subject: 'maths', sensor: 'motion', tags: ['angle', 'height', 'tangent', 'trigonometry', 'elevation', 'triangle'], title: { en: 'Clinometer: height by angles', ta: 'கோணமானி: கோணத்தால் உயரம்' }, blurb: { en: 'Find the height of a tree or wall with tan', ta: 'tan மூலம் மரம்/சுவரின் உயரம் காண்' } },
  { id: 'dice', subject: 'maths', sensor: 'motion', tags: ['dice', 'probability', 'chance', 'random', 'outcome', 'statistics'], title: { en: 'Dice Probability Lab', ta: 'பகடை நிகழ்தகவு ஆய்வு' }, blurb: { en: 'Shake to roll, watch 1/6 appear', ta: 'குலுக்கி உருட்டு, 1/6 தெரிவதைப் பார்' } },
];

const specs = import.meta.glob('../experiments/*/*/spec.json', { import: 'default' }) as Record<string, () => Promise<ExperimentSpec>>;
const modules = import.meta.glob('../experiments/*/*/index.ts') as Record<string, () => Promise<{ default: ExperimentModule }>>;

const find = <T,>(map: Record<string, () => Promise<T>>, id: string, file: string) => {
  const k = Object.keys(map).find((p) => p.endsWith(`/${id}/${file}`));
  return k ? map[k]! : null;
};

export type Loaded = { spec: ExperimentSpec; module: ExperimentModule };

/** Opens a built-in experiment: its spec and its code, fetched together. */
export async function openExperiment(id: string): Promise<Loaded> {
  const s = find(specs, id, 'spec.json'), m = find(modules, id, 'index.ts');
  if (!s || !m) throw new Error(`No experiment called "${id}"`);
  const [spec, mod] = await Promise.all([s(), m()]);
  return { spec, module: mod.default };
}

export const listing = (id: string) => LISTINGS.find((l) => l.id === id);
export const listingsFor = (subject: SubjectId) => LISTINGS.filter((l) => l.subject === subject);

/** The built-in experiment that best fits some concept words, or null. Two shared tags are needed, so a page that
 *  merely mentions "time" is not sent to the pendulum. */
export function matchBuiltIn(words: string[]): Listing | null {
  const have = new Set(words.map((w) => w.toLowerCase()));
  let best: Listing | null = null, bestScore = 1;
  for (const l of LISTINGS) {
    const score = l.tags.filter((t) => have.has(t)).length;
    if (score > bestScore) { best = l; bestScore = score; }
  }
  return best;
}
