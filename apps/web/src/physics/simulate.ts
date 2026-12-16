// A synthetic swinging phone, for the unit tests and the DEV-ONLY sensor harness. It is never used as a measurement in
// a release build: the app only uses it in development, with ?simsensor in the address, and labels it SIMULATED.
//
// The phone is the bob of a pendulum of length L. θ(t) = θ0·e^(-t/τ)·cos(ωt), with the large-angle period
// T = 2π√(L/g)·(1 + θ0²/16). The gyroscope reads θ' about the phone's x axis (with a little leaking into the other
// axes, a bias and noise, and optionally a twist about the string, the y axis); the accelerometer reads g·cosθ + L·θ'² along the string (the phone's y axis), a small
// sideways part, and noise. Samples arrive at about 60 Hz with jitter and the odd dropped frame, as on a real phone.
import type { MotionSample } from './period';

export type SimOptions = {
  lengthCm: number;
  durationS?: number;
  amplitudeDeg?: number;
  g?: number;
  /** gyroscope noise, deg/s (rms) */
  gyroNoise?: number;
  /** accelerometer noise, m/s² (rms) */
  accNoise?: number;
  /** no gyroscope (rot: null) */
  noGyro?: boolean;
  /** the phone is held still: no swing at all */
  still?: boolean;
  /** random spikes (bumps), per second */
  spikes?: number;
  /** damping time constant, s */
  tau?: number;
  seed?: number;
  rateHz?: number;
  /** the phone twisting about the string: amplitude deg/s and period s */
  twist?: { dps: number; periodS: number };
};

/** A small seeded random generator, so tests are repeatable. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  const u = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
  return { u, n: () => Math.sqrt(-2 * Math.log(u() || 1e-9)) * Math.cos(2 * Math.PI * u()) };
}

export const simPeriod = (lengthCm: number, amplitudeDeg = 10, g = 9.8) => {
  const t0 = 2 * Math.PI * Math.sqrt(lengthCm / 100 / g);
  const th = (amplitudeDeg * Math.PI) / 180;
  return t0 * (1 + (th * th) / 16);
};

export function simulatePendulum(o: SimOptions): MotionSample[] {
  const g = o.g ?? 9.8, L = o.lengthCm / 100, dur = o.durationS ?? 12, rate = o.rateHz ?? 60;
  const th0 = o.still ? 0 : ((o.amplitudeDeg ?? 10) * Math.PI) / 180;
  const T = simPeriod(o.lengthCm, o.amplitudeDeg ?? 10, g), w = (2 * Math.PI) / T, tau = o.tau ?? 40;
  const r = rng(o.seed ?? 7);
  const gyroNoise = o.gyroNoise ?? 1.5, accNoise = o.accNoise ?? 0.05;
  const out: MotionSample[] = [];
  const bias = 0.4 + r.n() * 0.2;
  let t = 0;
  const start = 1000 + r.u() * 500;
  while (t < dur * 1000) {
    if (r.u() < 0.02) { t += 1000 / rate; continue; } // a dropped frame
    const s = t / 1000, env = Math.exp(-s / tau);
    const th = th0 * env * Math.cos(w * s);
    const thd = -th0 * env * (w * Math.sin(w * s) + Math.cos(w * s) / tau); // rad/s
    const spike = o.spikes && r.u() < o.spikes / rate ? r.n() * 40 : 0;
    const dps = (thd * 180) / Math.PI;
    const rot = o.noGyro ? null : {
      beta: dps + bias + r.n() * gyroNoise + spike,
      gamma: 0.12 * dps + r.n() * gyroNoise + (o.twist ? o.twist.dps * Math.sin((2 * Math.PI * s) / o.twist.periodS) : 0),
      alpha: 0.05 * dps + r.n() * gyroNoise,
    };
    const along = g * Math.cos(th) + L * thd * thd;
    const acc = { x: 0.03 * g * Math.sin(th) + r.n() * accNoise + spike * 0.05, y: along + r.n() * accNoise, z: r.n() * accNoise };
    out.push({ t: start + t, rot, acc });
    t += 1000 / rate + (r.u() - 0.5) * 6;
  }
  return out;
}
