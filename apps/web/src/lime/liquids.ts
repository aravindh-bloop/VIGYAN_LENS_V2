// Liquids in vessels: how high the surface sits for a given volume and tilt (so it stays level in the world when a vessel
// is tipped), when a tipped vessel pours, and where the liquid goes, with the volume (and the solid) conserved exactly.
//
// A vessel is a body of revolution described by its inner profile [radius, height] in metres, base at height 0. The level is
// found numerically: the inside is cut into small cells, each cell's height along the world's up direction (expressed in
// the vessel's own frame) is computed, and sorting them gives volume-below-height. One table per tilt angle; in between,
// the two nearest tables are blended.
export type Profile = [number, number][];
const ML = 1e6; // m³ → mL

const TILTS = Array.from({ length: 16 }, (_, i) => (i * (105 * Math.PI)) / (15 * 180));
type Cum = { h: Float64Array; v: Float64Array };

export class VesselShape {
  readonly capacityMl: number; readonly height: number; readonly mouthR: number;
  /** the height of the inside bottom above the vessel's base point (the glass floor's thickness) */
  readonly y0: number;
  readonly inner: Profile; readonly lip: { r: number; y: number };
  private tables: Cum[] = [];
  /** `inner` and `lip` are as the recipe gives them (heights from the outside base); levels are measured from the inside bottom. */
  constructor(innerProfile: Profile, lipPoint?: { r: number; y: number }) {
    this.y0 = innerProfile[0]![1];
    const inner: Profile = innerProfile.map(([r, y]) => [r, y - this.y0] as [number, number]);
    this.inner = inner;
    this.lip = lipPoint ? { r: lipPoint.r, y: lipPoint.y - this.y0 } : { r: inner[inner.length - 1]![0], y: inner[inner.length - 1]![1] };
    this.height = inner[inner.length - 1]![1]; this.mouthR = inner[inner.length - 1]![0];
    const cells: { r: number; y: number; dv: number }[] = [];
    const NY = 30, NR = 8;
    for (let i = 0; i < NY; i++) {
      const y = ((i + 0.5) / NY) * this.height, rMax = this.radiusAt(y), dy = this.height / NY;
      for (let j = 0; j < NR; j++) { // rings of equal area
        const a0 = j / NR, a1 = (j + 1) / NR, r = rMax * Math.sqrt((a0 + a1) / 2);
        cells.push({ r, y, dv: Math.PI * rMax * rMax * (a1 - a0) * dy });
      }
    }
    const NP = 16;
    for (const th of TILTS) {
      const s = Math.sin(th), c = Math.cos(th), pts: { h: number; dv: number }[] = [];
      for (const cell of cells) for (let k = 0; k < NP; k++) { const phi = ((k + 0.5) / NP) * 2 * Math.PI; pts.push({ h: cell.r * Math.cos(phi) * s + cell.y * c, dv: (cell.dv / NP) * ML }); }
      pts.sort((a, b) => a.h - b.h);
      const h = new Float64Array(pts.length), v = new Float64Array(pts.length); let acc = 0;
      pts.forEach((p, i) => { acc += p.dv; h[i] = p.h; v[i] = acc; });
      this.tables.push({ h, v });
    }
    this.capacityMl = this.tables[0]!.v[this.tables[0]!.v.length - 1]!;
  }
  radiusAt(y: number): number {
    const p = this.inner; if (y <= p[0]![1]) return p[0]![0]; if (y >= p[p.length - 1]![1]) return p[p.length - 1]![0];
    let i = 1; while (p[i]![1] < y) i++;
    const [r0, y0] = p[i - 1]!, [r1, y1] = p[i]!; return y1 === y0 ? r1 : r0 + ((y - y0) / (y1 - y0)) * (r1 - r0);
  }
  private at(t: Cum, v: number) {
    const n = t.v.length; if (v <= 0) return t.h[0]!; if (v >= t.v[n - 1]!) return t.h[n - 1]!;
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t.v[m]! < v) lo = m; else hi = m; }
    const f = (v - t.v[lo]!) / (t.v[hi]! - t.v[lo]!); return t.h[lo]! + f * (t.h[hi]! - t.h[lo]!);
  }
  /** The height of the liquid surface, measured along the world's up direction from the vessel's base point (metres). */
  level(volumeMl: number, tilt: number): number {
    const a = Math.min(Math.abs(tilt), TILTS[TILTS.length - 1]!), step = TILTS[1]!;
    const i = Math.min(TILTS.length - 2, Math.floor(a / step)), f = (a - TILTS[i]!) / step;
    return this.at(this.tables[i]!, volumeMl) * (1 - f) + this.at(this.tables[i + 1]!, volumeMl) * f;
  }
  /** The lip's height along the world's up from the base point when tilted (the spout is on the low side when tipped). */
  lipHeight(tilt: number) { return -this.lip.r * Math.sin(Math.abs(tilt)) + this.lip.y * Math.cos(tilt); }
  /** Litres per second over the lip when the surface is `over` metres above it (a weir: flow ∝ over^1.5). */
  static flowMlPerS(over: number, lipWidth = 0.03) { return over <= 0 ? 0 : 1.7 * lipWidth * Math.pow(over, 1.5) * ML * 0.2; }
}

