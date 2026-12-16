// The pendulum's period from the phone's own motion sensors. Pure functions: no browser APIs, so the unit tests and
// the dev harness can feed them recorded or synthetic samples.
//
// The physics, which decides the signal: the phone IS the bob. An accelerometer measures specific force (a - g), and on
// a swinging pendulum the component along the arc is almost zero (gravity's pull along the arc is exactly what
// accelerates the bob). What does swing is the rotation: the phone turns with the string, so the gyroscope reads
// θ'(t), which oscillates at the pendulum's own frequency. That is the main signal. Without a gyroscope, the
// accelerometer along the string reads g·cosθ + L·θ'², which oscillates at TWICE the frequency; the period is then
// twice the period of that signal.
//
// Steps: resample to 50 Hz → remove the mean → project onto the main axis of motion → zero-phase low-pass →
// a coarse period from the autocorrelation → a precise period from a straight-line fit of the zero-crossing times,
// with its standard error.

export type MotionSample = {
  /** ms, from performance.now() or event.timeStamp */
  t: number;
  /** DeviceMotionEvent.rotationRate in deg/s (alpha: about z, beta: about x, gamma: about y), or null */
  rot: { alpha: number; beta: number; gamma: number } | null;
  /** DeviceMotionEvent.accelerationIncludingGravity in m/s², or null */
  acc: { x: number; y: number; z: number } | null;
};

export type PeriodOk = {
  ok: true;
  period_s: number;
  uncertainty_s: number;
  /** full swings counted */
  swings: number;
  /** largest acceleration seen, m/s² (from the accelerometer when there is one) */
  peak_accel: number;
  /** swing amplitude, degrees (from the gyroscope; 0 when unknown) */
  amplitude_deg: number;
  source: 'gyroscope' | 'accelerometer';
  warning?: 'too-wide';
  /** for the graph: the filtered signal (50 Hz, starting at t0_ms) and the times of the upward zero crossings */
  trace: { t0_ms: number; fs: number; values: number[]; crossings_ms: number[] };
};
export type PeriodFail = { ok: false; reason: 'no-swings' | 'too-few-swings' | 'too-irregular' | 'no-sensor'; message: string };
export type PeriodResult = PeriodOk | PeriodFail;

export const FS = 50; // Hz after resampling
export const MIN_PERIOD = 0.35, MAX_PERIOD = 4.5; // s: 3 cm to 5 m of string
const SETTLE_MS = 800; // the first moments after letting go are skipped
export const WIDE_DEG = 20;

const MESSAGES: Record<PeriodFail['reason'], string> = {
  'no-swings': 'No swinging was detected. Pull the phone a little to one side, let it go, and keep your hands away while it records.',
  'too-few-swings': 'Not enough swings were recorded. Let it swing for the whole recording, then try again.',
  'too-irregular': 'The swings were too uneven to measure (the phone may have twisted or bumped). Let it swing gently in one plane and try again.',
  'no-sensor': 'This phone did not report any motion. The motion sensor may be off or not allowed.',
};
const fail = (reason: PeriodFail['reason']): PeriodFail => ({ ok: false, reason, message: MESSAGES[reason] });

/** Linear interpolation of an irregular series onto a uniform grid. */
function resample(ts: number[], vs: number[], t0: number, n: number): number[] {
  const out = new Array<number>(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + (i * 1000) / FS;
    while (j < ts.length - 2 && ts[j + 1]! < t) j++;
    const ta = ts[j]!, tb = ts[j + 1] ?? ta, va = vs[j]!, vb = vs[j + 1] ?? va;
    out[i] = tb > ta ? va + ((vb - va) * (t - ta)) / (tb - ta) : va;
  }
  return out;
}

