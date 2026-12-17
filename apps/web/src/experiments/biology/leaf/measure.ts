// Leaf Lab: the area of a leaf from a photo, with a 5 cm × 5 cm square drawn on the same sheet as the ruler.
//
// The student sizes a square frame on the screen to the drawn square, which tells how many pixels are one centimetre.
// Pixels that are clearly green ("excess green": 2G − R − B well above zero) and joined to the biggest green patch are the
// leaf, outside the frame. Area = leaf pixels ÷ (pixels per cm)². It is an estimate: a tilted phone, a shadow, a curled
// leaf and a blurry edge all change it, and the app says so (the uncertainty below covers the edge pixels and the
// frame size, not the tilt).
export const REF_CM = 5;
export const MIN_PAPER = 0.35, MIN_LEAF = 0.01, MAX_LEAF = 0.6, EXG_MIN = 28;

export type Picture = { w: number; h: number; data: ArrayLike<number> };
export type LeafResult = { areaCm2: number; leafFraction: number; paperFraction: number; ppcm: number; uncertaintyPct: number; leafPixels: number; edgePixels: number; mask: Uint8Array };

const isPaper = (r: number, g: number, b: number) => r > 150 && g > 150 && b > 140 && Math.max(r, g, b) - Math.min(r, g, b) < 45;
const isGreen = (r: number, g: number, b: number) => 2 * g - r - b > EXG_MIN && g > r * 1.04 && g > b * 1.1 && g > 45;

/** `framePx` is the side of the student's frame in pixels (= 5 cm on the sheet). The frame is centred in the picture. */
export function measureLeaf(pic: Picture, framePx: number): LeafResult | { error: 'frame' | 'paper' | 'leaf' | 'too-much-leaf'; paperFraction: number; leafFraction: number } {
  const { w, h, data } = pic, n = w * h;
  if (!(framePx >= 12 && framePx <= Math.min(w, h) * 0.8)) return { error: 'frame', paperFraction: 0, leafFraction: 0 };
  const x0 = Math.round((w - framePx) / 2), x1 = x0 + Math.round(framePx), y0 = Math.round((h - framePx) / 2), y1 = y0 + Math.round(framePx);
  const green = new Uint8Array(n); let paper = 0, counted = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x >= x0 && x < x1 && y >= y0 && y < y1) continue; // the reference square is not leaf
    const i = y * w + x, r = data[i * 4]!, g = data[i * 4 + 1]!, b = data[i * 4 + 2]!; counted++;
    if (isGreen(r, g, b)) green[i] = 1; else if (isPaper(r, g, b)) paper++;
  }
  const paperFraction = paper / counted;
  if (paperFraction < MIN_PAPER) return { error: 'paper', paperFraction, leafFraction: 0 };
  // keep only the biggest connected green patch (4-neighbour flood fill): specks of green elsewhere are not the leaf
  const label = new Int32Array(n); let best = 0, bestId = 0, id = 0; const stack: number[] = [];
  for (let s = 0; s < n; s++) {
    if (!green[s] || label[s]) continue;
    id++; let size = 0; stack.push(s); label[s] = id;
    while (stack.length) { const p = stack.pop()!, x = p % w, y = (p / w) | 0; size++; for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) if (q >= 0 && green[q] && !label[q]) { label[q] = id; stack.push(q); } }
    if (size > best) { best = size; bestId = id; }
  }
  const leafFraction = best / counted;
  if (leafFraction < MIN_LEAF) return { error: 'leaf', paperFraction, leafFraction };
  if (leafFraction > MAX_LEAF) return { error: 'too-much-leaf', paperFraction, leafFraction };
  const mask = new Uint8Array(n); let edge = 0;
  for (let i = 0; i < n; i++) if (label[i] === bestId) { mask[i] = 1; const x = i % w, y = (i / w) | 0; if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || label[i - 1] !== bestId || label[i + 1] !== bestId || label[i - w] !== bestId || label[i + w] !== bestId) edge++; }
  const ppcm = framePx / REF_CM, areaCm2 = best / (ppcm * ppcm);
  // uncertainty: half of the edge pixels may belong either way, and the frame is good to about a pixel on each side
  const uncertaintyPct = Math.sqrt(((0.5 * edge) / best) ** 2 + ((2 * 1) / framePx) ** 2 * 4) * 100;
  return { areaCm2, leafFraction, paperFraction, ppcm, uncertaintyPct, leafPixels: best, edgePixels: edge, mask };
}
