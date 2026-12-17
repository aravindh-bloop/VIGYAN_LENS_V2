import { describe, expect, it } from 'vitest';
import { measureLeaf, type Picture } from './measure';

let seed = 2; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
/** White paper with a black-outlined square of side `sq` px in the centre and an ellipse "leaf" at (cx, cy), semi-axes a, b. */
function scene(o: { w?: number; h?: number; sq?: number; cx?: number; cy?: number; a?: number; b?: number; paper?: [number, number, number]; leaf?: [number, number, number]; extra?: (x: number, y: number) => [number, number, number] | null } = {}) {
  const { w = 320, h = 240, sq = 40, cx = 85, cy = 120, a = 45, b = 30 } = o, paper = o.paper ?? [238, 236, 232], leaf = o.leaf ?? [60, 140, 50];
  const data = new Uint8ClampedArray(w * h * 4); let truth = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c: number[] = paper.map((v) => v + rnd() * 6);
    const sx0 = (w - sq) / 2, sy0 = (h - sq) / 2;
    if (x >= sx0 - 1 && x <= sx0 + sq && y >= sy0 - 1 && y <= sy0 + sq && (x < sx0 + 1 || x > sx0 + sq - 2 || y < sy0 + 1 || y > sy0 + sq - 2)) c = [20, 20, 20];
    if (((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 <= 1) { c = leaf.map((v) => v + rnd() * 10); truth++; }
    const e = o.extra?.(x, y); if (e) c = e;
    const i = (y * w + x) * 4; data[i] = c[0]!; data[i + 1] = c[1]!; data[i + 2] = c[2]!; data[i + 3] = 255;
  }
  return { pic: { w, h, data } as Picture, truth, sq };
}
describe('leaf area', () => {
  it('a 5 cm square of 40 px and an elliptical leaf: area within 3% of the true pixel area ÷ scale', () => {
    const { pic, truth, sq } = scene(); const r = measureLeaf(pic, sq);
    expect('areaCm2' in r).toBe(true); if ('areaCm2' in r) { const expected = truth / ((sq / 5) ** 2); expect(Math.abs(r.areaCm2 / expected - 1)).toBeLessThan(0.03); expect(r.ppcm).toBe(8); }
  });
  it('the same leaf closer to the camera (bigger square, bigger leaf in pixels) gives the same area in cm²', () => {
    const a = scene({ sq: 40, a: 40, b: 80 / 3, cx: 66 }), b = scene({ sq: 60, a: 60, b: 40, cx: 66 });
    const ra = measureLeaf(a.pic, 40), rb = measureLeaf(b.pic, 60);
    if ('areaCm2' in ra && 'areaCm2' in rb) expect(Math.abs(ra.areaCm2 / rb.areaCm2 - 1)).toBeLessThan(0.04); else throw new Error('no area');
  });
  it('a wrong frame size gives a proportionally wrong area (scale matters)', () => { const { pic, sq } = scene(); const r1 = measureLeaf(pic, sq), r2 = measureLeaf(pic, sq * 1.2); if ('areaCm2' in r1 && 'areaCm2' in r2) expect(r1.areaCm2 / r2.areaCm2).toBeCloseTo(1.44, 1); else throw new Error('x'); });
  it('a yellowish-green and a dark-green leaf are both found', () => { for (const leaf of [[110, 150, 40], [30, 90, 40]] as [number, number, number][]) { const { pic, sq } = scene({ leaf }); expect('areaCm2' in measureLeaf(pic, sq)).toBe(true); } });
  it('small green specks elsewhere are ignored (only the biggest patch counts)', () => {
    const base = scene(), speck = scene({ extra: (x, y) => ((x - 270) ** 2 + (y - 40) ** 2 < 25 ? [50, 150, 40] : null) }), a = measureLeaf(base.pic, 40), b = measureLeaf(speck.pic, 40);
    if ('areaCm2' in a && 'areaCm2' in b) expect(Math.abs(b.areaCm2 / a.areaCm2 - 1)).toBeLessThan(0.02); else throw new Error('x');
  });
  it('the reference square itself is not counted as leaf, even if drawn in green', () => { const s = scene({ extra: (x, y) => (x > 140 && x < 180 && y > 100 && y < 140 ? [40, 160, 40] : null) }), r = measureLeaf(s.pic, 40); expect('areaCm2' in r).toBe(true); });
  it('no paper (a dark or coloured table) is refused', () => { const { pic, sq } = scene({ paper: [90, 70, 60] }); expect(measureLeaf(pic, sq)).toMatchObject({ error: 'paper' }); });
  it('no leaf is refused', () => { const { pic, sq } = scene({ a: 0.1, b: 0.1 }); expect(measureLeaf(pic, sq)).toMatchObject({ error: 'leaf' }); });
  it('a frame that is too small or too big is refused', () => { const { pic } = scene(); expect(measureLeaf(pic, 5)).toMatchObject({ error: 'frame' }); expect(measureLeaf(pic, 400)).toMatchObject({ error: 'frame' }); });
  it('the uncertainty is a few per cent for a clean edge and grows for a ragged one', () => {
    const { pic, sq } = scene(), clean = measureLeaf(pic, sq);
    const ragged = measureLeaf(scene({ extra: (x, y) => (((x * 7 + y * 13) % 5 === 0 && (x - 85) ** 2 / 2500 + (y - 120) ** 2 / 1000 < 1.6 && (x - 85) ** 2 / 2025 + (y - 120) ** 2 / 900 > 1) ? [60, 140, 50] : null) }).pic, sq);
    if ('uncertaintyPct' in clean && 'uncertaintyPct' in ragged) { expect(clean.uncertaintyPct).toBeGreaterThan(1); expect(clean.uncertaintyPct).toBeLessThan(15); expect(ragged.uncertaintyPct).toBeGreaterThan(clean.uncertaintyPct); } else throw new Error('x');
  });
});

import { demoPicture } from './index';
describe('the demo picture', () => {
  it('measures about 24 cm² at the default frame, and at other frame sizes', () => {
    for (const pct of [20, 25, 30]) { const r = measureLeaf(demoPicture(pct), (pct / 100) * 240); expect('areaCm2' in r).toBe(true); if ('areaCm2' in r) expect(Math.abs(r.areaCm2 - 24)).toBeLessThan(2.5); }
  });
});
