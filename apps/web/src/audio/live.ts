// The voice tutor in the app. It talks to the server's /api/live WebSocket (which relays to Gemini Live):
// the microphone goes up as 16 kHz PCM, the tutor's voice comes back as 24 kHz PCM and plays as it arrives,
// and transcripts of both sides come as text. The microphone can be switched off while the session stays
// open, so asking a second question costs no new session.
import { sound } from './sound';
import { wsUrl } from '../lib/config';

export type TutorState = 'off' | 'connecting' | 'ready' | 'listening' | 'thinking' | 'acting' | 'speaking' | 'interrupted' | 'reconnecting' | 'unavailable';
export type TutorEvents = {
  onState?: (state: TutorState, detail?: string) => void;
  onTranscript?: (role: 'user' | 'model', text: string, final: boolean) => void;
  /** a typed question that was held back by the child-safe check; `message` is what to show instead */
  onGuarded?: (message: string) => void;
};

/** Why the server ended or refused a session on purpose (limits in apps/server/src/live.ts). Asking again starts a new one. */
export type TutorRest = 'idle' | 'max-length' | 'busy' | 'address-busy' | 'address-hour';
const REST_CODES: readonly string[] = ['idle', 'max-length', 'busy', 'address-busy', 'address-hour'];
const RETRY_AFTER_MS = [800, 1600, 3200];

const MIC_RATE = 16000, VOICE_RATE = 24000;
const SOUND_LEVEL = 0.0004; // mean square of a chunk that has someone speaking in it

const toBase64 = (buffer: ArrayBuffer) => {
  const bytes = new Uint8Array(buffer);
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The microphone, resampled to 16 kHz 16-bit chunks. */
class Mic {
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private node: ScriptProcessorNode | null = null;
  /** performance.now() of the last chunk with sound in it */
  lastSoundAt = 0;

  get open() { return !!this.stream; }

  async openStream(ctx: AudioContext, onChunk: (b64: string) => void) {
    if (this.stream) return;
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    this.source = ctx.createMediaStreamSource(this.stream);
    this.node = ctx.createScriptProcessor(4096, 1, 1);
    const step = ctx.sampleRate / MIC_RATE;
    this.node.onaudioprocess = (e) => {
      const input = e.inputBuffer.getChannelData(0);
      const pcm = new Int16Array(Math.floor(input.length / step));
      let power = 0;
      for (let i = 0; i < pcm.length; i++) {
        // average the input samples that fall inside this output sample
        const from = Math.floor(i * step), to = Math.min(input.length, Math.floor((i + 1) * step));
        let sum = 0;
        for (let j = from; j < to; j++) sum += input[j]!;
        const v = to > from ? sum / (to - from) : 0;
        power += v * v;
        pcm[i] = Math.max(-1, Math.min(1, v)) * 32767;
      }
      if (pcm.length && power / pcm.length > SOUND_LEVEL) this.lastSoundAt = performance.now();
      onChunk(toBase64(pcm.buffer));
    };
    this.source.connect(this.node);
    this.node.connect(ctx.destination); // a script processor only runs when connected; it writes silence
  }

  close() {
    try { this.node?.disconnect(); this.source?.disconnect(); } catch { /* already gone */ }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = this.source = this.node = null;
  }
}

/** Plays the tutor's voice chunks back to back, with no gaps. */
class Voice {
  private playing: AudioBufferSourceNode[] = [];
  private nextAt = 0;
  muted = false;
  /** when the last queued chunk ends, in AudioContext seconds */
  get endsAt() { return this.nextAt; }

  play(ctx: AudioContext, b64: string) {
    if (this.muted) return;
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength >> 1);
    const buffer = ctx.createBuffer(1, pcm.length, VOICE_RATE);
    const out = buffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) out[i] = pcm[i]! / 32768;
    const node = ctx.createBufferSource();
    node.buffer = buffer;
    node.connect(ctx.destination);
    this.nextAt = Math.max(this.nextAt, ctx.currentTime + 0.05);
    node.start(this.nextAt);
    this.nextAt += buffer.duration;
    node.onended = () => { this.playing = this.playing.filter((n) => n !== node); };
    this.playing.push(node);
  }

  cut() {
    for (const node of this.playing) { try { node.stop(); } catch { /* finished */ } }
    this.playing = [];
    this.nextAt = 0;
  }
}

