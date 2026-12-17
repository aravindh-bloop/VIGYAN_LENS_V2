// Planning an experiment for a chapter that has no built-in one, and the tutor's follow-up answers.
//
// ONE structured call reads a page (Gemini vision) or a typed concept (Groq, Gemini as the backup) and returns an
// ExperimentDraft: words and a handful of numbers. The server builds the full nine-phase spec from it in code
// (`draftToSpec`) and validates it with the same validator the app uses; if the draft is invalid it is asked once more
// with the problems listed, and if that fails too a scripted fallback spec is returned. A concept that matches a
// built-in experiment by tags never reaches a model. Results are kept by hash, so the same page or words cost nothing twice.
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { BUILT_IN_TAGS, draftToSpec, fallbackSpec, matchBuiltInId, wordsOf, type ExperimentDraft, type ExperimentSpec } from '@vigyan/shared';
import { generateJson, imagePart } from './gemini.js';
import { chatJson } from './groq.js';
import { store } from './store.js';

/** `via` says which path produced the plan: a built-in match, the cache, Groq, Gemini (Groq failed or it was a picture), or the scripted fallback. */
export type PlanResult = { cached: boolean; concept: string; builtin?: string; spec?: ExperimentSpec; fallback?: boolean; poor?: 'blurry' | 'dark' | 'not_a_page'; via?: 'built-in' | 'cache' | 'groq' | 'gemini' | 'fallback'; attempts?: number };

const L10N = { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } }, required: ['en', 'ta'] };
const QUIZ = { type: 'object', properties: { q: L10N, options: { type: 'array', items: L10N }, answer: { type: 'integer' }, why: L10N }, required: ['q', 'options', 'answer', 'why'] };
const ORDER = ['page_quality', 'subject', 'level', 'builtin', 'tags', 'title', 'formula', 'learn', 'predict_prompt', 'predict_options', 'predict_right', 'setup', 'measure', 'explain', 'quiz', 'g_kind', 'g_fn', 'g_a', 'g_b', 'g_xmin', 'g_xmax', 'g_xlabel', 'g_ylabel', 'g_shape', 'g_labels', 'g_arrows'];
const SCHEMA = {
  type: 'object',
  properties: {
    page_quality: { type: 'string', enum: ['ok', 'blurry', 'dark', 'not_a_page'] },
    subject: { type: 'string', enum: ['physics', 'chemistry', 'biology', 'maths'] },
    level: { type: 'integer' },
    builtin: { type: 'string', enum: ['none', ...Object.keys(BUILT_IN_TAGS)] },
    tags: { type: 'array', items: { type: 'string' } },
    title: L10N, formula: { type: 'string' },
    learn: L10N, predict_prompt: L10N, predict_options: { type: 'array', items: L10N }, predict_right: { type: 'integer' },
    setup: L10N, measure: L10N, explain: L10N, quiz: { type: 'array', items: QUIZ },
    g_kind: { type: 'string', enum: ['graph', 'vectors', 'trace', 'shape'] },
    g_fn: { type: 'string' }, g_a: { type: 'number' }, g_b: { type: 'number' }, g_xmin: { type: 'number' }, g_xmax: { type: 'number' },
    g_xlabel: { type: 'string' }, g_ylabel: { type: 'string' }, g_shape: { type: 'string' },
    g_labels: { type: 'array', items: { type: 'string' } },
    g_arrows: { type: 'array', items: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, label: { type: 'string' } }, required: ['x', 'y', 'label'] } },
  },
  required: ORDER, propertyOrdering: ORDER,
};

