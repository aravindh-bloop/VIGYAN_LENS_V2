// The sensor service: ONE place that starts and stops the phone's sensors for experiments.
//
//   motion   gyroscope + accelerometer (DeviceMotionEvent), capped at 50 Hz
//   magnet   magnetometer: the Generic Sensor API if the WebView has it, else the native plugin (VigyanSensors)
//   mic      WebAudio AnalyserNode, FFT 2048, frames at ~20 Hz; no raw audio is stored or sent
//   camera   getUserMedia, requestVideoFrameCallback, downscaled to a tiny frame on an offscreen canvas; torch
//
// Lifecycle: a channel starts when its first listener arrives and stops with its last. `claim()` says which channels the
// open experiment may use, and any other is refused, so camera + mic + fast sensors never run together by accident.
// Everything stops when the app is backgrounded and when the experiment ends (`release()`).
//
// Simulated Demo Mode: when on (the student's choice, or because a sensor is missing and they accepted the demo), a
// channel runs the experiment's own simulator instead of the hardware, through the same listeners.
import { registerPlugin } from '@capacitor/core';
import { isNative } from '../lib/native';
import type { MotionSample } from '../physics/period';

export type Channel = 'motion' | 'magnet' | 'mic' | 'camera';
export type MagSample = { t: number; x: number; y: number; z: number; mag: number };
export type MicFrame = { t: number; rms: number; db: number; peakHz: number | null; peakDb: number; spectrum: Float32Array; binHz: number; sampleRate: number; time: Float32Array };
export type CamFrame = { t: number; w: number; h: number; data: Uint8ClampedArray };
type Payload = { motion: MotionSample; magnet: MagSample; mic: MicFrame; camera: CamFrame };
export type Availability = 'yes' | 'no' | 'unknown';
export type Sim<C extends Channel> = (emit: (s: Payload[C]) => void) => () => void;

export const MOTION_HZ = 50, MAG_HZ = 20, MIC_FPS = 20, FFT_SIZE = 2048;
export const CAM_W = 64, CAM_H = 48;

type NativeSensors = { startMotion(o: { hz: number }): Promise<{ gyro: boolean }>; stopMotion(): Promise<void>; addListener(e: 'motion', cb: (d: { t: number; ax: number; ay: number; az: number; gx: number; gy: number; gz: number }) => void): Promise<{ remove(): Promise<void> }>; startMagnet(o: { hz: number }): Promise<void>; stopMagnet(): Promise<void>; setTorch(o: { on: boolean }): Promise<void>; addListener(e: 'magnet', cb: (d: { x: number; y: number; z: number }) => void): Promise<{ remove(): Promise<void> }> };
const Native = isNative ? registerPlugin<NativeSensors>('VigyanSensors') : null;

type Stopper = () => void;
/** Something went wrong with a sensor: the student refused or took away the permission, another app took the sensor, it is missing, or it went quiet. */
export type Trouble = { channel: Channel; kind: 'denied' | 'ended' | 'unavailable' | 'stalled' };

export class SensorService {
  private allowed: Set<Channel> | null = null;
  private listeners: { [C in Channel]: Set<(s: any) => void> } = { motion: new Set(), magnet: new Set(), mic: new Set(), camera: new Set() };
  private stoppers: Partial<Record<Channel, Stopper>> = {};
  private sims: { [C in Channel]?: Sim<C> } = {};
  private demo = false;
  private camOpts = { torch: false, fps: 30, facing: 'environment' as 'environment' | 'user' };
  private cam: { stream: MediaStream; track: MediaStreamTrack; video: HTMLVideoElement } | null = null;
  private onChange = new Set<() => void>();
  private troubleFns = new Set<(t: Trouble) => void>();
  private seen: Partial<Record<Channel, number>> = {};