export class LiveTutor {
  private socket: WebSocket | null = null;
  private mic = new Mic();
  private voice = new Voice();
  private state: TutorState = 'off';
  private micOn = false;
  private ready = false;
  private ended = false;
  private retries = 0;
  private lastError = '';
  private opening: Promise<void> | null = null;
  private heard = { user: '', model: '' };
  private spoke = false;
  /** set when the server ended or refused the session on purpose, with the words to show */
  rest: { code: TutorRest; message: string } | null = null;

  constructor(private lessonId: string, private language: 'en' | 'ta', private events: TutorEvents = {}) {}

  get current() { return this.state; }
  get listening() { return this.micOn; }
  get active() { return this.state !== 'off' && this.state !== 'unavailable'; }
  /** was there sound at the microphone in the last `ms` milliseconds? */
  heardRecently(ms: number) { return performance.now() - this.mic.lastSoundAt < ms; }

  private become(state: TutorState, detail?: string) {
    if (state === this.state) return;
    this.state = state;
    this.events.onState?.(state, detail);
  }
  private idle() { return this.micOn ? 'listening' : 'ready'; }

  /** Opens the session (no microphone yet). Resolves when the tutor can take a question. */
  connect(): Promise<void> {
    if (this.socket?.readyState === WebSocket.OPEN && this.ready) return Promise.resolve();
    return (this.opening ??= this.openWithRetries().finally(() => { this.opening = null; }));
  }

  private async openWithRetries() {
    for (let attempt = 0; ; attempt++) {
      try { return await this.openOnce(); }
      catch (e) {
        // the lesson may still be saving on the server; give it a moment
        if (attempt < 3 && /not found|did not answer/i.test(String((e as Error)?.message))) { this.become('connecting'); await wait(1500); continue; }
        throw e;
      }
    }
  }

  private async openOnce() {
    this.ended = false;
    this.rest = null;
    this.lastError = '';
    sound.unlock();
    this.become(this.retries ? 'reconnecting' : 'connecting');
    const socket = new WebSocket(wsUrl('/api/live'));
    this.socket = socket;
    await new Promise<void>((ok, no) => { socket.onopen = () => ok(); socket.onerror = () => no(new Error('voice connection failed')); });
    socket.send(JSON.stringify({ type: 'start', lessonId: this.lessonId, language: this.language }));
    socket.onmessage = (e) => { try { void this.handle(JSON.parse(e.data)); } catch (err) { console.warn('[tutor] bad message', err); } };
    socket.onclose = () => this.lost();
    // wait for the server's "ready", or for it to say why not
    const deadline = Date.now() + 12000;
    while (!this.ready) {
      if (this.lastError) throw new Error(this.lastError);
      if (this.state === 'unavailable') throw new Error('unavailable');
      if (Date.now() > deadline) throw new Error('tutor did not answer');
      await wait(50);
    }
    this.retries = 0;
  }

