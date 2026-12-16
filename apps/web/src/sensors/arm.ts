// Hands-free start. While the phone is being hung up it listens to its own motion: when it has hung still for a
// moment it says so ("pull me a hand width and let go"), and when it is let go and swings, the recording starts by
// itself. No countdown, no need to touch the screen of a phone that is hanging in a pouch.
//
// Still: the rotation rate (gyroscope) stays under 8 deg/s and the acceleration is about g for a second.
// Swinging: after that, the rotation rate's rms over 0.8 s passes 25 deg/s (a 12° swing on 30 cm peaks near 70 deg/s;
// a hand slowly pulling the pouch aside stays well under).
import { simulating } from './motion';

export type ArmState = 'hang' | 'still' | 'swinging' | 'slow';
export type ArmResult = 'swinging' | 'cancelled' | 'no-sensor';

const STILL_GYRO = 8, STILL_MS = 1000, SWING_GYRO = 25, SWING_MS = 800, SLOW_MS = 25000;

export function armMotion(o: { onState: (s: ArmState) => void; signal: AbortSignal; onSample?: (e: DeviceMotionEvent) => void }): Promise<ArmResult> {
  if (import.meta.env.DEV && simulating()) {
    return new Promise((resolve) => {
      o.onState('hang');
      const a = setTimeout(() => o.onState('still'), 1500);
      const b = setTimeout(() => { o.onState('swinging'); resolve('swinging'); }, 3500);
      o.signal.addEventListener('abort', () => { clearTimeout(a); clearTimeout(b); resolve('cancelled'); });
    });
  }
  if (!('DeviceMotionEvent' in window)) return Promise.resolve('no-sensor');
  return new Promise((resolve) => {
    const win: { t: number; g: number; a: number }[] = [];
    let state: ArmState = 'hang';
    let stillSince = 0;
    let got = false;
    const set = (s: ArmState) => { if (s !== state) { state = s; o.onState(s); } };
    o.onState('hang');
    const finish = (r: ArmResult) => { window.removeEventListener('devicemotion', on); clearTimeout(slow); clearTimeout(none); resolve(r); };
    const on = (e: DeviceMotionEvent) => {
      got = true;
      o.onSample?.(e);
      const r = e.rotationRate, acc = e.accelerationIncludingGravity;
      const g = r && r.alpha != null ? Math.hypot(r.alpha ?? 0, r.beta ?? 0, r.gamma ?? 0) : NaN;
      const a = acc && acc.x != null ? Math.hypot(acc.x ?? 0, acc.y ?? 0, acc.z ?? 0) : NaN;
      const t = performance.now();
      win.push({ t, g, a });
      while (win.length && win[0]!.t < t - 1200) win.shift();
      const rms = (ms: number) => { const w = win.filter((x) => x.t >= t - ms && Number.isFinite(x.g)); return w.length ? Math.sqrt(w.reduce((s, x) => s + x.g * x.g, 0) / w.length) : NaN; };
      const span = win.length ? t - win[0]!.t : 0;
      if (state === 'hang' || state === 'slow') {
        const quiet = rms(STILL_MS) < STILL_GYRO;
        const accW = win.filter((x) => x.t >= t - STILL_MS && Number.isFinite(x.a));
        const accOk = !accW.length || Math.abs(accW.reduce((s, x) => s + x.a, 0) / accW.length - 9.81) < 1.3;
        if (quiet && accOk && span >= STILL_MS * 0.9) { stillSince ||= t; if (t - stillSince > 300) set('still'); } else stillSince = 0;
      } else if (state === 'still') {
        if (rms(SWING_MS) > SWING_GYRO) { set('swinging'); finish('swinging'); }
      }
    };
    window.addEventListener('devicemotion', on);
    const slow = setTimeout(() => { if (state === 'hang') set('slow'); }, SLOW_MS);
    const none = setTimeout(() => { if (!got) finish('no-sensor'); }, 2500);
    o.signal.addEventListener('abort', () => finish('cancelled'));
  });
}
