import { describe, expect, it } from 'vitest';
import { spectrumPeak } from '../../../dsp/signal';
import { PitchTracker, bandLevels, noiseFloor, toneSpectrum } from './measure';

const binHz = 48000 / 2048;
const frame = (hz: number | null, db: number) => ({ peakHz: hz, db, peakDb: db });
const hear = (hz: number) => { const p = spectrumPeak(toneSpectrum(hz, binHz, 1024), binHz, 60, 4000, 12); return frame(p?.hz ?? null, -30); };

describe('sound lab', () => {
  it('finds a hummed A3 (220 Hz) and C5 (523 Hz) within 1%', () => {
    for (const hz of [220, 261.6, 440, 523.3, 1000]) { const f = hear(hz); expect(Math.abs(f.peakHz! - hz) / hz).toBeLessThan(0.01); }
  });
  it('a steady tone is reported once 8 frames agree, with its note', () => {
    const t = new PitchTracker(-80); let got: number | null = null; for (let i = 0; i < 10; i++) got = t.push(hear(440));
    expect(Math.abs(got! - 440)).toBeLessThan(5); const r = t.result()!; expect(r.note).toBe('A4'); expect(Math.abs(r.cents)).toBeLessThan(20);
  });
  it('a gliding sound is not steady', () => { const t = new PitchTracker(-80); let any = false; for (let i = 0; i < 20; i++) any ||= t.push(hear(200 + i * 25)) !== null; expect(any).toBe(false); });
  it('sound only just above the room noise is ignored', () => {
    const floor = noiseFloor([-72, -70, -71, -73]); const t = new PitchTracker(floor); let any = false;
    for (let i = 0; i < 12; i++) any ||= t.push(frame(440, floor + 4)) !== null; expect(any).toBe(false);
  });
  it('an octave up is double the frequency', () => { const a = hear(220).peakHz!, b = hear(440).peakHz!; expect(b / a).toBeCloseTo(2, 1); });
  it('bar levels rise where the tone is', () => {
    const L = bandLevels(toneSpectrum(440, binHz, 1024), binHz); const top = L.indexOf(Math.max(...L));
    const f0 = 80 * (2400 / 80) ** (top / 32), f1 = 80 * (2400 / 80) ** ((top + 1) / 32); expect(440).toBeGreaterThanOrEqual(f0 * 0.95); expect(440).toBeLessThanOrEqual(f1 * 1.05);
    expect(Math.max(...L)).toBeGreaterThan(0.7); expect(L.filter((v) => v > 0.5).length).toBeLessThan(4);
  });
});
