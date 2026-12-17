// Hand tracking for the Lime Water Lab: MediaPipe Hand Landmarker (Apache-2.0) in a worker, two hands, every landmark.
// The runtime, worker and model come from the "mediapipe-hands" AR pack (fetched once, cached, not bundled in the app).
// If the pack cannot be had, the copy bundled for the pendulum chapter's AR is used (one hand). If neither works, load()
// throws and the lab uses touch + gyro mode. Inference is capped at about 18 Hz; the scene draws at 30 fps and interpolates.
import { openPack, type PackProgress } from '../lib/packs';
import { HandGovernor } from './governor';
import type { LM } from './hand';

export type RawHand = { label: string; lm: LM[] };
const FRAME_W = 320, EVERY_MS = 55;

export class LimeHandTracker {
  readonly governor = new HandGovernor();
  source: 'pack' | 'bundled' | null = null; delegate = '';
  onHands?: (hands: RawHand[], ms: number) => void;
  private worker: Worker | null = null; private busy = false; private stopped = true; private timer = 0; private urls: string[] = []; private legacy = false;
  private video: HTMLVideoElement | null = null; private revoke: (() => void) | null = null;

  async load(onProgress?: (p: PackProgress) => void): Promise<void> {
    const pack = await openPack('mediapipe-hands', { onProgress });
    try {
      if (pack) {
        const u = { bundle: await pack.url('vision_bundle.js'), wasmLoader: await pack.url('vision_wasm_internal.js'), wasm: await pack.url('vision_wasm_internal.wasm'), model: await pack.url('hand_landmarker.task') };
        const workerUrl = await pack.url('hand-worker.js');
        this.revoke = () => pack.dispose();
        this.worker = new Worker(workerUrl);
        await this.init({ type: 'init', urls: u });
        this.source = 'pack';
      } else throw new Error('no pack');
    } catch (e) {
      console.warn('[hands] pack not usable, trying the bundled copy', e);
      this.worker?.terminate(); this.worker = null; this.revoke?.(); this.revoke = null;
      try { this.worker = new Worker('/mediapipe/hand-worker.js'); this.legacy = true; await this.init({ type: 'init' }); this.source = 'bundled'; }
      catch (e2) { this.worker?.terminate(); this.worker = null; this.governor.fail(); throw e2; }
    }
    this.worker!.onmessage = (e) => { if (e.data.type === 'result') { this.busy = false; this.result(e.data); } };
  }
  private init(msg: object) {
    const w = this.worker!;
    return new Promise<void>((res, rej) => {
      const t = setTimeout(() => rej(new Error('hand model timed out')), 40000);
      w.onmessage = (e) => { if (e.data.type === 'ready') { clearTimeout(t); this.delegate = e.data.delegate ?? ''; res(); } else if (e.data.type === 'error') { clearTimeout(t); rej(new Error(e.data.message)); } };
      w.onerror = (e) => { clearTimeout(t); rej(new Error(e.message || 'hand worker failed')); };
      w.postMessage(msg);
    });
  }
  start(video: HTMLVideoElement) {
    this.video = video; this.stopped = false;
    const tick = async () => {
      if (this.stopped) return;
      this.timer = window.setTimeout(tick, EVERY_MS);
      const v = this.video;
      if (this.busy || !this.worker || !v || v.readyState < 2 || !v.videoWidth) return;
      this.busy = true;
      try {
        const bmp = await createImageBitmap(v, { resizeWidth: FRAME_W, resizeHeight: Math.round((v.videoHeight / v.videoWidth) * FRAME_W), resizeQuality: 'low' });
        this.t0 = performance.now(); this.worker.postMessage({ type: 'frame', bitmap: bmp, t: performance.now() }, [bmp]);
      } catch { this.busy = false; }
    };
    void tick();
  }
  private t0 = 0;
  private result(d: { hands?: { label: string; points: number[][] }[]; hand?: [number, number][] | null; ms?: number }) {
    if (this.stopped) return;
    const ms = d.ms ?? performance.now() - this.t0; this.governor.inference(ms);
    const hands: RawHand[] = this.legacy ? (d.hand ? [{ label: '', lm: d.hand.map(([x, y]) => ({ x, y, z: 0 })) }] : []) : (d.hands ?? []).map((h) => ({ label: h.label, lm: h.points.map(([x, y, z]) => ({ x: x!, y: y!, z })) }));
    this.onHands?.(hands, ms);
  }
  stop() { this.stopped = true; clearTimeout(this.timer); }
  dispose() { this.stop(); this.worker?.terminate(); this.worker = null; this.revoke?.(); this.revoke = null; }
}