const BUILT = Object.entries(BUILT_IN_TAGS).map(([id, tags]) => `${id} (${tags.join(', ')})`).join('; ');
const RULES = `You plan one short hands-on lesson for VIGYAN LENS, an app for students of classes 6 to 8 (NCERT level, slightly stretched) in Physics, Chemistry, Biology and Maths. Answer with JSON only.
Built-in experiments the app already has: ${BUILT}. If the topic IS one of them, set builtin to its id; otherwise "none".
Every student-facing text is an object {en, ta}: English, and the same in Tamil. Keep each text to 1-3 short sentences a 12-year-old follows.
page_quality: "ok", or "blurry" / "dark" / "not_a_page" if a photographed page cannot be read (then the other fields may be minimal).
subject, level (6, 7 or 8), tags (3-6 lower-case concept words), title, formula (plain Unicode like "A = πr²", or "").
learn: what the idea is. predict_prompt: a question asking the student to guess BEFORE exploring, with predict_options (2-4 answers) and predict_right (index of the right one).
setup: how to get ready (one line). measure: what to do with the model on screen. explain: why it works.
quiz: 3 questions, each with 3 options, answer = index of the right option, and why.
The app shows ONE generic AR model; choose it with g_kind:
 "graph": g_fn one of linear, quadratic, sqrt, sine, inverse with numbers g_a, g_b (y = f(x)), g_xmin, g_xmax, g_xlabel, g_ylabel;
 "vectors": g_arrows 1-3 arrows {x, y, label} with x and y between -4 and 4;
 "trace": g_fn one of parabola, circle, wave with g_a, g_b (size numbers 1-5);
 "shape": g_shape one of cube, sphere, cone, cylinder with g_labels (3-5 short labels of its parts).
Unused g_ fields: use "" , 0 or [].
You choose the model and its parameters, but never compute results: the app does all arithmetic. Do not invent facts the page does not support.`;

const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const keep = (hash: string) => store.getFile('exp', `${hash}.json`).then((f) => (f ? (JSON.parse(f.bytes.toString('utf8')) as PlanResult) : null)).catch(() => null);
const save = (hash: string, r: PlanResult) => store.putFile('exp', `${hash}.json`, Buffer.from(JSON.stringify(r)), 'application/json').catch(() => '');

async function draftFromText(text: string, extra: string): Promise<{ draft: Partial<ExperimentDraft>; via: 'groq' | 'gemini' }> {
  const messages = [{ role: 'system' as const, content: RULES }, { role: 'user' as const, content: `The student typed: "${text}"${extra}` }];
  try { return { draft: (await chatJson<Partial<ExperimentDraft>>({ model: 'agent', label: 'plan-experiment', maxTokens: 3500, temperature: 0.3, messages })).json, via: 'groq' }; }
  catch (e) {
    console.warn('[experiment] Groq failed, Gemini plans it:', String((e as Error)?.message).slice(0, 100));
    return { draft: (await generateJson<Partial<ExperimentDraft>>({ model: 'plan', system: RULES, parts: [{ text: `The student typed: "${text}"${extra}` }], schema: SCHEMA, maxTokens: 3500, temperature: 0.3, label: 'plan-experiment' })).json, via: 'gemini' };
  }
}
async function draftFromImage(image: Buffer, extra: string): Promise<{ draft: Partial<ExperimentDraft>; via: 'gemini' }> {
  const small = await sharp(image, { failOn: 'none' }).rotate().resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
  return { via: 'gemini', draft: (await generateJson<Partial<ExperimentDraft>>({ model: 'plan', system: RULES, parts: [imagePart(small), { text: `Plan the lesson for this textbook page.${extra}` }], schema: SCHEMA, maxTokens: 3500, mediaResolution: 'low', temperature: 0.3, label: 'plan-experiment' })).json };
}

