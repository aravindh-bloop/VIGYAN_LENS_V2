// The detailed geometry recipes of the Lime Water Lab, computed (not drawn by hand) and deterministic: the same code gives
// the same bytes. Written to apps/server/packs/lime-lab/recipes.json by build-lime-pack.ts and served as an AR pack.
// What the detail adds over the app's built-in basic recipes: rounded rims and thick glass bases, round-bottomed tubes,
// flared and necked flasks, graduation marks placed from the same volume tables the liquid uses, a ribbed funnel, curved
// delivery tubes, and a crystal lattice for the molecular zoom.
import { VesselShape } from '../../apps/web/src/lime/liquids';
import { VESSELS, type Recipes, type V2, type V3, type VesselRecipe } from '../../apps/web/src/lime/scene/recipes';

const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number): V2[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [r4(cx + r * Math.cos(a)), r4(cy + r * Math.sin(a))] as V2; });

/** A thick-walled vessel as one closed outline: outer wall up, a rounded rim over, inner wall down. */
function glass(inner: V2[], t: number, baseT: number, rimSeg = 6): V2[] {
  const out: V2[] = inner.map(([r, y], i) => [r4(r + t), r4(i === 0 ? y - baseT : y)] as V2);
  const top = inner[inner.length - 1]!;
  const rim = arc(top[0] + t / 2, top[1], t / 2, 0, Math.PI, rimSeg).slice(1, -1);
  return [[0, r4(inner[0]![1] - baseT)], ...out, ...rim, ...[...inner].reverse(), [0, r4(inner[0]![1])]];
}
/** Graduation heights for volumes (mL) found from the vessel's own volume table. */
const marks = (inner: V2[], step: number, upTo: number) => { const s = new VesselShape(inner); const out: number[] = []; for (let v = step; v <= Math.min(upTo, s.capacityMl * 0.95); v += step) out.push(r4(s.level(v, 0) + s.y0)); return out; };

function vessel(inner: V2[], t: number, baseT: number, o: { step?: number; upTo?: number; major?: number; ribs?: number } = {}): VesselRecipe {
  const top = inner[inner.length - 1]!;
  const v: VesselRecipe = { inner, wall: glass(inner, t, baseT), lip: { r: top[0], y: top[1] } };
  if (o.step) { v.grads = marks(inner, o.step, o.upTo ?? 1e9); v.gradMajor = o.major ?? 2; }
  if (o.ribs) v.ribs = o.ribs;
  return v;
}

export function fullRecipes(): Recipes {
  // beaker: 250 mL, straight wall, thick base, rim with a lip
  const beaker = vessel([[0.0295, 0.0035], [0.0300, 0.004], [0.0300, 0.092]], 0.0024, 0.0035, { step: 25, upTo: 250, major: 2 });
  // conical flask, 250 mL: wide base, long straight shoulder, narrow neck
  const flask = vessel([[0.043, 0.004], [0.0445, 0.007], [0.0445, 0.012], [0.0405, 0.04], [0.0285, 0.074], [0.0165, 0.1], [0.0155, 0.103], [0.0155, 0.13]], 0.0022, 0.004, { step: 50, upTo: 250, major: 2 });
  // test tube: round bottom, 16 mm bore
  const bottom = arc(0, 0.0095, 0.0095, -Math.PI / 2, 0, 8).map(([r, y]) => [r, r4(y)] as V2);
  const tube = vessel([...bottom, [0.0095, 0.14]], 0.0013, 0.0013, { step: 5, upTo: 30, major: 2 });
  // funnel: narrow stem, short throat, wide bowl with ribs
  const funnel = vessel([[0.0035, 0], [0.0035, 0.06], [0.006, 0.066], [0.022, 0.092], [0.042, 0.125]], 0.0016, 0, { ribs: 8 });
  // powder jar with wide mouth, and the vinegar dropper bottle
  const jar = vessel([[0.027, 0.003], [0.029, 0.006], [0.029, 0.06], [0.026, 0.066], [0.0235, 0.07]], 0.002, 0.003);
  const bottle = vessel([[0.019, 0.003], [0.0215, 0.007], [0.0215, 0.07], [0.0185, 0.088], [0.0085, 0.104], [0.0075, 0.112], [0.0075, 0.12]], 0.0018, 0.003);
  const vessels = { beaker, flask, tube, funnel, jar, bottle };
  for (const id of VESSELS) if (!vessels[id]) throw new Error(`missing ${id}`);
  // curves: a delivery tube up out of the stopper, over, and down into the second tube; the straw for blowing
  const curve = (pts: V3[]): V3[] => pts.map(([x, y, z]) => [r4(x), r4(y), r4(z)] as V3);
  const lattice: V3[] = []; const a = 0.0105; // a layered lattice of 12 sites: Ca and CO3 alternate (a rock-salt-like picture, schematic)
  for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) lattice.push([r4((i - 1) * a), r4((k - 0.5) * a), r4((j - 0.5) * a)]);
  return {
    version: 1, detail: 'full', vessels,
    rod: { len: 0.21, r: 0.0042 },
    spatula: { blade: [[0, 0], [0.0045, 0.002], [0.0085, 0.012], [0.0075, 0.026], [0.0035, 0.034], [0, 0.036], [-0.0035, 0.034], [-0.0075, 0.026], [-0.0085, 0.012], [-0.0045, 0.002]], handle: 0.15, r: 0.0042 },
    filter: { r: 0.046, h: 0.085 }, stopper: { top: 0.0185, bottom: 0.0135, h: 0.026 },
    straw: curve([[0.028, 0.17, 0], [0.02, 0.13, 0], [0.008, 0.07, 0], [0, 0.02, 0]]),
    delivery: curve([[0, 0.012, 0], [0, 0.09, 0], [0.014, 0.125, 0], [0.05, 0.14, 0], [0.095, 0.14, 0], [0.12, 0.12, 0], [0.126, 0.08, 0], [0.126, 0.02, 0]]),
    tubeR: 0.0035,
    rack: { w: 0.19, d: 0.058, h: 0.075, holes: [[-0.06, 0], [0, 0], [0.06, 0]], holeR: 0.0115 },
    ring: { R: 0.052, r: 0.0032, rodH: 0.21 }, stand: { w: 0.13, d: 0.085, rodH: 0.32, rodR: 0.0065 },
    bench: { w: 0.9, d: 0.55, grid: 0.05 }, lattice,
  };
}