// ---- what is in a vessel
export type Props = { cloud: number; lime: number; acid: number };
export const clearWater = (): Props => ({ cloud: 0, lime: 0, acid: 0 });
export type Contents = { ml: number; solidG: number; props: Props };
export const emptyContents = (): Contents => ({ ml: 0, solidG: 0, props: clearWater() });
/** Mix two parts: volume and solid add; properties are volume-weighted. */
export function mix(a: Contents, b: Contents): Contents {
  const ml = a.ml + b.ml, wa = ml ? a.ml / ml : 0, wb = ml ? b.ml / ml : 0;
  return { ml, solidG: a.solidG + b.solidG, props: { cloud: a.props.cloud * wa + b.props.cloud * wb, lime: a.props.lime * wa + b.props.lime * wb, acid: a.props.acid * wa + b.props.acid * wb } };
}

export type VesselKind = 'beaker' | 'flask' | 'tube' | 'funnel' | 'bottle' | 'generator';
export class Vessel {
  contents: Contents = emptyContents();
  /** a funnel with filter paper: it passes liquid on slowly and keeps the solid */
  filter = false;
  /** everything poured out of this vessel that did not land in another one, mL */
  constructor(readonly id: string, readonly kind: VesselKind, readonly shape: VesselShape) {}
  get ml() { return this.contents.ml; }
  get freeMl() { return Math.max(0, this.shape.capacityMl - this.contents.ml); }
  fill(ml: number, props: Partial<Props> = {}, solidG = 0) { this.contents = mix(this.contents, { ml, solidG, props: { ...clearWater(), ...props } }); }
}

/** All vessels on the bench, and the one rule that moves liquid between them. The total never changes: what does not land
 *  in a vessel goes to `spilled`. */
export class Bench {
  vessels = new Map<string, Vessel>();
  spilledMl = 0; spilledSolidG = 0;
  /** liquid that has reacted away (the vinegar used up on the baking soda): counted, so the total is still exact */
  consumedMl = 0;
  add(v: Vessel) { this.vessels.set(v.id, v); return v; }
  totalMl() { let s = this.spilledMl + this.consumedMl; for (const v of this.vessels.values()) s += v.ml; return s; }
  totalSolidG() { let s = this.spilledSolidG; for (const v of this.vessels.values()) s += v.contents.solidG; return s; }
  consume(from: Vessel, ml: number): number { const take = Math.max(0, Math.min(ml, from.ml)); if (take <= 0) return 0; from.contents = { ...from.contents, ml: from.ml - take }; this.consumedMl += take; return take; }
  /** Move up to `ml` from `from` to `to` (null: onto the bench). Returns what moved. Solid goes with the liquid unless the
   *  source is a filter, which keeps it. */
  transfer(from: Vessel, to: Vessel | null, ml: number): number {
    const take = Math.max(0, Math.min(ml, from.ml, to ? to.freeMl : Infinity));
    if (take <= 0) return 0;
    const share = from.ml ? take / from.ml : 0;
    const solid = from.filter ? 0 : from.contents.solidG * share;
    const props: Props = from.filter ? { cloud: 0, lime: Math.min(1, from.contents.props.lime), acid: from.contents.props.acid } : { ...from.contents.props };
    from.contents = { ml: from.ml - take, solidG: from.contents.solidG - solid, props: from.contents.props };
    if (from.ml < 1e-9) from.contents = { ml: 0, solidG: from.contents.solidG, props: clearWater() };
    const part: Contents = { ml: take, solidG: solid, props };
    if (to) to.contents = mix(to.contents, part); else { this.spilledMl += take; this.spilledSolidG += solid; }
    return take;
  }
  /** Tipped vessel `v` (tilt in radians), with its base point at the same place: how much it pours in `dt` seconds. */
  pourRate(v: Vessel, tilt: number): number {
    if (v.ml <= 0) return 0;
    const over = v.shape.level(v.ml, tilt) - v.shape.lipHeight(tilt);
    return VesselShape.flowMlPerS(over);
  }
  /** The funnel drips at a rate that falls as it empties (the paper is slow). */
  dripRate(v: Vessel) { return v.filter && v.ml > 0 ? Math.min(12, 3 + v.ml * 0.15) : 0; }
}

/** Does a stream falling at (x, z) land in a vessel whose mouth is centred at (cx, cz)? */
export const landsIn = (x: number, z: number, cx: number, cz: number, mouthR: number) => Math.hypot(x - cx, z - cz) <= mouthR;
