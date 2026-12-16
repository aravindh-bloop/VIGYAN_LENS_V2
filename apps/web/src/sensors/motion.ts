// measure_motion on the phone: record DeviceMotionEvent (gyroscope and accelerometer) for a few seconds, then find the
// period with physics/period.ts. Only the final numbers go to the model, never the samples.
//
// Android needs no permission for motion sensors, in Chrome or in the app's WebView. iOS Safari asks
// (DeviceMotionEvent.requestPermission, from a tap). @capacitor/motion was not used: on Android it is this same
// DeviceMotionEvent (see DECISIONS.md).
import type { MotionSample, PeriodResult } from '../physics/period';
import { analyzeMotion } from '../physics/period';

export type RecordOptions = {
  durationMs: number;
  lengthCm: number;
  signal?: AbortSignal;
  /** each sample as it arrives, for the live graph */
  onSample?: (s: MotionSample) => void;
};
export type MotionMeasurement = (PeriodResult | { ok: false; reason: 'permission-denied' | 'cancelled'; message: string }) & { simulated?: boolean; samples: number };

/** Ask for motion access where the browser needs it (iOS). Call from a tap. */
export async function motionPermission(): Promise<'granted' | 'denied'> {
  const D = (window as any).DeviceMotionEvent;
  if (D && typeof D.requestPermission === 'function') {
    try { return (await D.requestPermission()) === 'granted' ? 'granted' : 'denied'; } catch { return 'denied'; }
  }
  return 'granted';
}

/** DEV ONLY: a synthetic swinging phone instead of the sensors (?simsensor in the address, or Settings in a dev
 *  build). Stripped from release builds by the import.meta.env.DEV check. */
export const simulating: () => boolean = import.meta.env.DEV
  ? () => { try { return new URLSearchParams(location.search).has('simsensor') || localStorage.getItem('vl.simsensor') === '1'; } catch { return false; } }
  : () => false;

export async function recordMotion(o: RecordOptions): Promise<MotionMeasurement> {
  if (import.meta.env.DEV && simulating()) return recordSimulated(o);
  if (!('DeviceMotionEvent' in window)) return { ok: false, reason: 'no-sensor', message: 'This device has no motion sensor the app can read.', samples: 0 };
  if ((await motionPermission()) === 'denied') return { ok: false, reason: 'permission-denied', message: 'Motion access was not allowed. Allow "Motion and orientation" for this app in Settings, then try again.', samples: 0 };
  const samples: MotionSample[] = [];
  return new Promise((resolve) => {
    let done = false;
    const finish = (r: MotionMeasurement) => { if (done) return; done = true; window.removeEventListener('devicemotion', on); clearTimeout(timer); clearTimeout(watchdog); resolve(r); };
    const on = (e: DeviceMotionEvent) => {
      const r = e.rotationRate, a = e.accelerationIncludingGravity;
      const s: MotionSample = {
        t: performance.now(),
        rot: r && r.alpha != null && r.beta != null && r.gamma != null ? { alpha: r.alpha, beta: r.beta, gamma: r.gamma } : null,
        acc: a && a.x != null && a.y != null && a.z != null ? { x: a.x, y: a.y, z: a.z } : null,
      };
      if (!s.rot && !s.acc) return;
      samples.push(s);
      o.onSample?.(s);
    };
    window.addEventListener('devicemotion', on);
    // no event at all in the first two seconds: the sensor is off, missing or blocked
    const watchdog = setTimeout(() => { if (!samples.length) finish({ ok: false, reason: 'no-sensor', message: 'No motion data arrived. Check that motion sensors are allowed for this app, then try again.', samples: 0 }); }, 2000);
    const timer = setTimeout(() => finish({ ...analyzeMotion(samples), samples: samples.length }), o.durationMs);
    o.signal?.addEventListener('abort', () => finish({ ok: false, reason: 'cancelled', message: 'Stopped.', samples: samples.length }));
  });
}

/** DEV ONLY: play a synthetic pendulum of the given length in real time, through the same analysis. */
async function recordSimulated(o: RecordOptions): Promise<MotionMeasurement> {
  const { simulatePendulum } = await import('../physics/simulate');
  const all = simulatePendulum({ lengthCm: o.lengthCm, durationS: o.durationMs / 1000, seed: Math.floor(Math.random() * 1e6) });
  const start = performance.now(), base = all[0]!.t;
  const shifted: MotionSample[] = [];
  return new Promise((resolve) => {
    let i = 0;
    const tick = () => {
      if (o.signal?.aborted) return resolve({ ok: false, reason: 'cancelled', message: 'Stopped.', samples: i, simulated: true });
      const now = performance.now() - start;
      while (i < all.length && all[i]!.t - base <= now) { const s = { ...all[i]!, t: start + all[i]!.t - base }; shifted.push(s); o.onSample?.(s); i++; }
      if (i >= all.length) return resolve({ ...analyzeMotion(shifted), samples: shifted.length, simulated: true });
      requestAnimationFrame(tick);
    };
    tick();
  });
}
