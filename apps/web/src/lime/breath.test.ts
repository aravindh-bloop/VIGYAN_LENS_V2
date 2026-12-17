import { describe, expect, it } from 'vitest';
import { BreathDetector, features, simulatedBreath } from './breath';

// a real FFT of synthetic audio, so the tests go through the same features() the microphone path uses
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(ang * k), wi = Math.sin(ang * k), a = i + k, b = i + k + len / 2;
      const xr = re[b]! * wr - im[b]! * wi, xi = re[b]! * wi + im[b]! * wr;
      re[b] = re[a]! - xr; im[b] = im[a]! - xi; re[a]! += xr; im[a]! += xi;
    }
  }
}
const FS = 16000, N = 2048, BIN = FS / N;
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
const db = (x: (i: number) => number) => {
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) re[i] = x(i) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  fft(re, im);
  return Float32Array.from({ length: N / 2 }, (_, k) => 20 * Math.log10(Math.hypot(re[k]!, im[k]!) / N + 1e-12));
};
const room = () => db(() => rnd() * 0.0005);
// blowing: noise low-passed to the 50-800 Hz band, much stronger than the room
const blow = (a = 0.05) => { let y = 0; return db(() => { y += 0.25 * (rnd() - y); return y * a; }); };
const speech = () => db((i) => 0.05 * [1, 0.7, 0.5, 0.35, 0.25].reduce((s, a, h) => s + a * Math.sin((2 * Math.PI * 140 * (h + 1) * i) / FS), 0));

function run(frames: { t: number; spec: Float32Array }[]) { const d = new BreathDetector(); return frames.map((f) => d.push(f.t, features(f.spec, BIN))); }
const timeline = (seq: [number, () => Float32Array][], dt = 0.05) => { let t = 0; const out: { t: number; spec: Float32Array }[] = []; for (const [secs, make] of seq) { for (let i = 0; i < secs / dt; i++) { out.push({ t, spec: make() }); t += dt; } } return out; };

describe('breath detection', () => {
  it('blowing and speech look different to the features', () => {
    expect(features(blow(), BIN).flat).toBeGreaterThan(0.3);
    expect(features(speech(), BIN).flat).toBeLessThan(0.15);
    expect(features(blow(), BIN).low).toBeGreaterThan(features(room(), BIN).low * 100);
  });
  it('calibrates for 2 s, then counts a 1 s breath', () => {
    const o = run(timeline([[2.2, room], [1, () => blow()], [1, room]]));
    expect(o[10]!.calibrating).toBe(true);
    expect(o[o.length - 1]!.calibrating).toBe(false);
    const last = o[o.length - 1]!;
    expect(last.count).toBe(1);
    expect(last.totalSeconds).toBeGreaterThan(0.7); expect(last.totalSeconds).toBeLessThan(1.3);
    expect(o.some((x) => x.breathing && x.intensity > 0)).toBe(true);
  });
  it('a harder breath has a higher intensity', () => {
    const peak = (a: number) => Math.max(...run(timeline([[2.2, room], [1, () => blow(a)]])).map((x) => x.intensity));
    expect(peak(0.3)).toBeGreaterThan(peak(0.004));
  });
  it('ignores speech, a short puff, and silence', () => {
    const a = run(timeline([[2.2, room], [3, speech]])).pop()!.count, b = run(timeline([[2.2, room], [0.15, () => blow()], [2, room]])).pop()!.count, c = run(timeline([[6, room]])).pop()!.count;
    expect([a, b, c]).toEqual([0, 0, 0]);
  });
  it('tolerates a gap shorter than 0.15 s inside a breath, and counts two breaths separated by a pause', () => {
    const o = run(timeline([[2.2, room], [0.6, () => blow()], [0.1, room], [0.6, () => blow()], [1, room], [0.8, () => blow()], [1, room]]));
    expect(o.pop()!.count).toBe(2);
  });
  it('reports the duration of the breath in progress', () => {
    const o = run(timeline([[2.2, room], [1.5, () => blow()]]));
    expect(o[o.length - 1]!.duration).toBeGreaterThan(1.0);
  });
  it('the demo breath blows 2.2 s of every 3.6 s with soft edges', () => {
    expect(simulatedBreath(0)).toBe(0); expect(simulatedBreath(1.1)).toBeGreaterThan(0.6); expect(simulatedBreath(3)).toBe(0); expect(simulatedBreath(3.6 + 1.1)).toBeGreaterThan(0.6);
  });
  it('reset forgets everything', () => { const d = new BreathDetector(); d.push(0, features(room(), BIN)); d.reset(); expect(d.push(0, features(room(), BIN)).calibrating).toBe(true); });
});
