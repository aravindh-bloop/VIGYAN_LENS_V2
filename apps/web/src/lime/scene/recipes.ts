// Geometry recipes: the shapes of the lab's glassware and tools as small numbers, not meshes. A recipe pack (made by
// scripts/ar-assets, served as the "lime-lab" AR pack, a few kilobytes) holds the detailed version: rounded rims, thick glass
// bases, graduation marks, ribbed funnel stem, curved tubes. basicRecipes() is the plain built-in version the app uses when
// the pack is neither cached nor downloadable, so the experiment still runs.
// Profiles are [radius, height] in metres, base at height 0, for bodies of revolution (three.js LatheGeometry).
export type V2 = [number, number];
export type V3 = [number, number, number];
export const VESSELS = ['beaker', 'flask', 'tube', 'funnel', 'jar', 'bottle'] as const;
export type VesselId = (typeof VESSELS)[number];
export type VesselRecipe = {
  /** the closed outline of the glass wall (outer wall up, over the rim, inner wall down): one lathe, thick-walled */
  wall: V2[];
  /** the inside (where liquid goes): its volume table is computed from this */
  inner: V2[];
  /** where it pours from: a point on the rim */
  lip: { r: number; y: number };
  /** heights of graduation marks (full recipes only), every `gradMajor`-th is a long one */
  grads?: number[]; gradMajor?: number;
  /** a ribbed stem: number of ribs (funnel) */
  ribs?: number;
};
export type Recipes = {
  version: number; detail: 'full' | 'basic';
  vessels: Record<VesselId, VesselRecipe>;
  rod: { len: number; r: number };
  spatula: { blade: V2[]; handle: number; r: number };
  filter: { r: number; h: number };
  stopper: { top: number; bottom: number; h: number };
  straw: V3[]; delivery: V3[]; tubeR: number;
  rack: { w: number; d: number; h: number; holes: V2[]; holeR: number };
  ring: { R: number; r: number; rodH: number };
  stand: { w: number; d: number; rodH: number; rodR: number };
  bench: { w: number; d: number; grid: number };
  lattice: V3[];
};

export function recipeProblems(r: unknown): string[] {
  const out: string[] = [], x = r as Partial<Recipes> | null;
  if (!x || typeof x !== 'object') return ['not an object'];
  const prof = (name: string, p: unknown, min = 2) => { if (!Array.isArray(p) || p.length < min || p.some((q) => !Array.isArray(q) || q.length !== 2 || !q.every((n) => Number.isFinite(n)))) out.push(`bad profile ${name}`); else if ((p as V2[]).some(([a, b]) => a < 0 || b < -0.2 || a > 1 || b > 1)) out.push(`profile ${name} out of range`); };
  if (!x.vessels) out.push('no vessels'); else for (const id of VESSELS) {
    const v = x.vessels[id]; if (!v) { out.push(`no vessel ${id}`); continue; }
    prof(`${id}.wall`, v.wall, 4); prof(`${id}.inner`, v.inner);
    if (!v.lip || !Number.isFinite(v.lip.r) || !Number.isFinite(v.lip.y)) out.push(`bad lip ${id}`);
    if (Array.isArray(v.inner) && v.inner.length >= 2 && v.inner[v.inner.length - 1]![1] <= v.inner[0]![1]) out.push(`${id}.inner does not rise`);
  }
  for (const k of ['straw', 'delivery'] as const) { const c = x[k]; if (!Array.isArray(c) || c.length < 2 || c.some((p) => !Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite))) out.push(`bad curve ${k}`); }
  if (!x.rack || !Array.isArray(x.rack.holes) || x.rack.holes.length < 3) out.push('rack needs 3 holes');
  if (!x.lattice || x.lattice.length < 12) out.push('lattice needs 12 sites');
  if (!x.rod || !x.spatula || !x.filter || !x.stopper || !x.ring || !x.stand || !x.bench) out.push('a tool is missing');
  return out;
}

const line = (n: number, f: (i: number) => V2): V2[] => Array.from({ length: n }, (_, i) => f(i));
/** A cylinder-ish vessel's wall as one closed outline. */
function wall(inner: V2[], t: number, baseT: number): V2[] {
  const outer: V2[] = inner.map(([r, y]) => [r + t, y + (y === inner[0]![1] ? -baseT : 0)] as V2);
  const top = inner[inner.length - 1]!;
  return [[0, -baseT], ...outer, [top[0] + t * 0.5, top[1] + t * 0.45], [top[0], top[1] + t * 0.1], ...[...inner].reverse().slice(0, -1), [0, inner[0]![1]]];
}

export function basicRecipes(): Recipes {
  const mk = (inner: V2[], lipR?: number): VesselRecipe => { const top = inner[inner.length - 1]!; return { inner, wall: wall(inner, 0.002, 0.002), lip: { r: lipR ?? top[0], y: top[1] } }; };
  return {
    version: 0, detail: 'basic',
    vessels: {
      beaker: mk([[0.03, 0], [0.03, 0.09]]),
      flask: mk([[0.044, 0], [0.044, 0.012], [0.015, 0.085], [0.015, 0.12]]),
      tube: mk([[0.006, 0], [0.009, 0.006], [0.009, 0.13]]),
      funnel: mk([[0.004, 0], [0.004, 0.05], [0.04, 0.11]]),
      jar: mk([[0.028, 0], [0.028, 0.07]]),
      bottle: mk([[0.022, 0], [0.022, 0.09], [0.008, 0.11], [0.008, 0.125]]),
    },
    rod: { len: 0.2, r: 0.004 }, spatula: { blade: [[0, 0], [0.008, 0.012], [0, 0.03], [-0.008, 0.012]], handle: 0.14, r: 0.004 },
    filter: { r: 0.045, h: 0.08 }, stopper: { top: 0.019, bottom: 0.014, h: 0.025 },
    straw: [[0, 0.1, 0], [0, 0.02, 0]], delivery: [[0, 0, 0], [0, 0.08, 0], [0.12, 0.08, 0], [0.12, 0, 0]], tubeR: 0.004,
    rack: { w: 0.16, d: 0.05, h: 0.07, holes: [[-0.05, 0], [0, 0], [0.05, 0]], holeR: 0.011 }, ring: { R: 0.05, r: 0.003, rodH: 0.2 }, stand: { w: 0.12, d: 0.08, rodH: 0.3, rodR: 0.006 },
    bench: { w: 0.9, d: 0.55, grid: 0.05 },
    lattice: line(12, (i) => [0, 0] as V2).map((_, i) => [((i % 3) - 1) * 0.012, Math.floor(i / 6) * 0.012, (Math.floor((i % 6) / 3) - 0.5) * 0.012] as V3),
  };
}
