// The voice tutor. The app opens a WebSocket here; this module opens a Gemini Live session on its behalf, so the key
// never leaves the server. The app sends 16 kHz microphone audio and typed questions; it gets back 24 kHz speech and
// transcripts.
//
//   app → server  {type:'start', lessonId, language?} {type:'audio', data:<base64 pcm16>} {type:'text', text}
//                 {type:'ask', text} (typed question, checked first) {type:'tool-result', id, result} {type:'end'}
//   server → app  {type:'ready', resumed?} {type:'audio', data} {type:'transcript', role, text, final} {type:'turnComplete'}
//                 {type:'interrupted'} {type:'tool', id, name, args} {type:'reconnecting'} {type:'guarded', message}
//                 {type:'error', message, code?} {type:'closed', reason?, message?}
import type { WebSocket } from 'ws';
import { Modality, type LiveServerMessage, type Session } from '@google/genai';
import type { LessonRecord } from '@vigyan/shared';
import { config } from './config.js';
import { gemini } from './gemini.js';
import { guardWords } from './guard.js';
import { store } from './store.js';

// ---- limits: an open session costs money by the minute and the endpoint has no sign-in ----
export type LiveLimits = {
  perAddress: number;        // open at once from one network address (a classroom shares one)
  total: number;             // open at once on this server
  newPerAddressHour: number; // sessions one address may start per hour
  idleMs: number;            // quiet this long ends a session
  maxMs: number;             // longest a session may last
};
const fromEnv = (name: string, fallback: number) => { const n = Number(process.env[name]); return Number.isFinite(n) && n > 0 ? n : fallback; };
export const readLiveLimits = (): LiveLimits => ({
  perAddress: fromEnv('LIVE_MAX_PER_ADDRESS', 60),
  total: fromEnv('LIVE_MAX_OPEN', 300),
  newPerAddressHour: fromEnv('LIVE_NEW_PER_ADDRESS_HOUR', 600),
  idleMs: fromEnv('LIVE_IDLE_SECONDS', 180) * 1000,
  maxMs: fromEnv('LIVE_MAX_MINUTES', 30) * 60_000,
});
export const LIVE_LIMITS = readLiveLimits();

const SAY = {
  busy: 'Many people are talking to the tutor right now. Try asking again in a minute.',
  'address-busy': 'Many people on this network are talking to the tutor right now. Try asking again in a minute.',
  'address-hour': 'The tutor was opened many times from this network in the last hour. Try again a little later.',
  idle: 'It has been quiet for a while, so the tutor went to sleep. Tap Ask whenever you want to talk again.',
  'max-length': 'That was a long chat! Have a short break, then tap Ask to begin a new one.',
} as const;
type Refusal = 'busy' | 'address-busy' | 'address-hour';

const HOUR = 3_600_000;

/** Decides whether another session may open, and tracks the ones that are. */
export class LiveGate {
  private openBy = new Map<string, number>();
  private openAll = 0;
  private startedBy = new Map<string, number[]>();
  constructor(private limits: LiveLimits, private clock: () => number = Date.now) {}

  get openTotal() { return this.openAll; }
  openFrom(address: string) { return this.openBy.get(address) ?? 0; }

  /** Lets a session in (call `release` once when it ends) or says why it cannot come in. */
  admit(address: string): { ok: true; release: () => void } | { ok: false; code: Refusal; message: string } {
    const now = this.clock();
    const recent = (this.startedBy.get(address) ?? []).filter((t) => now - t < HOUR);
    this.startedBy.set(address, recent);
    const no = (code: Refusal) => ({ ok: false as const, code, message: SAY[code] });
    if (this.openAll >= this.limits.total) return no('busy');
    if (this.openFrom(address) >= this.limits.perAddress) return no('address-busy');
    if (recent.length >= this.limits.newPerAddressHour) return no('address-hour');

    recent.push(now);
    if (this.startedBy.size > 20_000) this.forgetOld(now);
    this.openAll++;
    this.openBy.set(address, this.openFrom(address) + 1);
    let done = false;
    return { ok: true, release: () => {
      if (done) return;
      done = true;
      this.openAll = Math.max(0, this.openAll - 1);
      const left = this.openFrom(address) - 1;
      if (left > 0) this.openBy.set(address, left); else this.openBy.delete(address);
    } };
  }
  private forgetOld(now: number) {
    for (const [address, times] of this.startedBy) {
      const kept = times.filter((t) => now - t < HOUR);
      if (kept.length) this.startedBy.set(address, kept); else this.startedBy.delete(address);
    }
  }
}