async function plan(input: { image?: Buffer; text?: string }, hash: string): Promise<PlanResult> {
  const id = `plan-${hash.slice(0, 12)}`;
  let extra = '';
  let last: Partial<ExperimentDraft> | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const made = input.image ? await draftFromImage(input.image, extra) : await draftFromText(input.text!, extra), draft = made.draft;
    last = draft;
    if (draft.page_quality && draft.page_quality !== 'ok') return { cached: false, concept: '', poor: draft.page_quality, via: made.via, attempts: attempt + 1 };
    const concept = draft.title?.en ?? input.text ?? 'Science idea';
    if (draft.builtin && draft.builtin !== 'none' && draft.builtin in BUILT_IN_TAGS) return { cached: false, concept, builtin: draft.builtin, via: made.via, attempts: attempt + 1 };
    const built = draftToSpec(draft, id);
    if (built.ok) return { cached: false, concept, spec: built.spec, via: made.via, attempts: attempt + 1 };
    console.warn('[experiment] draft invalid:', built.errors.slice(0, 3).join('; '));
    extra = `\nYour last answer had these problems, fix them: ${built.errors.slice(0, 5).join('; ')}`;
  }
  const concept = last?.title?.en ?? input.text ?? 'Science idea';
  return { cached: false, concept, spec: fallbackSpec(concept, id), fallback: true, via: 'fallback', attempts: 2 };
}

export async function planExperiment(input: { image?: Buffer; text?: string }): Promise<PlanResult> {
  if (input.text) {
    const hit = matchBuiltInId(wordsOf(input.text));
    if (hit) return { cached: false, concept: input.text, builtin: hit, via: 'built-in' }; // no model needed
  }
  const hash = sha(input.image ?? (input.text ?? '').toLowerCase().replace(/\s+/g, ' ').trim());
  const old = await keep(hash);
  if (old) return { ...old, cached: true, via: 'cache' };
  const t0 = Date.now();
  let result: PlanResult;
  try { result = await plan(input, hash); }
  catch (e) {
    console.warn('[experiment] planning failed:', String((e as Error)?.message).slice(0, 120));
    result = { cached: false, concept: input.text ?? 'Science idea', spec: fallbackSpec(input.text ?? 'Science idea', `plan-${hash.slice(0, 12)}`), fallback: true, via: 'fallback' };
  }
  console.log(`[experiment] planned in ${Date.now() - t0} ms${result.builtin ? ' → built-in ' + result.builtin : result.fallback ? ' (scripted fallback)' : ''}`);
  if (!result.fallback && !result.poor) await save(hash, result); // a fallback is not kept: the next try should reach the models
  return result;
}

/** A short spoken-length answer: a follow-up question, or personal feedback on the student's results. */
export async function tutorNote(i: { mode: 'question' | 'feedback'; title: string; results: string[]; question?: string; language: 'en' | 'ta' }): Promise<{ text: string; model: string }> {
  const lang = i.language === 'ta' ? 'Tamil' : 'English';
  const system = `You are the tutor in VIGYAN LENS, for students of classes 6 to 8. Answer in ${lang}, in at most 3 short sentences, in plain words a 12-year-old follows, no markdown. Use only the numbers given: never calculate new results.`;
  const user = i.mode === 'feedback'
    ? `Experiment: ${i.title}\nThe student's results:\n${i.results.join('\n')}\nGive warm, specific feedback on these results and one thing to try next.`
    : `Experiment: ${i.title}\nThe student's results so far:\n${i.results.join('\n') || '(none yet)'}\nThe student asks: "${i.question}"\nAnswer the question.`;
  const ask = (model: 'fast' | 'agent') => chatJson<{ text: string }>({ model, label: 'tutor-note', maxTokens: 500, temperature: 0.5, messages: [{ role: 'system', content: system + ' Reply as JSON: {"text": "..."}' }, { role: 'user', content: user }] });
  try { const r = await ask('fast'); return { text: String(r.json.text ?? '').trim(), model: r.model }; }
  catch {
    const r = await generateJson<{ text: string }>({ model: 'plan', system: system + ' Reply as JSON: {"text": "..."}', parts: [{ text: user }], maxTokens: 500, temperature: 0.5, label: 'tutor-note' });
    return { text: String(r.json.text ?? '').trim(), model: r.usage.model };
  }
}
