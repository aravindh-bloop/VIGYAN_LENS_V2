// pH Indicator Lab: colour to an approximate pH, with red-cabbage indicator.
//
// 1. A sheet of white paper is the reference: each colour channel is scaled so the paper reads neutral, which removes
//    most of the tint of the room light (the phone's own auto white-balance is the main remaining error).
// 2. The liquid's mean colour (a patch in the middle of the frame) is converted to hue.
// 3. Hue is mapped to pH through a calibration table of red-cabbage colours (red → pink → purple → violet → blue →
//    blue-green → green → yellow). Between rows the pH is interpolated. The answer is an estimate: "about 4 ± 1".
//
// The table is from the commonly published red-cabbage colour chart, not from a lab calibration of this app: it is
// labelled approximate everywhere it is shown, and untested on real liquids (see REAL_DEVICE_TEST_CHECKLIST.md).
import { mean, stdev } from '../../../dsp/signal';

export type RGB = { r: number; g: number; b: number };
export type HSV = { h: number; s: number; v: number };

/** [pH, hue in degrees] with hue unwrapped so it falls steadily as pH rises (red 360 → yellow 55). */
export const TABLE: [number, number][] = [[1, 360], [3, 338], [5, 292], [7, 265], [8, 236], [9, 200], [10, 160], [11, 125], [12, 85], [13, 55]];

export function rgbToHsv({ r, g, b }: RGB): HSV {
  const R = r / 255, G = g / 255, B = b / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  let h = 0;
  if (d > 0) h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h *= 60; if (h < 0) h += 360;
  return { h, s: mx === 0 ? 0 : d / mx, v: mx };
}
export function hsvToRgb({ h, s, v }: HSV): RGB {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

/** Scale each channel so the white reference reads as pure white. */
export function whiteBalance(c: RGB, white: RGB): RGB {
  const k = (v: number, w: number) => Math.min(255, (v * 235) / Math.max(w, 1)); // paper is aimed at 235/255, not blown out
  return { r: k(c.r, white.r), g: k(c.g, white.g), b: k(c.b, white.b) };
}

const unwrap = (h: number) => (h < 40 ? h + 360 : h);
/** pH from a hue: linear interpolation in the table, held at the ends. */
export function phFromHue(hue: number): number {
  const u = unwrap(hue);
  if (u >= TABLE[0]![1]) return TABLE[0]![0];
  for (let i = 1; i < TABLE.length; i++) {
    const [p1, h1] = TABLE[i - 1]!, [p2, h2] = TABLE[i]!;
    if (u >= h2) return p1 + ((h1 - u) / (h1 - h2)) * (p2 - p1);
  }
  return TABLE[TABLE.length - 1]![0];
}
export function hueFromPh(ph: number): number {
  const p = Math.min(13, Math.max(1, ph));
  for (let i = 1; i < TABLE.length; i++) {
    const [p1, h1] = TABLE[i - 1]!, [p2, h2] = TABLE[i]!;
    if (p <= p2) return (h1 + ((p - p1) / (p2 - p1)) * (h2 - h1)) % 360;
  }
  return TABLE[TABLE.length - 1]![1];
}

export type PhClass = 'acid' | 'neutral' | 'base';
export const classify = (ph: number): PhClass => (ph < 6 ? 'acid' : ph <= 8 ? 'neutral' : 'base');
/** Index of the class in the predict phase's options (acid, neutral, base). */
export const CLASS_INDEX: Record<PhClass, number> = { acid: 0, neutral: 1, base: 2 };

/** Mean colour of the middle patch (w × h pixels) of an RGBA frame. */
export function patchMean(data: ArrayLike<number>, w: number, h: number, pw = 16, ph = 12): RGB {
  const x0 = Math.floor((w - pw) / 2), y0 = Math.floor((h - ph) / 2);
  let r = 0, g = 0, b = 0;
  for (let y = y0; y < y0 + ph; y++) for (let x = x0; x < x0 + pw; x++) { const i = (y * w + x) * 4; r += data[i]!; g += data[i + 1]!; b += data[i + 2]!; }
  const n = pw * ph; return { r: r / n, g: g / n, b: b / n };
}

export type Reading = { ph: number; hue: number; sat: number; val: number; rgb: RGB };
/** One corrected reading from a raw patch colour and the white reference. */
export function readLiquid(raw: RGB, white: RGB): Reading {
  const rgb = whiteBalance(raw, white), hsv = rgbToHsv(rgb);
  return { ph: phFromHue(hsv.h), hue: hsv.h, sat: hsv.s, val: hsv.v, rgb };
}
/** Steadiness over the last readings: hue spread in degrees (the camera is held still enough). */
export function hueSpread(hues: number[]): number { return stdev(hues.map(unwrap)); }
export const avgPh = (rs: Reading[]) => mean(rs.map((r) => r.ph));
export const toHex = ({ r, g, b }: RGB) => '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
