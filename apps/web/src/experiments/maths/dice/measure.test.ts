import { describe, expect, it } from 'vitest';
import { CHI2_5PCT, G, ShakeDetector, lawCurve, rollDie, tally } from './measure';

const still = (t: number) => ({ x: 0.1, y: 0.05, z: G + 0.1 * Math.sin(t) });
/** A shake of `secs` seconds at `hz` strokes a second and amplitude `amp` m/s², sampled at 50 Hz from t0 ms. */
function shake(det: ShakeDetector, t0: number, secs: number, hz: number, amp: number) {
  let rolls = 0;
  for (let t = t0; t < t0 + secs * 1000; t += 20) rolls += +det.push({ x: 0, y: amp * Math.sin((2 * Math.PI * hz * (t - t0)) / 1000), z: G }, t);
  return rolls;
}
function rest(det: ShakeDetector, t0: number, secs: number) { let r = 0; for (let t = t0; t < t0 + secs * 1000; t += 20) r += +det.push(still(t), t); return r; }

describe('shake detection', () => {
  it('a phone lying still never rolls', () => { expect(rest(new ShakeDetector(), 0, 20)).toBe(0); });
  it('one shake then stillness is exactly one roll, after it settles', () => {
    const d = new ShakeDetector(); expect(shake(d, 0, 0.9, 4, 16)).toBe(0); expect(rest(d, 900, 1)).toBe(1);
  });
  it('slow tilting is not a shake', () => {
    const d = new ShakeDetector(); let r = 0;
    for (let t = 0; t < 8000; t += 20) { const a = 0.7 * Math.sin(t / 900); r += +d.push({ x: G * Math.sin(a), y: 0, z: G * Math.cos(a) }, t); }
    expect(r).toBe(0);
  });
  it('a single bump is not a roll', () => { const d = new ShakeDetector(); d.push({ x: 0, y: 0, z: G + 12 }, 0); expect(rest(d, 20, 2)).toBe(0); });
  it('two shakes a few seconds apart are two rolls', () => {
    const d = new ShakeDetector(); let r = shake(d, 0, 0.8, 4, 15); r += rest(d, 800, 1.5); r += shake(d, 2300, 0.8, 4, 15); r += rest(d, 3100, 1.5); expect(r).toBe(2);
  });
  it('a gentle shake below the threshold is ignored', () => { const d = new ShakeDetector(); expect(shake(d, 0, 1, 4, 3) + rest(d, 1000, 1)).toBe(0); });
});
describe('dice statistics', () => {
  it('tally counts and frequencies', () => { const t = tally([1, 1, 2, 6, 6, 6]); expect(t.counts).toEqual([2, 1, 0, 0, 0, 3]); expect(t.freq[5]).toBeCloseTo(0.5); expect(t.n).toBe(6); });
  it('platform dice are fair over many rolls', () => {
    const rolls = Array.from({ length: 6000 }, () => rollDie()); const t = tally(rolls);
    expect(t.maxDev).toBeLessThan(0.03); expect(t.chi2).toBeLessThan(CHI2_5PCT * 2);
    expect(new Set(rolls)).toEqual(new Set([1, 2, 3, 4, 5, 6]));
  });
  it('the law of large numbers: the curve settles near 1/6', () => {
    let s = 7; const rnd = (n: number) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return Math.floor(((s >>> 8) / 2 ** 23) * n); };
    const c = lawCurve(Array.from({ length: 3000 }, () => rollDie(rnd)), 6);
    expect(Math.abs(c[2999]!.y - 1 / 6)).toBeLessThan(0.025);
    const dev = (a: number, b: number) => c.slice(a, b).reduce((t, p) => t + Math.abs(p.y - 1 / 6), 0) / (b - a);
    expect(dev(4, 30)).toBeGreaterThan(dev(2900, 3000) * 3); // early curve wanders, late curve has settled
  });
  it('a loaded die fails the chi-squared test', () => { expect(tally([...Array(300).fill(6), ...Array(100).fill(1), ...Array(100).fill(2), ...Array(100).fill(3), ...Array(100).fill(4), ...Array(100).fill(5)]).chi2).toBeGreaterThan(CHI2_5PCT); });
});
