// The VIGYAN LENS server. It reads page photos with Gemini, runs the tutor on Groq, keeps lessons on disk, writes quizzes,
// names objects for Show & Learn, and relays the voice tutor. The API keys live here and nowhere else.
import './env.js';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { streamSSE } from 'hono/streaming';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import type { LessonEvent } from '@vigyan/shared';
import { config } from './config.js';
import { guardWords } from './guard.js';
import { identify } from './identify.js';
import { handleLiveSocket, LiveGate, LIVE_LIMITS, liveAddress } from './live.js';
import { planExperiment, tutorNote } from './experiments.js';
import { lessonFromConcept, lessonFromImage } from './plan.js';
import { quizFor } from './quiz.js';
import { store } from './store.js';
import { agentTurn, explain, type AgentState, type AgentStep } from './tutor.js';

const app = new Hono();
// inside the Android WebView the app's own origin is https://localhost, so the API accepts any origin
app.use('/api/*', cors());

// ---- a daily allowance per network address, so one script cannot run up a public server ----
const PER_DAY = Number(process.env.LESSONS_PER_DAY) || 60;
const usedToday = new Map<string, number>();
const addressOf = (c: Context) => c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
const indiaDate = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
function withinAllowance(c: Context): boolean {
  const address = addressOf(c);
  if (address === 'local') return true;
  if (usedToday.size > 50_000) usedToday.clear();
  const key = `${indiaDate()}|${address}`;
  const count = (usedToday.get(key) ?? 0) + 1;
  usedToday.set(key, count);
  return count <= PER_DAY;
}
/** The app has no sign-in; a lesson belongs to the anonymous device id it sends. */
const ownerOf = (c: Context) => (c.req.header('x-owner-id') ?? '').replace(/[^\w-]/g, '').slice(0, 64) || 'anonymous';

const modelIds = (group: Record<string, { id: string }>) => Object.fromEntries(Object.entries(group).map(([k, v]) => [k, v.id]));
app.get('/api/health', (c) => c.json({
  ok: true,
  keys: { gemini: !!config.geminiKey, groq: !!config.groqKey },
  models: { gemini: modelIds(config.gemini), groq: modelIds(config.groq) },
  time: new Date().toISOString(),
}));

// ---- streaming helpers: one write at a time, so the stream closes only after the last event is out ----
function sseWriter(stream: { writeSSE: (m: { event?: string; data: string }) => Promise<void> }) {
  let tail: Promise<void> = Promise.resolve();
  const write = (m: { event?: string; data: string }) => { tail = tail.then(() => stream.writeSSE(m)).catch(() => {}); };
  return { write, drained: () => tail };
}

function explainFailure(err: unknown): string {
  const why = String((err as Error)?.message);
  if (/429|RESOURCE_EXHAUSTED|quota|rate/i.test(why)) return 'The AI service is busy right now. Wait a minute and try again.';
  if (/fetch failed|ENOTFOUND|ECONNRESET|ETIMEDOUT|EAI_AGAIN|timed out/i.test(why)) return 'The AI service did not answer in time. Check the internet connection and try again.';
  if (/API_KEY is not set|API key not valid|PERMISSION_DENIED|401|403/i.test(why)) return 'The server cannot use its AI keys. Check GEMINI_API_KEY and GROQ_API_KEY in apps/server/.env.local.';
  return 'Something went wrong while reading. Please try again.';
}

/** Server-sent events of lesson progress while `work` runs. */
function lessonStream(c: Context, work: (emit: (e: LessonEvent) => void) => Promise<void>) {
  return streamSSE(c, async (stream) => {
    const out = sseWriter(stream);
    const emit = (e: LessonEvent) => out.write({ event: e.type, data: JSON.stringify(e) });
    const heartbeat = setInterval(() => out.write({ event: 'ping', data: String(Date.now()) }), 15_000);
    try { await work(emit); }
    catch (err) {
      console.error('[lesson] failed', err);
      emit({ type: 'error', code: 'failed', t: 0, message: explainFailure(err) });
    } finally { clearInterval(heartbeat); await out.drained(); }
  });
}