/** The unit vector along which a 3-axis signal (mean removed) varies most: power iteration on its covariance. */
function mainAxis(cols: number[][]): number[] {
  const c = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const n = cols[0]!.length;
  for (let k = 0; k < n; k++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) c[a]![b]! += cols[a]![k]! * cols[b]![k]!;
  let v = [1, 1, 1];
  // start from the axis with the most variance, so a degenerate start cannot stall
  const big = [0, 1, 2].sort((a, b) => c[b]![b]! - c[a]![a]!)[0]!;
  v = [0, 0, 0]; v[big] = 1;
  for (let it = 0; it < 50; it++) {
    const w = [0, 1, 2].map((a) => c[a]![0]! * v[0]! + c[a]![1]! * v[1]! + c[a]![2]! * v[2]!);
    const norm = Math.hypot(w[0]!, w[1]!, w[2]!) || 1;
    v = w.map((x) => x / norm);
  }
  return v;
}

/** A 2nd-order Butterworth low-pass, run forwards and backwards (no phase shift, so crossing times stay true). */
export function lowpass(x: number[], cutoffHz: number, fs = FS): number[] {
  const w = Math.tan((Math.PI * cutoffHz) / fs);
  const k1 = Math.SQRT2 * w, k2 = w * w;
  const a0 = 1 + k1 + k2;
  const b0 = k2 / a0, b1 = (2 * k2) / a0, b2 = k2 / a0, a1 = (2 * (k2 - 1)) / a0, a2 = (1 - k1 + k2) / a0;
  const pass = (s: number[]) => {
    const y = new Array<number>(s.length);
    let x1 = s[0]!, x2 = s[0]!, y1 = s[0]!, y2 = s[0]!;
    for (let i = 0; i < s.length; i++) {
      const x0 = s[i]!;
      const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      y[i] = y0; x2 = x1; x1 = x0; y2 = y1; y1 = y0;
    }
    return y;
  };
  return pass(pass(x).reverse()).reverse();
}

/** Remove a straight-line trend (gyroscope drift, a slow tilt). */
function detrend(x: number[]): number[] {
  const n = x.length; let st = 0, sx = 0, stt = 0, stx = 0;
  for (let i = 0; i < n; i++) { st += i; sx += x[i]!; stt += i * i; stx += i * x[i]!; }
  const slope = (n * stx - st * sx) / (n * stt - st * st || 1), icpt = (sx - slope * st) / n;
  return x.map((v, i) => v - (icpt + slope * i));
}

/** The repeat time of a signal from its autocorrelation: the first strong peak between minS and maxS seconds. */
function acfPeriod(x: number[], minS: number, maxS: number): { lagS: number; strength: number } | null {
  const n = x.length; const e0 = x.reduce((s, v) => s + v * v, 0) || 1;
  const lo = Math.max(2, Math.floor(minS * FS)), hi = Math.min(n - 2, Math.ceil(maxS * FS));
  if (hi <= lo + 2) return null;
  const r: number[] = [];
  for (let lag = 0; lag <= hi + 1; lag++) { let s = 0; for (let i = 0; i + lag < n; i++) s += x[i]! * x[i + lag]!; r[lag] = (s / e0) * (n / (n - lag)); }
  let best = -Infinity;
  for (let lag = lo; lag <= hi; lag++) best = Math.max(best, r[lag]!);
  for (let lag = lo; lag <= hi; lag++) {
    if (r[lag]! >= r[lag - 1]! && r[lag]! >= r[lag + 1]! && r[lag]! >= 0.8 * best && r[lag]! > 0) {
      // parabolic interpolation around the peak
      const y0 = r[lag - 1]!, y1 = r[lag]!, y2 = r[lag + 1]!;
      const d = (y0 - 2 * y1 + y2) !== 0 ? (0.5 * (y0 - y2)) / (y0 - 2 * y1 + y2) : 0;
      return { lagS: (lag + d) / FS, strength: y1 };
    }
  }
  return null;
}