  /** Switches the microphone on (asking permission the first time). */
  async listen() {
    if (this.socket?.readyState !== WebSocket.OPEN) await this.connect();
    if (!sound.ctx) await sound.whenReady();
    await this.mic.openStream(sound.ctx!, (chunk) => { if (this.micOn && this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ type: 'audio', data: chunk })); });
    this.micOn = true;
    if (this.state === 'ready' || this.state === 'interrupted') this.become('listening');
  }

  /** Stops listening but keeps the session for the next question. */
  mute() {
    this.micOn = false;
    if (this.state === 'listening') this.become('ready');
  }

  setOutputMuted(muted: boolean) { this.voice.muted = muted; if (muted) this.voice.cut(); }
  sendText(text: string) { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ type: 'text', text })); }
  /** A typed question. The server checks it is child-safe before the tutor sees it. */
  sendAsk(text: string) { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ type: 'ask', text })); }

  private async handle(m: any) {
    // sound waits for the first touch of the page; the rest of the session does not
    if (!sound.ctx && (m.type === 'audio' || m.type === 'turnComplete')) await sound.whenReady();
    switch (m.type) {
      case 'ready': this.ready = true; this.become(this.idle()); break;
      case 'reconnecting': this.ready = false; this.voice.cut(); this.become('reconnecting'); break;
      case 'audio':
        this.spoke = true;
        this.voice.play(sound.ctx!, m.data);
        if (!this.voice.muted) this.become('speaking');
        break;
      case 'transcript': this.transcript(m); break;
      case 'turnComplete': {
        if (this.heard.model) this.events.onTranscript?.('model', this.heard.model, true);
        this.heard.model = ''; this.spoke = false;
        // the end of the speech is still queued; go back to listening once it has played
        const tail = Math.max(0, (this.voice.endsAt - sound.ctx!.currentTime) * 1000);
        setTimeout(() => { if (this.state === 'speaking' || this.state === 'thinking') this.become(this.idle()); }, tail);
        break;
      }
      case 'interrupted':
        this.voice.cut(); this.heard.model = ''; this.become('interrupted');
        setTimeout(() => { if (this.state === 'interrupted') this.become(this.idle()); }, 600);
        break;
      case 'guarded': this.become(this.idle()); this.events.onGuarded?.(String(m.message ?? '')); break;
      case 'error': this.failed(m); break;
      case 'closed': this.closedByServer(m); break;
    }
  }

  private transcript(m: { role: 'user' | 'model'; text: string; final: boolean }) {
    this.heard[m.role] += m.text;
    this.events.onTranscript?.(m.role, this.heard[m.role], !!m.final);
    if (m.role !== 'user') return;
    if (m.final) this.heard.user = '';
    if (this.state === 'listening' || (m.final && this.state === 'interrupted')) this.become('thinking');
  }

  private failed(m: any) {
    console.warn('[tutor]', m.message);
    if (REST_CODES.includes(String(m.code))) this.rest = { code: m.code, message: String(m.message ?? '') };
    if (this.ready) return;
    this.lastError = String(m.message);
    if (/not found/i.test(this.lastError)) this.socket?.close(); // the lesson is still being saved: connect() retries
    else this.become('unavailable', m.message);
  }

  private closedByServer(m: any) {
    this.ready = false;
    if (REST_CODES.includes(String(m.reason))) {
      // a limit ended it (quiet for a while, or very long): microphone off, and asking again opens a new session
      this.rest = { code: m.reason, message: String(m.message ?? '') };
      this.mic.close();
      this.micOn = false;
    }
    if (!this.ended) this.become('unavailable', this.rest ? this.rest.message : m.reason);
  }

  private lost() {
    this.ready = false;
    this.socket = null;
    if (this.ended) { this.become('off'); return; }
    if (this.lastError || this.rest) return; // already being handled, or ended on purpose
    const delay = RETRY_AFTER_MS[this.retries];
    if (delay === undefined) { this.become('unavailable', 'connection lost'); return; }
    this.retries++;
    this.become('reconnecting');
    setTimeout(() => { if (!this.ended) this.connect().catch(() => this.become('unavailable', 'connection lost')); }, delay);
  }

  /** Ends the session and releases the microphone. */
  stop() {
    this.ended = true;
    this.voice.cut();
    this.mic.close();
    this.micOn = false;
    if (this.socket?.readyState === WebSocket.OPEN) { try { this.socket.send(JSON.stringify({ type: 'end' })); } catch { /* closing anyway */ } this.socket.close(); }
    this.socket = null;
    this.ready = false;
    this.become('off');
  }
}