/** Server-sent events for the tutor: {type:'text'} pieces, then {type:'tool'} or {type:'done'}, or {type:'error'}. */
function tutorStream(c: Context, work: (send: (e: object) => void) => Promise<void>) {
  return streamSSE(c, async (stream) => {
    const out = sseWriter(stream);
    const send = (e: object) => out.write({ data: JSON.stringify(e) });
    try { await work(send); }
    catch (err) {
      console.error('[tutor] failed', String((err as Error)?.message ?? err).slice(0, 200));
      send({ type: 'error', message: 'The tutor could not answer just now. Check the internet connection and try again.' });
    } finally { await out.drained(); }
  });
}

// ---- lessons ----
// A page photo (or one PDF page drawn on the phone): the body is the image, x-source says 'photo' or 'pdf'.
app.post('/api/lessons', async (c) => {
  const type = c.req.header('content-type') || 'image/jpeg';
  if (!type.startsWith('image/')) return c.json({ error: 'Send the photo of the page as the body of the request, with an image/* content type.' }, 400);
  const image = Buffer.from(await c.req.arrayBuffer());
  if (image.length < 1000) return c.json({ error: 'That picture is too small to read.' }, 400);
  if (image.length > 15 * 1024 * 1024) return c.json({ error: 'That picture is too big: the limit is 15 MB.' }, 413);
  if (!withinAllowance(c)) return c.json({ error: 'That is a lot of pages for one day. Try again tomorrow.', code: 'daily-limit' }, 429);
  const source = c.req.header('x-source') === 'pdf' ? 'pdf' : 'photo';
  const ownerId = ownerOf(c);
  return lessonStream(c, (emit) => lessonFromImage({ image, ownerId, source }, emit));
});

// A science idea the student typed: {"text": "..."}.
app.post('/api/lessons/concept', async (c) => {
  const body = await c.req.json().catch(() => null);
  const text = String(body?.text ?? '').replace(/\s+/g, ' ').trim();
  if (text.length < 2) return c.json({ error: 'Type a science idea, like "pendulum".' }, 400);
  if (!withinAllowance(c)) return c.json({ error: 'That is a lot of lessons for one day. Try again tomorrow.', code: 'daily-limit' }, 429);
  const verdict = await guardWords(text, 'concept');
  if (!verdict.ok) return c.json({ error: verdict.message, code: 'unsafe' }, 422);
  const ownerId = ownerOf(c);
  return lessonStream(c, (emit) => lessonFromConcept({ text, ownerId }, emit));
});

app.get('/api/lessons/:id', async (c) => {
  const rec = await store.getRecord(c.req.param('id'));
  if (!rec) return c.json({ error: 'not found' }, 404);
  const { ownerId: _private, ...visible } = rec;
  return c.json(visible, 200, { 'Cache-Control': 'no-store' });
});

app.get('/api/lessons/:id/quiz', async (c) => {
  const quiz = await quizFor(c.req.param('id')).catch((e) => { console.warn('[quiz]', String(e?.message ?? e).slice(0, 160)); return null; });
  return quiz ? c.json(quiz) : c.json({ error: 'no quiz for this lesson yet' }, 404);
});

app.get('/api/files/:id/:name', async (c) => {
  const file = await store.getFile(c.req.param('id'), c.req.param('name'));
  if (!file) return c.text('not found', 404);
  return c.body(new Uint8Array(file.bytes), 200, { 'Content-Type': file.mime, 'Content-Length': String(file.bytes.length), 'Cache-Control': 'public, max-age=31536000, immutable' });
});

