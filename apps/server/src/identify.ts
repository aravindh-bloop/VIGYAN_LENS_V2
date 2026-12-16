// Show & Learn: what is the student pointing the camera at, and what do they want to learn? One fast Gemini call
// (flash-lite, minimal thinking, a small low-resolution frame). It only names the object and picks a built AR lab;
// the lab itself (3D parts, physics, lessons) is in the app, so nothing is generated while the student waits.
import { generateJson, imagePart } from './gemini.js';
import { chatJson } from './groq.js';

export type Identified = { object: string; lab: 'fan' | 'none'; topic: string; ms: number; via: string };

const SYSTEM = `A school student points a phone camera at an everyday object and asks what they want to learn.
Name the object in 1-3 plain words (e.g. "table fan", "sugar cube", "steel spoon") and say in a few words what they want to learn about it.
lab is "fan" when the object is any electric fan (table, ceiling, pedestal, wall, exhaust fan) OR the question is clearly about how a fan works; otherwise "none".
If the image is unclear, use the question. Return JSON only.`;

const WORDS_SYSTEM = `Read a school student's question and return the everyday object it NAMES, in 1-3 plain words, exactly as named.
If the question does not name an object (it only says "this", "it", "that", "these"), object is "unknown". Never guess.
lab is "fan" only if the named object is an electric fan; otherwise "none". topic: what they want to learn, in a few words.
Return JSON: {"object": "...", "lab": "fan" | "none", "topic": "..."}.`;

const SCHEMA = {
  type: 'object',
  properties: { object: { type: 'string' }, lab: { type: 'string', enum: ['fan', 'none'] }, topic: { type: 'string' } },
  required: ['object', 'lab', 'topic'],
};

export async function identify(image: Buffer | null, text: string): Promise<Identified> {
  const t0 = Date.now();
  const parts = [...(image ? [imagePart(image)] : []), { text: `The student asks: "${text.slice(0, 300) || '(nothing typed)'}"` }];
  // the question often names the thing ("this sugar", "my fan"): a fast text-only check answers in ~0.4 s, and counts
  // only when it found a named object; otherwise the camera frame decides
  const fromWords = text.trim() ? chatJson<{ object: string; lab: string; topic: string }>({
    model: 'fast', maxTokens: 300, temperature: 0, label: 'identify-words',
    messages: [{ role: 'system', content: WORDS_SYSTEM }, { role: 'user', content: `"${text.slice(0, 300)}"` }],
  }).then((r) => { const o = String(r.json?.object || '').trim(); if (!o || /^unknown$/i.test(o)) throw new Error('not named'); return { json: r.json, via: 'words' }; }) : Promise.reject(new Error('no words'));
  fromWords.catch(() => {});
  // no picture: only the words can say what it is (never let the model guess an object it cannot see)
  if (!image) {
    try { const w = await fromWords; const j = w.json ?? ({} as any); return { object: String(j.object).slice(0, 40), lab: j.lab === 'fan' ? 'fan' : 'none', topic: String(j.topic || '').slice(0, 80), ms: Date.now() - t0, via: 'words' }; }
    catch { return { object: '', lab: 'none', topic: '', ms: Date.now() - t0, via: 'none' }; }
  }
  const once = () => generateJson<{ object: string; lab: string; topic: string }>({ model: 'plan', system: SYSTEM, parts, schema: SCHEMA, maxTokens: 120, thinking: 'minimal', mediaResolution: 'low', temperature: 0.1, label: 'identify' });
  // the model's first word comes after 0.5-2.5 s; if it is slow, ask again in parallel and take whichever answers first
  const first = once().then((r) => ({ ...r, via: 'image' }));
  const second = new Promise<void>((res) => setTimeout(res, 800)).then(once).then((r) => ({ ...r, via: 'image' }));
  first.catch(() => {}); second.catch(() => {});
  const r = await Promise.any([fromWords, first, second]);
  const j = r.json ?? ({} as any);
  return { object: String(j.object || 'something').slice(0, 40), lab: j.lab === 'fan' ? 'fan' : 'none', topic: String(j.topic || '').slice(0, 80), ms: Date.now() - t0, via: (r as any).via };
}
