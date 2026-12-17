// The microphone as a breath sensor: WebAudio analyser → spectrum frames → BreathDetector. Echo cancelling, noise
// suppression and auto gain are switched OFF (they would flatten the very thing being measured). Demo mode makes a breath
// with simulatedBreath() instead. Nothing is recorded or sent anywhere: only the numbers leave this file.
import { BreathDetector, features, simulatedBreath, type BreathOut } from './breath';

export type MicState = 'idle' | 'starting' | 'running' | 'denied' | 'unavailable';
export class BreathMic {
  state: MicState = 'idle'; out: BreathOut = { calibrating: true, calibrated: false, breathing: false, intensity: 0, duration: 0, count: 0, totalSeconds: 0, floorDb: -100 };
  demo = false; onChange?: () => void;
  private det = new BreathDetector(); private ctx: AudioContext | null = null; private stream: MediaStream | null = null; private an: AnalyserNode | null = null; private buf: Float32Array<ArrayBuffer> | null = null; private timer = 0; private t0 = 0;
  async start(): Promise<MicState> {
    if (this.state === 'running') return this.state;
    this.state = 'starting'; this.onChange?.();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      this.ctx = new AudioContext(); await this.ctx.resume();
      this.an = this.ctx.createAnalyser(); this.an.fftSize = 2048; this.an.smoothingTimeConstant = 0; this.an.minDecibels = -120;
      this.ctx.createMediaStreamSource(this.stream).connect(this.an); this.buf = new Float32Array(this.an.frequencyBinCount);
      this.det.reset(); this.t0 = performance.now(); this.timer = window.setInterval(() => this.tick(), 33); this.state = 'running';
    } catch (e) { this.state = (e as Error)?.name === 'NotAllowedError' || (e as Error)?.name === 'SecurityError' ? 'denied' : 'unavailable'; }
    this.onChange?.(); return this.state;
  }
  /** Demo breath: a made-up breath every 3.6 s (the detector still runs on nothing, so counts are the simulator's). */
  startDemo() { this.demo = true; this.det.reset(); this.t0 = performance.now(); clearInterval(this.timer); this.timer = window.setInterval(() => this.tick(), 33); this.state = 'running'; this.onChange?.(); }
  private tick() {
    const t = (performance.now() - this.t0) / 1000;
    if (this.demo) {
      const i = t < 1.0 ? 0 : simulatedBreath(t - 1.0), prev = this.out;
      const on = i > 0.05; const dur = on ? (prev.breathing ? prev.duration + 0.033 : 0.033) : 0;
      this.out = { calibrating: t < 1, calibrated: t >= 1, breathing: on, intensity: i, duration: dur, count: prev.count + (on && !prev.breathing ? 1 : 0), totalSeconds: prev.totalSeconds + (on ? 0.033 : 0), floorDb: -90 };
    } else if (this.an && this.buf) {
      this.an.getFloatFrequencyData(this.buf); this.out = this.det.push(t, features(this.buf, (this.ctx!.sampleRate / 2) / this.an.frequencyBinCount));
    }
    this.onChange?.();
  }
  stop() { clearInterval(this.timer); this.timer = 0; this.stream?.getTracks().forEach((x) => x.stop()); this.stream = null; void this.ctx?.close(); this.ctx = null; this.an = null; this.state = 'idle'; this.demo = false; }
}
