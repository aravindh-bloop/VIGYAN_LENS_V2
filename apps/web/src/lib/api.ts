// The app's connection to the VIGYAN LENS server: lessons (streamed), saved records, quizzes and Show & Learn.
// Plans are also kept on the phone, so a lesson seen once opens with no connection.
import { Capacitor } from '@capacitor/core';
import type { LessonEvent, LessonPlan, LessonRecord, Quiz } from '@vigyan/shared';
import { apiBase, apiUrl } from './config';

const native = Capacitor.isNativePlatform();

/** This phone's anonymous id. There is no sign-in; the server files lessons under it. */
export function ownerId(): string {
  try {
    let id = localStorage.getItem('vl.owner');
    if (!id) { id = crypto.randomUUID(); localStorage.setItem('vl.owner', id); }
    return id;
  } catch { return 'anonymous'; }
}

/** A problem the server explained (daily limit, unreadable photo) or the network caused, with a short code. */
export class ApiError extends Error {
  constructor(message: string, public code: string) { super(message); }
}

export const OFFLINE_MESSAGE = 'No internet connection. Connect to Wi-Fi or mobile data and try again.';
const UNREACHABLE_MESSAGE = 'Cannot reach the VIGYAN LENS server. Check the internet connection and try again (after a quiet spell it can take up to a minute to wake).';

/** fetch with plain-language errors. */
export async function call(path: string, init?: RequestInit): Promise<Response> {
  if (native && !apiBase()) throw new ApiError('Cannot reach the VIGYAN LENS server. Check the internet connection.', 'no-server');
  if (!navigator.onLine) throw new ApiError(OFFLINE_MESSAGE, 'offline');
  try { return await fetch(apiUrl(path), init); }
  catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    throw new ApiError(navigator.onLine ? UNREACHABLE_MESSAGE : OFFLINE_MESSAGE, 'unreachable');
  }
}

/** Reads a server-sent-event body, handing each JSON event to `onEvent`, until the stream closes. */
export async function readEvents<E extends { type: string }>(res: Response, onEvent: (e: E) => void): Promise<void> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    pending += decoder.decode(value, { stream: true });
    for (let end = pending.indexOf('\n\n'); end >= 0; end = pending.indexOf('\n\n')) {
      const block = pending.slice(0, end);
      pending = pending.slice(end + 2);
      const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n');
      if (!data) continue; // a heartbeat
      try { const event = JSON.parse(data); if (event?.type) onEvent(event as E); } catch { /* not an event */ }
    }
  }
}

async function requireOk(res: Response) {
  if (res.ok && res.body) return;
  const body = await res.json().catch(() => ({} as { error?: string; code?: string }));
  throw new ApiError(body.error || `server error ${res.status}`, body.code || String(res.status));
}

// ---- what the phone remembers ----
const read = <T,>(key: string, fallback: T): T => { try { return JSON.parse(localStorage.getItem(key) ?? '') as T; } catch { return fallback; } };
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full */ } };

/** A lesson's plan, by lesson id. */
export const planById = (id: string): LessonPlan | undefined => read<LessonPlan | undefined>(`vl.plan.${id}`, undefined);
export const keepPlanById = (id: string, plan: LessonPlan | undefined) => { if (plan) write(`vl.plan.${id}`, plan); };

// the lesson made from a given picture, by the picture's sha-256 (the 30 most recent are kept)
type Made = { lessonId: string; plan: LessonPlan };
const MADE = 'vl.plans', KEEP_LAST = 30;
async function sha256(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
const rememberMade = (hash: string, made: Made) => {
  const all = read<Record<string, Made>>(MADE, {});
  all[hash] = made;
  for (const old of Object.keys(all).slice(0, Math.max(0, Object.keys(all).length - KEEP_LAST))) delete all[old];
  write(MADE, all);
};

// ---- lessons ----
type Options = { signal?: AbortSignal };

/** Sends a page picture and streams the lesson plan back. A picture read before opens from the phone at once. */
export async function createLesson(picture: Blob, onEvent: (e: LessonEvent) => void, opts: Options & { source?: 'photo' | 'pdf' } = {}): Promise<void> {
  const hash = await sha256(picture).catch(() => '');
  const before = hash ? read<Record<string, Made>>(MADE, {})[hash] : undefined;
  if (before) {
    onEvent({ type: 'plan', data: before.plan, t: 0 });
    onEvent({ type: 'ready', lessonId: before.lessonId, cached: true, t: 0 });
    return;
  }
  const res = await call('/api/lessons', {
    method: 'POST', body: picture, signal: opts.signal,
    headers: { 'x-owner-id': ownerId(), 'x-source': opts.source ?? 'photo', 'content-type': picture.type || 'image/jpeg' },
  });
  await requireOk(res);
  let plan: LessonPlan | undefined;
  await readEvents<LessonEvent>(res, (e) => {
    if (e.type === 'plan') plan = e.data;
    if (e.type === 'ready' && plan) { if (hash) rememberMade(hash, { lessonId: e.lessonId, plan }); keepPlanById(e.lessonId, plan); }
    onEvent(e);
  });
}

/** A typed science idea, streamed as a lesson plan. */
export async function createConceptLesson(text: string, onEvent: (e: LessonEvent) => void, opts: Options = {}): Promise<void> {
  const res = await call('/api/lessons/concept', { method: 'POST', body: JSON.stringify({ text }), signal: opts.signal, headers: { 'x-owner-id': ownerId(), 'content-type': 'application/json' } });
  await requireOk(res);
  await readEvents<LessonEvent>(res, onEvent);
}

export async function getLesson(id: string): Promise<LessonRecord> {
  const res = await call(`/api/lessons/${encodeURIComponent(id)}`);
  if (!res.ok) throw new ApiError(res.status === 404 ? 'We cannot find this lesson.' : `server error ${res.status}`, String(res.status));
  const record: LessonRecord = await res.json();
  keepPlanById(id, record.plan);
  return record;
}

/** The quiz is written in the background once the plan is ready, so ask a few times before giving up. */
export async function getQuiz(id: string): Promise<Quiz> {
  for (let tries = 0; ; tries++) {
    const res = await call(`/api/lessons/${encodeURIComponent(id)}/quiz`);
    if (res.ok) return res.json();
    if (tries >= 4) throw new Error('The quiz is not ready. Try again in a moment.');
    await new Promise((r) => setTimeout(r, 2000));
  }
}

/** Show & Learn: what is in the camera frame (or in the words), and whether an AR lab exists for it. */
export async function identifyObject(text: string, imageDataUrl: string | null, signal?: AbortSignal): Promise<{ object: string; lab: 'fan' | 'none'; topic: string }> {
  const res = await call('/api/identify', { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-owner-id': ownerId() }, body: JSON.stringify({ text, image: imageDataUrl }) });
  await requireOk(res);
  return res.json();
}
