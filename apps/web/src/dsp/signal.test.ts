import { describe, expect, it } from 'vitest';
import { bandpass, findPeaks, linFit, lowpass, median, noteOf, spectrumPeak } from './signal';

const sine = (f: number, fs: number, secs: number, amp = 1, off = 0) => Array.from({ length: Math.round(fs * secs) }, (_, i) => off + amp * Math.sin((2 * Math.PI * f * i) / fs));

describe('dsp', () => {
  it('median', () => { expect(median([3, 1, 2])).toBe(2); expect(median([1, 2, 3, 4])).toBe(2.5); });
  it('lowpass removes a fast component and keeps a slow one', () => {
    const x = sine(0.3, 30, 20).map((v, i) => v + sine(5, 30, 20)[i]!);
    const y = lowpass(x, 30, 0.7);
    const err = Math.max(...y.slice(60, -60).map((v, i) => Math.abs(v - sine(0.3, 30, 20)[i + 60]!)));
    expect(err).toBeLessThan(0.15);
  });
  it('bandpass removes a large offset', () => {
    const y = bandpass(sine(1.2, 30, 20, 0.5, 200), 30, 0.7, 3);
    expect(Math.abs(y.slice(100, -100).reduce((s, v) => s + v, 0) / (y.length - 200))).toBeLessThan(0.02);
  });
  it('findPeaks keeps spacing', () => { expect(findPeaks(sine(1, 30, 5), 15, 0.1).length).toBe(5); });
  it('spectrum peak is interpolated between bins', () => {
    const binHz = 48000 / 2048, f = 440, n = 1024;
    // a synthetic main lobe centred at 440 Hz (dB-like parabola)
    const mag = Array.from({ length: n }, (_, i) => -90 - 0.5 * ((i - f / binHz) ** 2));
    const p = spectrumPeak(mag, binHz, 100, 2000)!;
    expect(Math.abs(p.hz - 440)).toBeLessThan(0.5);
  });
  it('notes', () => { expect(noteOf(440)).toEqual({ name: 'A4', cents: 0 }); expect(noteOf(261.63).name).toBe('C4'); expect(noteOf(450).cents).toBeGreaterThan(30); });
  it('linFit', () => { const f = linFit([1, 2, 3, 4], [3, 5, 7, 9]); expect(f.b).toBeCloseTo(2); expect(f.a).toBeCloseTo(1); expect(f.r2).toBeCloseTo(1); });
});