// ---- experiments: plan one for a new chapter (a page photo, or typed words), and the tutor's follow-ups ----
app.post('/api/experiments/plan', async (c) => {
  const type = c.req.header('content-type') || '';
  if (!withinAllowance(c)) return c.json({ error: 'That is a lot of chapters for one day. Try again tomorrow.', code: 'daily-limit' }, 429);
  try {
    if (type.startsWith('image/')) {
      const image = Buffer.from(await c.req.arrayBuffer());
      if (image.length < 1000) return c.json({ error: 'That picture is too small to read.' }, 400);
      if (image.length > 15 * 1024 * 1024) return c.json({ error: 'That picture is too big: the limit is 15 MB.' }, 413);
      return c.json(await planExperiment({ image }));
    }
    const body = await c.req.json().catch(() => null);
    const text = String(body?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (text.length < 2) return c.json({ error: 'Type a science idea, like "pendulum".' }, 400);
    const verdict = await guardWords(text, 'concept');
    if (!verdict.ok) return c.json({ error: verdict.message, code: 'unsafe' }, 422);
    return c.json(await planExperiment({ text }));
  } catch (e) { console.error('[experiment] failed', e); return c.json({ error: explainFailure(e), code: 'failed' }, 502); }
});

// {mode: 'question' | 'feedback', title, results: string[], question?, language}
app.post('/api/experiments/ask', async (c) => {
  const body = await c.req.json().catch(() => null);
  const mode = body?.mode === 'question' ? 'question' : 'feedback';
  const question = String(body?.question ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (mode === 'question') {
    if (question.length < 2) return c.json({ error: 'Ask a question.' }, 400);
    const verdict = await guardWords(question, 'tutor');
    if (!verdict.ok) return c.json({ error: verdict.message, code: 'unsafe' }, 422);
  }
  if (!withinAllowance(c)) return c.json({ error: 'That is a lot of questions for one day.', code: 'daily-limit' }, 429);
  const results = (Array.isArray(body?.results) ? body.results : []).slice(0, 10).map((r: unknown) => String(r).slice(0, 200));
  try { return c.json(await tutorNote({ mode, title: String(body?.title ?? '').slice(0, 100), results, question, language: body?.language === 'ta' ? 'ta' : 'en' })); }
  catch (e) { console.warn('[experiment] ask failed', String((e as Error)?.message).slice(0, 120)); return c.json({ error: explainFailure(e) }, 502); }
});

// ---- the tutor ----
const STEPS: readonly AgentStep[] = ['predict_direction', 'predict_period', 'setup', 'show_ghost', 'next_trial', 'fit', 'explain'];
const finite = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : NaN);

function readAgentState(raw: any): AgentState {
  const trials = (Array.isArray(raw.trials) ? raw.trials : []).slice(0, 8)
    .map((t: any) => ({ length_cm: finite(t.length_cm), period_s: finite(t.period_s), uncertainty_s: finite(t.uncertainty_s) || 0 }))
    .filter((t: { length_cm: number; period_s: number }) => t.length_cm > 0 && t.period_s > 0);
  const fit = raw.fit && Number.isFinite(finite(raw.fit.g_estimate))
    ? { relation: String(raw.fit.relation ?? '').slice(0, 60), slope: finite(raw.fit.slope), g_estimate: finite(raw.fit.g_estimate), error_pct: finite(raw.fit.error_pct), r2: finite(raw.fit.r2) }
    : undefined;
  return {
    step: raw.step,
    language: raw.language === 'ta' ? 'ta' : 'en',
    length_cm: finite(raw.length_cm) || undefined,
    prediction: {
      direction: typeof raw.prediction?.direction === 'string' ? raw.prediction.direction.slice(0, 60) : undefined,
      period_s: finite(raw.prediction?.period_s) || undefined,
    },
    trials,
    fit,
  };
}

// One agent turn: {lessonId, state}.
app.post('/api/agent', async (c) => {
  const body = await c.req.json().catch(() => null);
  const rec = body?.lessonId ? await store.getRecord(String(body.lessonId)) : null;
  if (!rec) return c.json({ error: 'lesson not found' }, 404);
  if (!STEPS.includes(body.state?.step)) return c.json({ error: 'unknown step' }, 400);
  const state = readAgentState(body.state);
  return tutorStream(c, async (send) => {
    const turn = await agentTurn(rec.plan, state, (text) => send({ type: 'text', text }));
    console.log(`[agent] ${state.step}: ${turn.model} ${turn.ms} ms → ${turn.tool.name}`);
    send({ type: 'tool', name: turn.tool.name, args: turn.tool.args, model: turn.model, ms: turn.ms });
  });
});

// A streamed explanation: {lessonId, language, prediction?, result?, verdict?}.
app.post('/api/explain', async (c) => {
  const body = await c.req.json().catch(() => null);
  const rec = body?.lessonId ? await store.getRecord(String(body.lessonId)) : null;
  if (!rec) return c.json({ error: 'lesson not found' }, 404);
  const language = body.language === 'ta' ? 'ta' : 'en';
  const short = (v: unknown) => (typeof v === 'string' ? v.slice(0, 600) : undefined);
  return tutorStream(c, async (send) => {
    const done = await explain(rec.plan, { language, prediction: short(body.prediction), result: short(body.result), verdict: short(body.verdict) }, (text) => send({ type: 'text', text }));
    console.log(`[explain] ${language}: ${done.model} ${done.ms} ms`);
    send({ type: 'done', model: done.model, ms: done.ms });
  });
});

// Show & Learn: name what the camera sees (or what was said) and pick the AR lab for it. The labs are built into the app.
app.post('/api/identify', async (c) => {
  const body = await c.req.json().catch(() => null);
  const text = typeof body?.text === 'string' ? body.text : '';
  const base64 = typeof body?.image === 'string' ? body.image.replace(/^data:image\/\w+;base64,/, '') : '';
  const image = base64 && base64.length < 1_500_000 ? Buffer.from(base64, 'base64') : null;
  try {
    const found = await identify(image, text);
    console.log(`[identify] "${text.slice(0, 60)}" → ${found.object} (${found.lab}) ${found.ms} ms`);
    return c.json(found);
  } catch (e) {
    console.warn('[identify] failed', (e as Error)?.message);
    return c.json({ error: 'could not identify' }, 502);
  }
});

// ---- the web build, for trying the app in a phone's browser (the Android app carries its own copy) ----
const webDist = process.env.WEB_DIST || path.resolve('../web/dist');
if (fs.existsSync(webDist)) {
  const forever = 'public, max-age=31536000, immutable';
  app.use('/assets/*', async (c, next) => { await next(); if (c.res.status === 200) c.res.headers.set('Cache-Control', forever); });
  app.use('/*', serveStatic({ root: path.relative(process.cwd(), webDist) || '.' }));
  app.get('*', (c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'not found' }, 404) : c.html(fs.readFileSync(path.join(webDist, 'index.html'), 'utf8'), 200, { 'Cache-Control': 'no-cache' })));
  console.log(`[web] serving ${webDist}`);
}

