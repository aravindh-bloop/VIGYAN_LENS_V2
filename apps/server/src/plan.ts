// Turning a photographed page, or a typed concept, into a lesson plan. The plan is streamed to the phone while Gemini
// writes it, so the concept card fills in after about a second. A photo already read is never read twice (its sha-256 is kept).
import sharp from 'sharp';
import { createHash, randomUUID } from 'node:crypto';
import type { LessonEvent, LessonPlan, LessonRecord, SourceKind } from '@vigyan/shared';
import { generateJson, imagePart } from './gemini.js';
import { chatJson } from './groq.js';
import { quizFor } from './quiz.js';
import { store } from './store.js';

type Emit = (e: LessonEvent) => void;
type Parts = Parameters<typeof generateJson>[0]['parts'];

const timeLimit = <T>(work: Promise<T>, ms: number) =>
  Promise.race([work, new Promise<never>((_, no) => setTimeout(() => no(new Error(`timed out after ${ms} ms`)), ms).unref())]);

const FIELDS = `Answer with JSON only:
page_quality: "ok" if the page can be read; "blurry" or "dark" if the photo is too poor; "not_a_page" if it is not a book or notes page.
concept: the main science idea in 2-5 words, such as "The Simple Pendulum".
summary: one sentence a 13-year-old follows, 25 words at most.
key_formula: the main formula in plain Unicode (like "T = 2π√(L/g)"), or "".
experiment: "pendulum" when the topic is a pendulum, its period or oscillation; else "none".
chapter: the chapter or section as printed (like "Chapter 10: Motion and Time"), or the subject area.
prediction_question: one question asking the student to predict what a hands-on experiment will show. For the pendulum: what happens when the string is made longer.
facts: 3 to 6 short facts from the page, with their numbers and units.
future_experiment: the best phone experiment for this idea, 12 words at most (for example "Clap near a wall and time the echo").
sensor: the phone sensor it needs: "motion", "microphone", "camera" or "none".
language: the page's language as a BCP-47 code (en, ta, hi...).
Do not invent facts the page does not support. Write every field except language in the page's own language.`;

const FROM_PAGE = `You read one photographed textbook page for VIGYAN LENS, an app that teaches school science with phone experiments, and plan the lesson.\n${FIELDS}`;
const FROM_WORDS = `You plan lessons for VIGYAN LENS, an app that teaches school science (classes 6-10, NCERT/CBSE) with phone experiments. The student typed a concept. Plan it as though it were the textbook page about it: page_quality "ok", facts as standard textbook facts.\n${FIELDS}`;

const ORDER = ['page_quality', 'concept', 'summary', 'key_formula', 'experiment', 'chapter', 'prediction_question', 'facts', 'future_experiment', 'sensor', 'language'];
const SCHEMA = {
  type: 'object',
  properties: {
    page_quality: { type: 'string', enum: ['ok', 'blurry', 'dark', 'not_a_page'] },
    concept: { type: 'string' }, chapter: { type: 'string' }, summary: { type: 'string' }, key_formula: { type: 'string' },
    experiment: { type: 'string', enum: ['pendulum', 'none'] },
    prediction_question: { type: 'string' },
    facts: { type: 'array', items: { type: 'string' } },
    future_experiment: { type: 'string' },
    sensor: { type: 'string', enum: ['motion', 'microphone', 'camera', 'none'] },
    language: { type: 'string' },
  },
  required: ORDER,
  propertyOrdering: ORDER,
};
const TEXT_FIELDS = ['page_quality', 'concept', 'summary', 'key_formula', 'experiment', 'chapter'] as const;

function tidy(raw: any): LessonPlan {
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const experiment = raw?.experiment === 'pendulum' ? 'pendulum' : 'none';
  const formula = text(raw?.key_formula);
  return {
    concept: text(raw?.concept) || 'Science page',
    chapter: text(raw?.chapter),
    summary: text(raw?.summary),
    key_formula: experiment === 'pendulum' && !/√|sqrt/i.test(formula) ? 'T = 2π√(L/g)' : formula,
    experiment,
    prediction_question: text(raw?.prediction_question),
    facts: (Array.isArray(raw?.facts) ? raw.facts : []).map(text).filter(Boolean).slice(0, 6),
    future_experiment: text(raw?.future_experiment),
    sensor: ['motion', 'microphone', 'camera'].includes(raw?.sensor) ? raw.sensor : 'none',
    language: text(raw?.language).split('-')[0] || 'en',
    page_quality: ['blurry', 'dark', 'not_a_page'].includes(raw?.page_quality) ? raw.page_quality : 'ok',
  };
}

/** The finished string fields in half-written JSON. */
function finishedFields(soFar: string): Partial<LessonPlan> {
  const found: Record<string, string> = {};
  for (const key of TEXT_FIELDS) {
    const hit = new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(soFar);
    if (!hit) continue;
    try { found[key] = JSON.parse(`"${hit[1]}"`); } catch { /* the escape is still half-written */ }
  }
  return found as Partial<LessonPlan>;
}

/** Gemini's first word can take anywhere from 1 to 6 s. If a request is silent after HEDGE_MS a twin is started, and
 *  whichever writes first is streamed to the phone; the plan itself comes from whichever finishes. */
