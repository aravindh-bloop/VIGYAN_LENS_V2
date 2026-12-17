import { describe, expect, it } from 'vitest';
import { FizzTracker, bandDb, floorOf } from './measure';

let seed = 9; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
const binHz = 48000 / 2048;
/** Band level (dB) of a room at `floor` dB plus a fizz of size k·e^(−t/τ) times the floor power, at 20 frames/s. */
function run(floor: number, k: number, tau: number, secs: number, startAt = 1) {
  const tr = new FizzTracker(floor);
  for (let i = 0; i < secs * 20; i++) { const t = i / 20, fz = t < startAt ? 0 : k * Math.exp(-(t - startAt) / tau); tr.push(10 * Math.log10(10 ** (floor / 10) * (1 + fz)) + rnd() * 1.2, t); }
  return tr;
}
describe('fizz rate', () => {
  it('band level sums the power between 2 and 8 kHz only', () => {
    const s = new Float32Array(1024).fill(-100); const inB = Math.round(4000 / binHz), outB = Math.round(500 / binHz);
    s[outB] = -10; expect(bandDb(s, binHz)).toBeLessThan(-70); s[inB] = -30; expect(bandDb(s, binHz)).toBeGreaterThan(-31);
  });
  it('a fizz that decays with τ = 8 s ends within 2.5 s of the time worked out by hand', () => {
    const k = 30, tau = 8, floor = -60, tr = run(floor, k, tau, 80), r = tr.result(80)!;
    // smoothed excess in dB = 10·log10(1 + k e^(−t/τ)); it falls under a quarter of its peak (≈ 3.7 dB) when k e^(−t/τ) = 10^0.37 − 1
    const peak = 10 * Math.log10(1 + k), tEnd = -tau * Math.log((10 ** ((peak * 0.25) / 10) - 1) / k);
    expect(r.finished).toBe(true); expect(Math.abs(r.duration - tEnd)).toBeLessThan(2.5);
  });
  it('more vinegar (a bigger, longer fizz) gives a bigger area and a longer duration', () => {
    const a = run(-60, 10, 5, 80).result(80)!, b = run(-60, 30, 9, 80).result(80)!;
    expect(b.area).toBeGreaterThan(a.area * 1.5); expect(b.duration).toBeGreaterThan(a.duration);
  });
  it('a quiet room never starts a trial', () => { const tr = new FizzTracker(-60); for (let i = 0; i < 400; i++) tr.push(-60 + rnd() * 2, i / 20); expect(tr.began).toBe(false); expect(tr.result(20)).toBeNull(); });
  it('a clap does not start it for long: one spike is smoothed away before the 6 dB start', () => { const tr = new FizzTracker(-60); for (let i = 0; i < 400; i++) tr.push(i === 100 ? -40 : -60, i / 20); expect(tr.began).toBe(false); });
  it('the fizz curve is sampled once a second from the start', () => { const tr = run(-60, 30, 8, 30); expect(tr.curve.length).toBeGreaterThan(20); expect(tr.curve[0]!.x).toBeCloseTo(0, 0); expect(tr.curve[1]!.x - tr.curve[0]!.x).toBeGreaterThan(0.9); });
  it('a steady room has a small spread; a changing one does not', () => { expect(floorOf([-60, -59.5, -60.4, -60]).spread).toBeLessThan(1); expect(floorOf([-60, -40, -70, -50]).spread).toBeGreaterThan(8); });
});