export const liveAddress = (req: { headers: Record<string, string | string[] | undefined>; socket?: { remoteAddress?: string } }) =>
  String(req.headers['x-forwarded-for'] ?? '').split(',')[0]?.trim() || req.socket?.remoteAddress || 'local';

/** Is there sound in this base64 16-bit PCM chunk, rather than silence? */
export function hasSound(b64: string): boolean {
  const pcm = Buffer.from(b64, 'base64');
  const samples = pcm.length >> 1;
  if (!samples) return false;
  let power = 0;
  for (let i = 0; i < samples; i++) { const s = pcm.readInt16LE(i * 2) / 32768; power += s * s; }
  return power / samples > 0.0004;
}

/** Ends a session after `idleMs` without activity, or after `maxMs` no matter what. */
export class SessionClock {
  private quiet?: NodeJS.Timeout;
  private cap?: NodeJS.Timeout;
  private over = false;
  constructor(private limits: Pick<LiveLimits, 'idleMs' | 'maxMs'>, private onEnd: (why: 'idle' | 'max-length') => void) {
    this.cap = setTimeout(() => this.finish('max-length'), limits.maxMs);
    this.touch();
  }
  touch() {
    if (this.over) return;
    clearTimeout(this.quiet);
    this.quiet = setTimeout(() => this.finish('idle'), this.limits.idleMs);
  }
  stop() { this.over = true; clearTimeout(this.quiet); clearTimeout(this.cap); }
  private finish(why: 'idle' | 'max-length') { if (!this.over) { this.stop(); this.onEnd(why); } }
}

// ---- what the tutor is told ----
const SPOKEN = { en: 'English', ta: 'Tamil' } as const;
type Language = keyof typeof SPOKEN;

function brief(rec: LessonRecord, language: Language): string {
  const { plan } = rec;
  const tamil = language === 'ta' ? ' (plain spoken Tamil; scientific terms and units as a Tamil Nadu school book writes them; say numbers clearly)' : '';
  return `You are the voice of VIGYAN LENS, a warm and curious science tutor talking with a school student about one textbook page.
Speak ${SPOKEN[language]}${tamil}. Answer in one to three short, concrete, child-safe sentences, with words a 12-year-old knows; explain any page word they may not know in a few words. You may finish with a short question that helps them learn. Never read out ids or JSON.

Stay on the page: say only what THE PAGE says or what plain, well-established school science says about the same idea. If asked for more, say so briefly and offer what the page does cover. Questions the student typed arrive starting with "THE STUDENT TYPED".

THE PAGE (${plan.chapter}; concept "${plan.concept}"):
${plan.summary}
Formula: ${plan.key_formula || 'none'}
Facts:
${plan.facts.map((f) => `- ${f}`).join('\n')}`;
}

const RECONNECTS = 4;

