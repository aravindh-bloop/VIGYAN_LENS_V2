// The registry: which experiments exist and how to open one. Specs, measurement modules and AR scenes are separate
// lazy chunks, so the library costs only this list, and an experiment's code is fetched when it is opened (and is
// garbage once the runner lets go of it).
import { matchBuiltInId } from '@vigyan/shared';
import type { ExperimentSpec, SubjectId, SensorKind, L10n } from './spec';
import type { ExperimentModule } from './module';

export type Listing = { id: string; subject: SubjectId; title: L10n; sensor: SensorKind; /** class the content is pitched at */ level: 6 | 7 | 8; /** about how long a first run takes */ minutes: number; blurb: L10n };

/** The list shown in the library: no JSON is loaded for it. */
export const LISTINGS: Listing[] = [
  { id: 'anglesum', subject: 'maths', sensor: 'motion', level: 7, minutes: 10, title: { en: 'Triangle Angle Sum', ta: 'முக்கோணக் கோணக் கூட்டுத்தொகை' }, blurb: { en: 'Turn the phone round a triangle: 180° and 360°', ta: 'முக்கோணத்தைச் சுற்றி போனைத் திருப்பு: 180° மற்றும் 360°' } },
  { id: 'leaf', subject: 'biology', sensor: 'camera', level: 7, minutes: 12, title: { en: 'Leaf Lab', ta: 'இலை ஆய்வு' }, blurb: { en: 'Measure a leaf and look inside it', ta: 'இலையை அளந்து உள்ளே பார்' } },
  { id: 'reactions', subject: 'chemistry', sensor: 'motion', level: 7, minutes: 8, title: { en: 'Reaction Builder', ta: 'வினைக் கட்டுநர்' }, blurb: { en: 'Watch atoms swap partners and count them', ta: 'அணுக்கள் துணை மாறுவதைப் பார்த்து எண்ணு' } },
  { id: 'breathing', subject: 'biology', sensor: 'motion', level: 7, minutes: 6, title: { en: 'Breathing Lab', ta: 'சுவாச ஆய்வு' }, blurb: { en: 'Count your breaths with the phone on your belly', ta: 'வயிற்றில் போன் வைத்து மூச்சை எண்ணு' } },
  { id: 'fizz', subject: 'chemistry', sensor: 'mic', level: 7, minutes: 12, title: { en: 'Fizz Rate Lab', ta: 'குமிழ் வேக ஆய்வு' }, blurb: { en: 'Listen to baking soda and vinegar fizz', ta: 'சோடா–வினிகர் குமிழ்களைக் கேள்' } },
  { id: 'speedtrap', subject: 'physics', sensor: 'camera', level: 7, minutes: 10, title: { en: 'Speed Trap', ta: 'வேக வலை' }, blurb: { en: 'Time a toy past two gates and get its speed', ta: 'இரு வாயில்களைக் கடக்கும் பொம்மையின் வேகம்' } },
  { id: 'sound', subject: 'physics', sensor: 'mic', level: 7, minutes: 8, title: { en: 'Sound Lab', ta: 'ஒலி ஆய்வு' }, blurb: { en: 'Hum a note and see its frequency and wave', ta: 'ஸ்வரத்தை முனுமுனுத்து அதிர்வெண், அலையைப் பார்' } },
  { id: 'pendulum', subject: 'physics', sensor: 'motion', level: 7, minutes: 12, title: { en: 'Pendulum: length and period', ta: 'ஊசல்: நீளமும் அலைவு நேரமும்' }, blurb: { en: 'Swing the phone, plot length against period', ta: 'போனை ஆட்டி நீளம்–அலைவு நேர வரைபடம்' } },
  { id: 'magnet', subject: 'physics', sensor: 'magnet', level: 7, minutes: 10, title: { en: 'Magnet Hunt', ta: 'காந்த வேட்டை' }, blurb: { en: 'Find a hidden magnet with the compass sensor', ta: 'திசைகாட்டி சென்சாரால் மறைந்த காந்தத்தைக் கண்டுபிடி' } },
  { id: 'ph', subject: 'chemistry', sensor: 'camera', level: 7, minutes: 15, title: { en: 'pH Indicator Lab', ta: 'pH காட்டி ஆய்வு' }, blurb: { en: 'Read acid or base from a cabbage-juice colour', ta: 'முட்டைக்கோஸ் சாற்று நிறத்தால் அமிலம்/காரம்' } },
  { id: 'pulse', subject: 'biology', sensor: 'camera', level: 7, minutes: 8, title: { en: 'Pulse Lab', ta: 'நாடித்துடிப்பு ஆய்வு' }, blurb: { en: 'Measure your heartbeat with the camera and torch', ta: 'கேமரா, டார்ச்சால் இதயத் துடிப்பை அளவிடு' } },
  { id: 'clinometer', subject: 'maths', sensor: 'motion', level: 7, minutes: 12, title: { en: 'Clinometer: height by angles', ta: 'கோணமானி: கோணத்தால் உயரம்' }, blurb: { en: 'Find the height of a tree or wall with tan', ta: 'tan மூலம் மரம்/சுவரின் உயரம் காண்' } },
  { id: 'dice', subject: 'maths', sensor: 'motion', level: 7, minutes: 8, title: { en: 'Dice Probability Lab', ta: 'பகடை நிகழ்தகவு ஆய்வு' }, blurb: { en: 'Shake to roll, watch 1/6 appear', ta: 'குலுக்கி உருட்டு, 1/6 தெரிவதைப் பார்' } },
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

/** Fetch the experiment screen, and this experiment's code and spec, as a finger goes down on its card (nothing is fetched
 *  before that, so the home screen stays light). Errors are ignored: opening it will report them. */
export const prefetch = (id: string) => { void import('./Runner'); void openExperiment(id).catch(() => {}); };
export const listing = (id: string) => LISTINGS.find((l) => l.id === id);
export const listingsFor = (subject: SubjectId) => LISTINGS.filter((l) => l.subject === subject);

/** The built-in experiment that best fits some concept words (two shared tags are needed, so a page that merely
 *  mentions "time" is not sent to the pendulum), or null. The tag table is shared with the server. */
export function matchBuiltIn(words: string[]): Listing | null {
  const id = matchBuiltInId(words);
  return id ? listing(id) ?? null : null;
}