/** Upward zero crossings with hysteresis (the signal must swing past ±h between them), times in ms. */
function upCrossings(x: number[], t0: number, h: number): number[] {
  const out: number[] = [];
  let armed = x[0]! < -h;
  for (let i = 1; i < x.length; i++) {
    if (x[i]! < -h) armed = true;
    if (armed && x[i - 1]! < 0 && x[i]! >= 0) {
      const f = x[i - 1]! / (x[i - 1]! - x[i]!);
      out.push(t0 + ((i - 1 + f) * 1000) / FS);
      armed = false;
    }
  }
  return out;
}

/** The pendulum's period from recorded motion samples. */
export function analyzeMotion(samples: MotionSample[]): PeriodResult {
  const all = samples.filter((s) => Number.isFinite(s.t)).sort((a, b) => a.t - b.t);
  if (all.length < 10) return fail('no-sensor');
  const tStart = all[0]!.t + SETTLE_MS;
  const used = all.filter((s) => s.t >= tStart);
  if (used.length < 10) return fail('too-few-swings');
  const withRot = used.filter((s) => s.rot && [s.rot.alpha, s.rot.beta, s.rot.gamma].every(Number.isFinite));
  const withAcc = used.filter((s) => s.acc && [s.acc.x, s.acc.y, s.acc.z].every(Number.isFinite));
  const source: PeriodOk['source'] | null = withRot.length >= used.length * 0.8 ? 'gyroscope' : withAcc.length >= used.length * 0.8 ? 'accelerometer' : null;
  if (!source) return fail('no-sensor');
  const series = source === 'gyroscope' ? withRot : withAcc;
  const ts = series.map((s) => s.t);
  const t0 = ts[0]!, n = Math.floor(((ts[ts.length - 1]! - t0) / 1000) * FS);
  if (n < FS * 2) return fail('too-few-swings');
  const peakAccel = withAcc.reduce((m, s) => Math.max(m, Math.hypot(s.acc!.x, s.acc!.y, s.acc!.z)), 0);

  let signal: number[];
  if (source === 'gyroscope') {
    // the rotation rate in the phone's x, y, z axes (DeviceMotionEvent: beta is about x, gamma about y, alpha about z)
    const cols = (['beta', 'gamma', 'alpha'] as const).map((k) => { const r = resample(ts, series.map((s) => s.rot![k]), t0, n); const m = r.reduce((a, b) => a + b, 0) / n; return r.map((v) => v - m); });
    // a phone on one string also TWISTS about the string, which is vertical. The swing turns it about a horizontal
    // axis. The accelerometer's mean is gravity, so the rotation about the vertical is removed first.
    const accUsed = series.filter((s) => s.acc);
    if (accUsed.length > series.length * 0.8) {
      const gx = accUsed.reduce((a, s) => a + s.acc!.x, 0), gy = accUsed.reduce((a, s) => a + s.acc!.y, 0), gz = accUsed.reduce((a, s) => a + s.acc!.z, 0);
      const gn = Math.hypot(gx, gy, gz);
      if (gn > 0) {
        const u = [gx / gn, gy / gn, gz / gn];
        for (let i = 0; i < n; i++) {
          const d = u[0]! * cols[0]![i]! + u[1]! * cols[1]![i]! + u[2]! * cols[2]![i]!;
          for (let a = 0; a < 3; a++) cols[a]![i]! -= d * u[a]!;
        }
      }
    }
    // then project onto the main axis of what is left (the axis the string swings about), in deg/s
    const ax = mainAxis(cols);
    signal = cols[0]!.map((_, i) => ax[0]! * cols[0]![i]! + ax[1]! * cols[1]![i]! + ax[2]! * cols[2]![i]!);
  } else {
    // the acceleration along the string (the direction of the mean, which is gravity's): oscillates at twice the frequency
    const raw = (['x', 'y', 'z'] as const).map((k) => resample(ts, series.map((s) => s.acc![k]), t0, n));
    const mean = raw.map((c) => c.reduce((a, b) => a + b, 0) / n);
    const norm = Math.hypot(mean[0]!, mean[1]!, mean[2]!) || 1;
    const u = mean.map((m) => m / norm);
    signal = raw[0]!.map((_, i) => u[0]! * raw[0]![i]! + u[1]! * raw[1]![i]! + u[2]! * raw[2]![i]!);
  }
  const mult = source === 'gyroscope' ? 1 : 2; // the accelerometer signal repeats twice per swing
  const x = lowpass(detrend(signal), source === 'gyroscope' ? 3 : 6);

  // is anything swinging? (the phone held still, or lying on a table)
  const rms = Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
  const minRms = source === 'gyroscope' ? 4 : 0.04; // deg/s, m/s²
  if (rms < minRms) return fail('no-swings');

  const coarse = acfPeriod(x, MIN_PERIOD / mult, MAX_PERIOD / mult);
  if (!coarse) return fail('too-few-swings');
  if (coarse.strength < 0.35) return fail('too-irregular');

  // precise: fit a straight line through the crossing times; its slope is the repeat time
  const cr = upCrossings(x, t0, rms * 0.3);
  // number each crossing by how many repeats it is after the first (so one missed crossing does not break the fit)
  // and keep those that sit where the coarse period says they should
  const p = coarse.lagS * 1000;
  const pts: { k: number; t: number }[] = [];
  for (const c of cr) {
    const k = pts.length ? Math.round((c - pts[0]!.t) / p) : 0;
    if (!pts.length) { pts.push({ k, t: c }); continue; }
    const expected = pts[0]!.t + k * p;
    if (Math.abs(c - expected) < 0.3 * p && k > pts[pts.length - 1]!.k) pts.push({ k, t: c });
  }
  const repeats = pts.length ? pts[pts.length - 1]!.k : 0;
  if (pts.length < 3 || repeats < 3 * mult) return fail('too-few-swings');
  const mk = pts.reduce((a, q) => a + q.k, 0) / pts.length, mt = pts.reduce((a, q) => a + q.t, 0) / pts.length;
  let sxy = 0, sxx = 0;
  for (const q of pts) { sxy += (q.k - mk) * (q.t - mt); sxx += (q.k - mk) ** 2; }
  const slope = sxy / sxx; // ms per repeat
  let sse = 0;
  for (const q of pts) sse += (q.t - (mt + slope * (q.k - mk))) ** 2;
  const se = pts.length > 2 ? Math.sqrt(sse / (pts.length - 2) / sxx) : slope * 0.05;
  // crossings that wander far from the straight line mean the swing was not clean
  const scatter = Math.sqrt(sse / pts.length) / slope;
  if (scatter > 0.12) return fail('too-irregular');
  const cycles = repeats;
  const keep = pts.map((q) => q.t);

  const period = (slope * mult) / 1000;
  if (period < MIN_PERIOD || period > MAX_PERIOD) return fail('too-irregular');
  // the timing of one crossing is good to about a sample; the fit's standard error covers the rest
  const uncertainty = Math.max((se * mult) / 1000, 1 / FS / Math.max(1, cycles));
  // swing amplitude from the gyroscope: the peak angular speed θ0·ω, so θ0 = peak / ω
  let amplitudeDeg = 0;
  if (source === 'gyroscope') {
    const peak = Math.sqrt(2) * rms; // a sine's peak from its rms
    amplitudeDeg = peak / ((2 * Math.PI) / period);
  }
  return {
    ok: true, period_s: period, uncertainty_s: uncertainty, swings: Math.floor(cycles / mult), peak_accel: peakAccel, amplitude_deg: amplitudeDeg, source,
    ...(amplitudeDeg > WIDE_DEG ? { warning: 'too-wide' as const } : {}),
    trace: { t0_ms: t0, fs: FS, values: x, crossings_ms: mult === 2 ? keep.filter((_, i) => i % 2 === 0) : keep },
  };
}