export async function handleLiveSocket(ws: WebSocket, limits: Pick<LiveLimits, 'idleMs' | 'maxMs'> = LIVE_LIMITS): Promise<void> {
  let session: Session | null = null;
  let instructions = '', voice = 'Kore', resume: string | undefined;
  let retries = 0, weClosed = false, socketGone = false;
  const waiting: any[] = []; // messages that arrived before the session was open (audio is dropped, the rest waits)

  const tell = (m: object) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };
  const hangUp = () => { weClosed = true; try { session?.close(); } catch { /* already closed */ } session = null; };

  const clock = new SessionClock(limits, (why) => {
    console.log(`[live] ended: ${why}`);
    tell({ type: 'closed', reason: why, message: SAY[why] });
    hangUp();
    setTimeout(() => { try { ws.close(1000, why); } catch { /* gone */ } }, 50);
  });
  ws.once('close', () => { socketGone = true; clock.stop(); hangUp(); });

  const onGeminiMessage = (m: LiveServerMessage) => {
    const content = m.serverContent;
    for (const part of content?.modelTurn?.parts ?? []) if (part.inlineData?.data) tell({ type: 'audio', data: part.inlineData.data });
    if (content?.inputTranscription?.text) tell({ type: 'transcript', role: 'user', text: content.inputTranscription.text, final: !!(content as any).inputTranscription?.finished });
    if (content?.outputTranscription?.text) tell({ type: 'transcript', role: 'model', text: content.outputTranscription.text, final: !!(content as any).outputTranscription?.finished });
    if (content?.interrupted) tell({ type: 'interrupted' });
    if (content?.turnComplete) tell({ type: 'turnComplete' });
    const handle = (m as any).sessionResumptionUpdate;
    if (handle?.resumable && handle.newHandle) resume = handle.newHandle;
    // no tools are declared yet, so a call can only be answered with "unknown"
    const calls = m.toolCall?.functionCalls;
    if (calls?.length) session?.sendToolResponse({ functionResponses: calls.map((c) => ({ id: c.id, name: c.name, response: { result: { ok: false, reason: `unknown tool ${c.name}` } } })) });
  };

  const open = async (): Promise<void> => {
    if (!instructions) return;
    const opened = await gemini().live.connect({
      model: config.gemini.live.id,
      config: {
        responseModalities: [Modality.AUDIO],
        systemInstruction: instructions,
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
        sessionResumption: resume ? { handle: resume } : {},
        contextWindowCompression: { slidingWindow: {} },
      } as any,
      callbacks: {
        onopen: () => {},
        onmessage: (m: LiveServerMessage) => {
          try { onGeminiMessage(m); } catch (e) { console.error('[live] message', e); tell({ type: 'error', message: String((e as Error)?.message ?? e) }); }
        },
        onerror: (e: any) => { console.error('[live] gemini error', e?.message ?? e); tell({ type: 'error', message: String(e?.message ?? e) }); },
        onclose: (e: any) => {
          if (session !== opened) return;
          session = null;
          if (weClosed || socketGone) { tell({ type: 'closed', reason: e?.reason }); return; }
          // Gemini ended it (time limit, network): come back to the same lesson, resuming where possible
          if (retries++ >= RECONNECTS) { tell({ type: 'closed', reason: 'session ended' }); return; }
          tell({ type: 'reconnecting' });
          open().then(() => tell({ type: 'ready', resumed: !!resume }), (err) => { console.error('[live] reconnect failed', err?.message ?? err); tell({ type: 'closed', reason: 'reconnect failed' }); });
        },
      },
    });
    session = opened;
  };

  const forward = (m: any) => {
    if (!session) { if (m.type !== 'audio') waiting.push(m); return; }
    if (m.type === 'audio' && typeof m.data === 'string') session.sendRealtimeInput({ audio: { data: m.data, mimeType: 'audio/pcm;rate=16000' } });
    else if (m.type === 'text' && typeof m.text === 'string') session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: m.text }] }], turnComplete: true });
    else if (m.type === 'end') hangUp();
  };

  ws.on('message', async (raw) => {
    let m: any;
    try { m = JSON.parse(raw.toString()); } catch { return; }
    // the student is here when sound reaches the microphone, or when they type or start a lesson
    if (m.type === 'audio' ? typeof m.data === 'string' && hasSound(m.data) : ['text', 'ask', 'start'].includes(m.type)) clock.touch();
    try {
      if (m.type === 'tool-result') return;
      if (m.type === 'ask') {
        const question = String(m.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 400);
        if (!question) return;
        const verdict = await guardWords(question, 'tutor'); // a spoken question cannot be checked first; a typed one can
        if (!verdict.ok) { tell({ type: 'guarded', message: verdict.message }); return; }
        forward({ type: 'text', text: `THE STUDENT TYPED A QUESTION: "${question}" Answer it briefly, then stop.` });
      } else if (m.type === 'start') {
        const rec = await store.getRecord(String(m.lessonId ?? ''));
        if (!rec) { tell({ type: 'error', message: 'lesson not found' }); return; }
        const language: Language = m.language === 'ta' || m.language === 'en' ? m.language : rec.plan.language === 'ta' ? 'ta' : 'en';
        instructions = brief(rec, language);
        voice = config.voices.narrator[language] ?? 'Kore';
        await open();
        tell({ type: 'ready' });
        for (const queued of waiting.splice(0)) forward(queued);
      } else forward(m);
    } catch (e) { console.error('[live] dispatch', (e as Error)?.message ?? e); tell({ type: 'error', message: String((e as Error)?.message ?? e) }); }
  });
}