  constructor() {
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.stopAll(); });
    window.addEventListener('pagehide', () => this.stopAll());
  }

  // ---- policy
  /** Which channels the open experiment may use. Anything else is refused. */
  claim(channels: Channel[]) { this.stopAll(); this.allowed = new Set(channels); }
  /** The experiment ended: stop everything and forget its simulators. */
  release() { this.stopAll(); this.allowed = null; this.sims = {}; this.setTorch(false); }
  setDemo(on: boolean) { this.demo = on; this.onChange.forEach((f) => f()); }
  get isDemo() { return this.demo; }
  /** An experiment registers what each channel would produce in the demo. */
  setSim<C extends Channel>(c: C, sim: Sim<C>) { (this.sims as any)[c] = sim; }
  active(): Channel[] { return (Object.keys(this.stoppers) as Channel[]); }
  watch(fn: () => void) { this.onChange.add(fn); return () => { this.onChange.delete(fn); }; }

  // ---- trouble: a sensor that cannot start, was taken away, or went quiet is reported, never left to hang
  onTrouble(fn: (t: Trouble) => void) { this.troubleFns.add(fn); return () => { this.troubleFns.delete(fn); }; }
  raise(channel: Channel, kind: Trouble['kind']) { this.troubleFns.forEach((f) => f({ channel, kind })); }
  /** When data last arrived on a channel (performance.now() ms), or undefined. */
  lastSeen(c: Channel) { return this.seen[c]; }

  // ---- capability detection (does not start anything, except `probe`)
  available(c: Channel): Availability {
    switch (c) {
      case 'motion': return 'DeviceMotionEvent' in window ? 'yes' : 'no';
      case 'magnet': return isNative || 'Magnetometer' in window ? 'unknown' : 'no';
      case 'mic': return navigator.mediaDevices ? 'unknown' : 'no';
      case 'camera': return navigator.mediaDevices ? 'unknown' : 'no';
    }
  }
  /** Start a channel for up to `ms` and report whether data arrived: the "is the sensor really there" check. */
  async probe(c: Channel, ms = 1500): Promise<boolean> {
    if (this.demo) return true;
    return new Promise((resolve) => {
      let got = false;
      const off = this.on(c, () => { got = true; clearTimeout(timer); off(); resolve(true); }, { noSim: true });
      const timer = setTimeout(() => { off(); resolve(got); }, ms);
    });
  }

  // ---- listening
  /** Listen to a channel; the returned function stops listening (and the channel, if nobody else is). */
  on<C extends Channel>(c: C, fn: (s: Payload[C]) => void, o: { noSim?: boolean } = {}): () => void {
    if (this.allowed && !this.allowed.has(c)) { console.warn(`[sensors] ${c} is not claimed by this experiment`); return () => {}; }
    const set = this.listeners[c];
    set.add(fn);
    if (set.size === 1) void this.begin(c, o.noSim ?? false);
    return () => { set.delete(fn); if (!set.size) this.end(c); };
  }

  private emit<C extends Channel>(c: C, s: Payload[C]) { this.seen[c] = performance.now(); for (const f of this.listeners[c]) f(s); }
  private async begin(c: Channel, noSim: boolean) {
    const sim = this.sims[c] as Sim<any> | undefined;
    let stop: Stopper | void = undefined;
    try {
      if (this.demo && sim && !noSim) stop = sim((s) => this.emit(c, s));
      else if (c === 'motion') stop = await this.startMotionBest();
      else if (c === 'magnet') stop = await this.startMagnet();
      else if (c === 'mic') stop = await this.startMic();
      else stop = await this.startCamera();
    } catch (e) {
      console.warn(`[sensors] ${c} failed`, e);
      const name = (e as { name?: string })?.name ?? '';
      this.raise(c, name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable');
    }
    if (!stop && !(this.demo && sim && !noSim) && (c === 'magnet')) this.raise(c, 'unavailable');
    if (!this.listeners[c].size) { stop?.(); return; } // nobody is listening any more
    if (stop) this.stoppers[c] = stop;
    this.onChange.forEach((f) => f());
  }
  private end(c: Channel) { this.stoppers[c]?.(); delete this.stoppers[c]; this.onChange.forEach((f) => f()); }
  stopAll() { for (const c of Object.keys(this.stoppers) as Channel[]) this.end(c); }

  // ---- motion
  /** In the app: the native sensors at full precision (the WebView rounds the accelerometer to 0.1 m/s²). In a browser, or if
   *  the native start fails: DeviceMotionEvent. */
  private async startMotionBest(): Promise<Stopper> {
    if (Native) {
      try {
        let base = 0;
        const h = await Native.addListener('motion', (d) => {
          const now = performance.now(); base ||= now - d.t; // sensor clock → page clock, once
          this.emit('motion', { t: d.t + base, rot: { alpha: d.gz, beta: d.gx, gamma: d.gy }, acc: { x: d.ax, y: d.ay, z: d.az } });
        });
        await Native.startMotion({ hz: MOTION_HZ });
        return () => { void h.remove(); void Native!.stopMotion().catch(() => {}); };
      } catch (e) { console.warn('[sensors] native motion unavailable, using the web sensor', e); }
    }
    return this.startMotion();
  }
  private startMotion(): Stopper {
    let last = 0;
    const on = (e: DeviceMotionEvent) => {
      const t = performance.now();
      if (t - last < 1000 / MOTION_HZ - 2) return; // capped at 50 Hz
      last = t;
      const r = e.rotationRate, a = e.accelerationIncludingGravity;
      const s: MotionSample = {
        t,
        rot: r && r.alpha != null && r.beta != null && r.gamma != null ? { alpha: r.alpha, beta: r.beta, gamma: r.gamma } : null,
        acc: a && a.x != null && a.y != null && a.z != null ? { x: a.x, y: a.y, z: a.z } : null,
      };
      if (s.rot || s.acc) this.emit('motion', s);
    };
    void motionPermission().then((p) => { if (p === 'denied') this.raise('motion', 'denied'); });
    window.addEventListener('devicemotion', on);
    return () => window.removeEventListener('devicemotion', on);
  }

  // ---- magnetometer
  private async startMagnet(): Promise<Stopper | void> {
    if (Native) { // the native sensor is reliable; the Generic Sensor API is not in every WebView
      const h = await Native.addListener('magnet', (d) => this.emit('magnet', { t: performance.now(), x: d.x, y: d.y, z: d.z, mag: Math.hypot(d.x, d.y, d.z) }));
      await Native.startMagnet({ hz: MAG_HZ });
      return () => { void h.remove(); void Native!.stopMagnet().catch(() => {}); };
    }
    const M = (window as any).Magnetometer;
    if (!M) return;
    const s = new M({ frequency: MAG_HZ });
    s.addEventListener('reading', () => this.emit('magnet', { t: performance.now(), x: s.x, y: s.y, z: s.z, mag: Math.hypot(s.x, s.y, s.z) }));
    s.start();
    return () => s.stop();
  }

  // ---- microphone
  private async startMic(): Promise<Stopper> {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    stream.getTracks().forEach((t) => { t.onended = () => this.raise('mic', 'ended'); });
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = FFT_SIZE; an.smoothingTimeConstant = 0.3;
    src.connect(an); // not connected to the speakers: no feedback, nothing is played or recorded
    const spec = new Float32Array(an.frequencyBinCount), time = new Float32Array(an.fftSize);
    const binHz = ctx.sampleRate / FFT_SIZE;
    const { spectrumPeak } = await import('../dsp/signal');
    const timer = window.setInterval(() => {
      an.getFloatFrequencyData(spec); an.getFloatTimeDomainData(time);
      let sum = 0; for (let i = 0; i < time.length; i++) sum += time[i]! * time[i]!;
      const rms = Math.sqrt(sum / time.length);
      const p = spectrumPeak(spec, binHz, 60, 4000, 12);
      this.emit('mic', { t: performance.now(), rms, db: 20 * Math.log10(Math.max(rms, 1e-6)), peakHz: p?.hz ?? null, peakDb: p?.level ?? -Infinity, spectrum: spec, binHz, sampleRate: ctx.sampleRate, time });
    }, 1000 / MIC_FPS);
    return () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); void ctx.close(); };
  }

  // ---- camera (tiny frames) and torch
  /** Set before the camera channel starts: torch on, a frame-rate cap, front or back camera. */
  configureCamera(o: Partial<typeof this.camOpts>) { this.camOpts = { ...this.camOpts, ...o }; }
  private async startCamera(): Promise<Stopper> {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: this.camOpts.facing, width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: Math.max(30, this.camOpts.fps) } }, audio: false });
    const track = stream.getVideoTracks()[0]!;
    track.onended = () => this.raise('camera', 'ended');
    const video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.srcObject = stream;
    await video.play();
    this.cam = { stream, track, video };
    if (this.camOpts.torch) await this.setTorch(true);
    const canvas = document.createElement('canvas'); canvas.width = CAM_W; canvas.height = CAM_H;
    const g = canvas.getContext('2d', { willReadFrequently: true })!;
    let stopped = false, last = 0;
    const minGap = 1000 / this.camOpts.fps - 3;
    const tick = (now: number, meta?: { captureTime?: number; expectedDisplayTime?: number }) => {
      if (stopped) return;
      // the frame's own time from requestVideoFrameCallback (when the camera captured it), not the time we got round to it
      const at = meta?.captureTime ?? meta?.expectedDisplayTime ?? now;
      if (at - last >= minGap) {
        last = at;
        g.drawImage(video, 0, 0, CAM_W, CAM_H);
        this.emit('camera', { t: at, w: CAM_W, h: CAM_H, data: g.getImageData(0, 0, CAM_W, CAM_H).data });
      }
      schedule();
    };
    const rvfc = (video as any).requestVideoFrameCallback?.bind(video) as ((cb: (n: number, m: any) => void) => number) | undefined;
    const schedule = () => { if (rvfc) rvfc(tick); else requestAnimationFrame((n) => tick(n)); };
    schedule();
    return () => { stopped = true; void this.setTorch(false); stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; this.cam = null; };
  }
  /** One still picture from the open camera, at `width` pixels wide (default 320): for measurements that need more detail
   *  than the 64×48 stream (the leaf's area). In demo mode the experiment's own simulator supplies it. */
  snapshot(width = 320): { w: number; h: number; data: Uint8ClampedArray } | null {
    const v = this.cam?.video; if (!v || !v.videoWidth) return null;
    const w = width, h = Math.round((width * v.videoHeight) / v.videoWidth), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(v, 0, 0, w, h);
    return { w, h, data: g.getImageData(0, 0, w, h).data };
  }
  /** The camera's picture shape (width ÷ height), for drawing a frame that matches what is captured. */
  get cameraAspect() { const v = this.cam?.video; return v?.videoWidth ? v.videoWidth / v.videoHeight : 4 / 3; }
  /** The camera feed, for showing the student what the phone sees (the same stream; nothing extra is opened). */
  get cameraStream() { return this.cam?.stream ?? null; }
  async setTorch(on: boolean) {
    const track = this.cam?.track;
    try { if (track) { await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }); return; } } catch { /* fall through to the native plugin */ }
    try { await Native?.setTorch({ on }); } catch { /* no torch */ }
  }
}

export async function motionPermission(): Promise<'granted' | 'denied'> {
  const D = (window as any).DeviceMotionEvent;
  if (D && typeof D.requestPermission === 'function') { try { return (await D.requestPermission()) === 'granted' ? 'granted' : 'denied'; } catch { return 'denied'; } }
  return 'granted';
}

/** The one service the app uses. */
export const sensors = new SensorService();
