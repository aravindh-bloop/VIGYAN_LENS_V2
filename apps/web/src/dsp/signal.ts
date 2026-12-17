// Small signal-processing helpers shared by the measurements (pulse, breathing, sound, magnet). Pure functions on
// plain arrays, so every one is unit-tested with synthetic signals.

export const mean = (x: ArrayLike<number>) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i]!; return x.length ? s / x.length : 0; };
export const stdev = (x: ArrayLike<number>) => { const m = mean(x); let s = 0; for (let i = 0; i < x.length; i++) s += (x[i]! - m) ** 2; return x.length > 1 ? Math.sqrt(s / (x.length - 1)) : 0; };
export function median(x: number[]) { if (!x.length) return NaN; const s = [...x].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2; }

type Biquad = { b0: number; b1: number; b2: number; a1: number; a2: number };
/** RBJ cookbook biquads. */
function biquad(kind: 'low' | 'high', fs: number, f0: number, q = Math.SQRT1_2): Biquad {
  const w = (2 * Math.PI * f0) / fs, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const b = kind === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : [(1 + c) / 2, -(1 + c), (1 + c) / 2];
  return { b0: b[0]! / a0, b1: b[1]! / a0, b2: b[2]! / a0, a1: (-2 * c) / a0, a2: (1 - al) / a0 };
}
function run(x: ArrayLike<number>, f: Biquad): number[] {
  const y = new Array<number>(x.length);
  let x1 = x[0] ?? 0, x2 = x1, y1 = x1 * 0, y2 = 0;
  // start the filter at the first value, so a signal sitting on a large offset does not ring
  if (f.a1 !== undefined) { const dc = (f.b0 + f.b1 + f.b2) / (1 + f.a1 + f.a2); y1 = y2 = (x[0] ?? 0) * dc; }
  for (let i = 0; i < x.length; i++) {
    const v = f.b0 * x[i]! + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    x2 = x1; x1 = x[i]!; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
/** Zero-phase (forward then backward) filter, so peaks do not move in time. */
function zeroPhase(x: ArrayLike<number>, f: Biquad): number[] { return run(run(x, f).reverse(), f).reverse(); }
export const lowpass = (x: ArrayLike<number>, fs: number, fc: number) => zeroPhase(x, biquad('low', fs, fc));
export const highpass = (x: ArrayLike<number>, fs: number, fc: number) => zeroPhase(x, biquad('high', fs, fc));
export function bandpass(x: ArrayLike<number>, fs: number, lo: number, hi: number) { return lowpass(highpass(x, fs, lo), fs, hi); }

/** Local maxima at least `minDist` samples apart and `minHeight` above zero, tallest kept when two compete. */
export function findPeaks(x: ArrayLike<number>, minDist: number, minHeight = 0): number[] {
  const cand: number[] = [];
  for (let i = 1; i < x.length - 1; i++) if (x[i]! > minHeight && x[i]! >= x[i - 1]! && x[i]! > x[i + 1]!) cand.push(i);
  const kept: number[] = [];
  for (const i of cand) {
    const last = kept[kept.length - 1];
    if (last === undefined || i - last >= minDist) kept.push(i);
    else if (x[i]! > x[last]!) kept[kept.length - 1] = i;
  }
  return kept;
}

/** Sub-sample position of a peak at index i, from the parabola through its neighbours (offset in -0.5..0.5). */
export function parabolicOffset(y: ArrayLike<number>, i: number): number {
  if (i <= 0 || i >= y.length - 1) return 0;
  const a = y[i - 1]!, b = y[i]!, c = y[i + 1]!, d = a - 2 * b + c;
  return d === 0 ? 0 : (0.5 * (a - c)) / d;
}

/** The loudest frequency in a magnitude spectrum (dB or linear) between lo and hi Hz, with parabolic interpolation.
 *  `binHz` = sampleRate / fftSize. Returns null if nothing stands out by `minRise` over the band's median. */
export function spectrumPeak(mag: ArrayLike<number>, binHz: number, lo: number, hi: number, minRise = 0): { hz: number; level: number } | null {
  const a = Math.max(1, Math.floor(lo / binHz)), b = Math.min(mag.length - 2, Math.ceil(hi / binHz));
  let k = -1, best = -Infinity;
  const band: number[] = [];
  for (let i = a; i <= b; i++) { band.push(mag[i]!); if (mag[i]! > best) { best = mag[i]!; k = i; } }
  if (k < 0 || best - median(band) < minRise) return null;
  return { hz: (k + parabolicOffset(mag, k)) * binHz, level: best };
}

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
/** Note name and cents off, for a frequency (A4 = 440 Hz). */
export function noteOf(hz: number): { name: string; cents: number } {
  const n = 69 + 12 * Math.log2(hz / 440), r = Math.round(n);
  return { name: `${NAMES[((r % 12) + 12) % 12]}${Math.floor(r / 12) - 1}`, cents: Math.round((n - r) * 100) };
}

/** Straight-line fit y = a + b·x, with R². */
export function linFit(xs: number[], ys: number[]): { a: number; b: number; r2: number } {
  const n = xs.length, mx = mean(xs), my = mean(ys);
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxx += (xs[i]! - mx) ** 2; sxy += (xs[i]! - mx) * (ys[i]! - my); syy += (ys[i]! - my) ** 2; }
  const b = sxx ? sxy / sxx : 0;
  return { a: my - b * mx, b, r2: sxx && syy ? (sxy * sxy) / (sxx * syy) : 0 };
}