const server = serve({ fetch: app.fetch, port: config.port }, (info) =>
  console.log(`[server] http://localhost:${info.port} (Gemini key ${config.geminiKey ? 'set' : 'MISSING'}, Groq key ${config.groqKey ? 'set' : 'MISSING'})`));
if (!config.geminiKey) console.warn('[server] GEMINI_API_KEY is not set: put it in apps/server/.env.local');
if (!config.groqKey) console.warn('[server] GROQ_API_KEY is not set: put it in apps/server/.env.local');

// ---- the voice tutor: a WebSocket at /api/live that relays to the Gemini Live API ----
const sockets = new WebSocketServer({ noServer: true, maxPayload: 2 * 1024 * 1024 });
const gate = new LiveGate(LIVE_LIMITS);
(server as any).on('upgrade', (req: any, socket: any, head: any) => {
  if (!String(req.url).startsWith('/api/live')) { socket.destroy(); return; }
  const address = liveAddress(req);
  sockets.handleUpgrade(req, socket, head, (ws) => {
    const seat = gate.admit(address);
    if (!seat.ok) {
      console.warn(`[live] refused (${seat.code}); ${gate.openTotal} open`);
      try { ws.send(JSON.stringify({ type: 'error', code: seat.code, message: seat.message })); ws.close(1013, seat.code); } catch { /* gone */ }
      return;
    }
    ws.once('close', seat.release);
    handleLiveSocket(ws, LIVE_LIMITS).catch((e) => { console.error('[live]', e); try { ws.close(); } catch { /* gone */ } });
  });
});
