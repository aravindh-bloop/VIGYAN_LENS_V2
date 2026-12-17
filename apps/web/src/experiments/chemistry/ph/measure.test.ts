import { describe, expect, it } from 'vitest';
import { classify, hsvToRgb, hueFromPh, hueSpread, patchMean, phFromHue, readLiquid, rgbToHsv, type RGB } from './measure';

const colourFor = (ph: number): RGB => hsvToRgb({ h: hueFromPh(ph), s: 0.75, v: 0.7 });
const tint = (c: RGB, k: RGB): RGB => ({ r: c.r * k.r, g: c.g * k.g, b: c.b * k.b });

describe('pH from colour', () => {
  it('hsv round trip', () => { const h = rgbToHsv(hsvToRgb({ h: 210, s: 0.6, v: 0.8 })); expect(h.h).toBeCloseTo(210, 0); expect(h.s).toBeCloseTo(0.6, 2); });
  it('table is monotone: pH → hue → pH', () => { for (const ph of [1.5, 2.5, 4, 5.5, 6.5, 7.2, 8.4, 9.6, 11, 12.5]) expect(phFromHue(hueFromPh(ph))).toBeCloseTo(ph, 1); });
  it('recovers pH from true colours under white light', () => {
    const white = { r: 235, g: 235, b: 235 };
    for (const ph of [2, 4, 6, 7, 8, 9, 10, 12]) expect(readLiquid(colourFor(ph), white).ph).toBeCloseTo(ph, 0);
  });
  it('white balance removes a warm room light', () => {
    const warm = { r: 1.0, g: 0.9, b: 0.7 }, whiteSeen = tint({ r: 235, g: 235, b: 235 }, warm);
    for (const ph of [3, 7, 9]) { const r = readLiquid(tint(colourFor(ph), warm), whiteSeen); expect(Math.abs(r.ph - ph)).toBeLessThan(0.6); }
    // without the correction the same colour reads wrong
    expect(Math.abs(readLiquid(tint(colourFor(7), warm), { r: 235, g: 235, b: 235 }).ph - 7)).toBeGreaterThan(0.6);
  });
  it('classes', () => { expect([2, 7, 10].map(classify)).toEqual(['acid', 'neutral', 'base']); });
  it('patch mean reads the middle of a frame', () => {
    const w = 64, h = 48, d = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) { d[i * 4] = 10; d[i * 4 + 1] = 20; d[i * 4 + 2] = 30; d[i * 4 + 3] = 255; }
    for (let y = 18; y < 30; y++) for (let x = 24; x < 40; x++) { const i = (y * w + x) * 4; d[i] = 200; d[i + 1] = 100; d[i + 2] = 50; }
    expect(patchMean(d, w, h)).toEqual({ r: 200, g: 100, b: 50 });
  });
  it('a steady camera has a small hue spread; a moving one does not', () => {
    expect(hueSpread([270, 271, 269, 270, 272])).toBeLessThan(3);
    expect(hueSpread([270, 120, 340, 40, 200])).toBeGreaterThan(30);
  });
});
