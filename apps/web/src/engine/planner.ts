// Planning an experiment for a chapter, page or typed idea.
//  1. If the words match a built-in experiment by tags, open that one: no network, no model.
//  2. Else, a plan kept on this phone (by the hash of the words) opens at once.
//  3. Else ONE call to the server (Groq for words, Gemini for pictures) returns a validated spec, which is kept here.
// New chapters need the internet; the built-in experiments never do.
import { matchBuiltInId, validateSpec, wordsOf, type ExperimentSpec } from '@vigyan/shared';
import { ApiError, call, OFFLINE_MESSAGE, ownerId } from '../lib/api';

export type PlanOutcome = { kind: 'builtin'; id: string } | { kind: 'planned'; id: string; spec: ExperimentSpec; fallback?: boolean };

const specKey = (id: string) => `vl.spec.${id}`;
const hashKey = (h: string) => `vl.plan.${h}`;

async function sha(text: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export function keepSpec(spec: ExperimentSpec) { try { localStorage.setItem(specKey(spec.id), JSON.stringify(spec)); } catch { /* full */ } }
export function loadKeptSpec(id: string): ExperimentSpec | null {
  try { const s = JSON.parse(localStorage.getItem(specKey(id)) ?? 'null'); return s && validateSpec(s).length === 0 ? s : null; } catch { return null; }
}

/** Plan from words (a typed idea, or the concept and facts of a scanned page). */
export async function planFromText(text: string): Promise<PlanOutcome> {
  const clean = text.replace(/\s+/g, ' ').trim().slice(0, 200);
  const hit = matchBuiltInId(wordsOf(text));
  if (hit) return { kind: 'builtin', id: hit };
  const h = (await sha(clean.toLowerCase())).slice(0, 24);
  try { const kept = localStorage.getItem(hashKey(h)); if (kept) { const spec = loadKeptSpec(kept); if (spec) return { kind: 'planned', id: spec.id, spec }; } } catch { /* none */ }
  if (!navigator.onLine) throw new ApiError(`Planning a new experiment needs the internet. ${OFFLINE_MESSAGE}`, 'offline');
  const res = await call('/api/experiments/plan', { method: 'POST', headers: { 'content-type': 'application/json', 'x-owner-id': ownerId() }, body: JSON.stringify({ text: clean }) });
  const body = await res.json().catch(() => ({} as Record<string, unknown>));
  if (!res.ok) throw new ApiError(String((body as { error?: string }).error ?? `server error ${res.status}`), String((body as { code?: string }).code ?? res.status));
  const r = body as { builtin?: string; spec?: ExperimentSpec; fallback?: boolean };
  if (r.builtin) return { kind: 'builtin', id: r.builtin };
  if (!r.spec || validateSpec(r.spec).length) throw new ApiError('The plan that came back was not usable. Please try again.', 'invalid');
  keepSpec(r.spec);
  if (!r.fallback) try { localStorage.setItem(hashKey(h), r.spec.id); } catch { /* full */ }
  return { kind: 'planned', id: r.spec.id, spec: r.spec, fallback: r.fallback };
}

/** A follow-up question or personal feedback from the tutor. Offline or failing, it says so and the scripted text stays. */
export async function askTutor(o: { mode: 'question' | 'feedback'; title: string; results: string[]; question?: string; language: 'en' | 'ta'; signal?: AbortSignal }): Promise<string> {
  const res = await call('/api/experiments/ask', { method: 'POST', signal: o.signal, headers: { 'content-type': 'application/json', 'x-owner-id': ownerId() }, body: JSON.stringify(o) });
  const body = await res.json().catch(() => ({} as { text?: string; error?: string }));
  if (!res.ok || !body.text) throw new ApiError(body.error ?? 'The tutor could not answer just now.', String(res.status));
  return body.text;
}