const HEDGE_MS = 1200;
async function readPlan(parts: Parts, system: string, emit: Emit, t0: number): Promise<LessonPlan> {
  let leader: number | null = null, lastSent = '';
  const request = (n: number, limit: number) => timeLimit(generateJson<any>({
    model: 'plan', system, parts, schema: SCHEMA, maxTokens: 900, mediaResolution: 'low', temperature: 0.2, label: `plan-${n}`,
    onText: (soFar) => {
      leader ??= n;
      if (leader !== n) return;
      const fields = finishedFields(soFar), sig = JSON.stringify(fields);
      if (sig !== lastSent && Object.keys(fields).length) { lastSent = sig; emit({ type: 'plan-partial', data: fields, t: Date.now() - t0 }); }
    },
  }), limit);

  const first = request(0, 15000);
  const twin = new Promise<Awaited<typeof first>>((resolve, reject) => {
    setTimeout(() => (leader === null ? request(1, 15000).then(resolve, reject) : reject(new Error('first request is writing'))), HEDGE_MS).unref();
  });
  try {
    const won = await Promise.any([first, twin]);
    console.log(`[plan] ${won.usage.model}: first piece ${won.usage.ttfbMs} ms, done ${won.usage.ms} ms`);
    return tidy(won.json);
  } catch {
    console.warn('[plan] both requests failed; trying once more');
    leader = null; lastSent = '';
    return tidy((await request(2, 25000)).json);
  }
}

const POOR_PHOTO: Record<'blurry' | 'dark' | 'not_a_page', string> = {
  blurry: 'The photo is too blurry to read. Hold the phone still, a little further from the page, and try again.',
  dark: 'The photo is too dark to read. Turn on a light or move near a window, and try again.',
  not_a_page: 'That does not look like a page of a book. Point the camera at a textbook page and try again.',
};

const afterReady = (id: string) => { quizFor(id).catch((e) => console.warn('[quiz] warm-up failed:', String(e?.message ?? e).slice(0, 100))); };

export async function lessonFromImage(input: { image: Buffer; ownerId: string; source: Extract<SourceKind, 'photo' | 'pdf'> }, emit: Emit): Promise<void> {
  const t0 = Date.now(), since = () => Date.now() - t0;
  const imageHash = createHash('sha256').update(input.image).digest('hex');

  const seen = await store.lessonForHash(imageHash);
  const old = seen ? await store.getRecord(seen) : null;
  if (old) { emit({ type: 'plan', data: old.plan, t: 0 }); emit({ type: 'ready', lessonId: old.id, cached: true, t: since() }); return; }

  const id = randomUUID();
  const upright = sharp(input.image, { failOn: 'none' }).rotate();
  const shrink = (px: number) => upright.clone().resize({ width: px, height: px, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
  // the model reads a 1024 px copy (the concept arrives about a second sooner than from 1600 px, the formula is still read right)
  const [forModel, pageUrl] = await Promise.all([shrink(1024), shrink(1280).then((jpg) => store.putFile(id, 'page', jpg, 'image/jpeg'))]);

  const plan = await readPlan([imagePart(forModel), { text: 'Plan the lesson for this page.' }], FROM_PAGE, emit, t0);
  if (plan.page_quality !== 'ok') {
    emit({ type: 'error', message: POOR_PHOTO[plan.page_quality], code: plan.page_quality === 'not_a_page' ? 'not-a-page' : 'unreadable', t: since() });
    return;
  }
  emit({ type: 'plan', data: plan, t: since() });
  const rec: LessonRecord = { id, createdAt: new Date().toISOString(), ownerId: input.ownerId, source: input.source, pageUrl, plan, imageHash, ms: since() };
  await store.putRecord(rec);
  await store.rememberHash(imageHash, id);
  emit({ type: 'ready', lessonId: id, cached: false, t: since() });
  afterReady(id);
}

export async function lessonFromConcept(input: { text: string; ownerId: string }, emit: Emit): Promise<void> {
  const t0 = Date.now(), since = () => Date.now() - t0;
  const typed = input.text.replace(/\s+/g, ' ').trim().slice(0, 200);
  const ask = `The student typed: "${typed}"`;
  let plan: LessonPlan;
  try { plan = await readPlan([{ text: ask }], FROM_WORDS, emit, t0); }
  catch (e) {
    // no picture to read, so Groq can plan it when Gemini cannot
    console.warn('[plan] Gemini failed on a typed concept; Groq plans it:', String((e as Error)?.message).slice(0, 100));
    const made = await chatJson<any>({ model: 'agent', label: 'plan-concept', maxTokens: 1500, temperature: 0.2, messages: [{ role: 'system', content: FROM_WORDS }, { role: 'user', content: ask }] });
    plan = tidy(made.json);
  }
  plan.page_quality = 'ok';
  emit({ type: 'plan', data: plan, t: since() });
  const id = randomUUID();
  await store.putRecord({ id, createdAt: new Date().toISOString(), ownerId: input.ownerId, source: 'concept', typed, plan, ms: since() });
  emit({ type: 'ready', lessonId: id, cached: false, t: since() });
  afterReady(id);
}
