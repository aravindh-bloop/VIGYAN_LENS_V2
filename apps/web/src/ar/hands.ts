// Hand control for the AR labs: the student reaches into the camera's view and moves things with their own hand.
// MediaPipe's Hand Landmarker (Apache-2.0) runs in a background worker (public/mediapipe/hand-worker.js) on small
// frames of the camera video, so drawing never waits for it; no image leaves the phone. Its runtime and model are
// bundled with the app, so it works offline.
//
// What it reports: where the index fingertip is on the screen, and whether the hand is PINCHING (thumb tip and index
// tip together). A pinch is a grab; opening the fingers lets go.
/** gesture: pinch (thumb + index together), palm (all fingers open), fist (all curled), point (only the index out) */
export type Gesture = 'pinch' | 'palm' | 'fist' | 'point' | 'other';
export type HandInput = { present: boolean; x: number; y: number; pinch: boolean; gesture: Gesture; palmX: number; palmY: number };

const PINCH_ON = 0.32, PINCH_OFF = 0.45; // thumb–index distance, as a fraction of the hand's size (hysteresis)
const FRAME_W = 320;                      // the frame the model sees (it reports positions as fractions)

export class HandTracker {
  private worker: Worker | null = null;
  private busy = false;
  private stopped = true;
  private timer = 0;
  private pinching = false;
  private smooth: { x: number; y: number } | null = null;
  private video: HTMLVideoElement | null = null;
  private el: HTMLElement | null = null;
  onHand?: (h: HandInput) => void;

  /** Start the worker and load the model there. Throws if this device cannot run it. */
  async load() {
    const w = new Worker('/mediapipe/hand-worker.js');
    await new Promise<void>((res, rej) => {
      const t = setTimeout(() => rej(new Error('hand model timed out')), 30000);
      w.onmessage = (e) => { if (e.data.type === 'ready') { clearTimeout(t); res(); } else if (e.data.type === 'error') { clearTimeout(t); rej(new Error(e.data.message)); } };
      w.onerror = (e) => { clearTimeout(t); rej(new Error(e.message || 'hand worker failed')); };
      w.postMessage({ type: 'init' });
    }).catch((e) => { w.terminate(); throw e; });
    w.onmessage = (e) => { if (e.data.type === 'result') { this.busy = false; this.result(e.data.hand); } };
    this.worker = w;
  }

  /** Follow the hand in `video`, reporting positions in the coordinates of `el` (which the video covers, object-fit: cover). */
  start(video: HTMLVideoElement, el: HTMLElement) {
    this.video = video; this.el = el; this.stopped = false;
    const tick = async () => {
      if (this.stopped) return;
      this.timer = window.setTimeout(tick, 33);
      if (this.busy || !this.worker || video.readyState < 2 || !video.videoWidth) return;
      this.busy = true;
      try {
        const bmp = await createImageBitmap(video, { resizeWidth: FRAME_W, resizeHeight: Math.round((video.videoHeight / video.videoWidth) * FRAME_W), resizeQuality: 'low' });
        this.worker.postMessage({ type: 'frame', bitmap: bmp, t: performance.now() }, [bmp]);
      } catch { this.busy = false; }
    };
    void tick();
  }

  private result(hand: [number, number][] | null) {
    if (this.stopped || !this.video || !this.el) return;
    if (!hand) { this.smooth = null; this.pinching = false; this.onHand?.({ present: false, x: 0, y: 0, pinch: false, gesture: 'other', palmX: 0, palmY: 0 }); return; }
    const P = hand as [number, number][];
    const wrist = P[0]!, thumb = P[4]!, tip = P[8]!, mid = P[9]!;
    // a finger is out when its tip is farther from the wrist than its middle joint
    const d = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const ext = [[8, 6], [12, 10], [16, 14], [20, 18]].map(([t, j]) => d(P[t!]!, wrist) > d(P[j!]!, wrist) * 1.08);
    const nOut = ext.filter(Boolean).length;
    const size = Math.hypot(mid[0] - wrist[0], mid[1] - wrist[1]) || 0.1;
    const gap = Math.hypot(tip[0] - thumb[0], tip[1] - thumb[1]) / size;
    this.pinching = this.pinching ? gap < PINCH_OFF : gap < PINCH_ON;
    // the point between thumb and index while pinching (where the fingers hold), else the index tip
    const nx = this.pinching ? (tip[0] + thumb[0]) / 2 : tip[0], ny = this.pinching ? (tip[1] + thumb[1]) / 2 : tip[1];
    const v = this.video, el = this.el;
    const w = el.clientWidth, h = el.clientHeight, vw = v.videoWidth, vh = v.videoHeight;
    const s = Math.max(w / vw, h / vh), ox = (w - vw * s) / 2, oy = (h - vh * s) / 2;
    const px = ox + nx * vw * s, py = oy + ny * vh * s;
    this.smooth = this.smooth ? { x: this.smooth.x * 0.4 + px * 0.6, y: this.smooth.y * 0.4 + py * 0.6 } : { x: px, y: py };
    const gesture: Gesture = this.pinching ? 'pinch' : nOut === 4 ? 'palm' : nOut === 0 ? 'fist' : ext[0] && nOut === 1 ? 'point' : 'other';
    const cx = (P[0]![0] + P[5]![0] + P[9]![0] + P[13]![0] + P[17]![0]) / 5, cy = (P[0]![1] + P[5]![1] + P[9]![1] + P[13]![1] + P[17]![1]) / 5;
    this.onHand?.({ present: true, x: this.smooth.x, y: this.smooth.y, pinch: this.pinching, gesture, palmX: ox + cx * vw * s, palmY: oy + cy * vh * s });
  }

  stop() { this.stopped = true; clearTimeout(this.timer); }
  dispose() { this.stop(); this.worker?.terminate(); this.worker = null; }
}
