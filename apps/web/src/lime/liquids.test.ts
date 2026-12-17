import { describe, expect, it } from 'vitest';
import { Bench, Vessel, VesselShape, mix, landsIn, clearWater, type Profile } from './liquids';

// a plain cylinder: radius 3 cm, height 10 cm → π·3²·10 = 282.7 mL
const CYL: Profile = [[0.03, 0], [0.03, 0.1]];
const cyl = () => new VesselShape(CYL);
// a cone (funnel-like): radius 0 at the bottom to 4 cm at 8 cm
const CONE: Profile = [[0.001, 0], [0.04, 0.08]];

describe('volume tables', () => {
  it('capacity matches the analytic volume', () => {
    expect(cyl().capacityMl).toBeCloseTo(Math.PI * 9 * 10, 0);
    expect(new VesselShape(CONE).capacityMl).toBeCloseTo((Math.PI * 4 * 4 * 8) / 3, -1);
  });
  it('upright level is volume over area, and rises with volume', () => {
    const s = cyl(); expect(s.level(141.4, 0)).toBeCloseTo(0.05, 2);
    let prev = -1; for (let v = 0; v <= 280; v += 20) { const h = s.level(v, 0); expect(h).toBeGreaterThanOrEqual(prev); prev = h; }
  });
  it('tilting a half-full cylinder moves the surface level at the same height above the centre (half volume: through the centre)', () => {
    const s = cyl(); const half = s.capacityMl / 2;
    for (const t of [0, 0.3, 0.6, 1.0]) { const centre = 0.05 * Math.cos(t); expect(s.level(half, t)).toBeCloseTo(centre, 2); }
  });
  it('a tilted vessel with the same volume has its surface lower along the up direction at the base point than upright, for a mostly-full one', () => {
    const s = cyl(); expect(s.level(250, 0.8)).toBeLessThan(s.level(250, 0));
  });
});

describe('pouring', () => {
  it('a vessel pours only once the surface is above the lip', () => {
    const b = new Bench(), v = b.add(new Vessel('beaker', 'beaker', cyl())); v.fill(100);
    expect(b.pourRate(v, 0)).toBe(0);            // upright, 100 mL of 283: nothing
    expect(b.pourRate(v, 0.5)).toBe(0);
    expect(b.pourRate(v, 1.6)).toBeGreaterThan(0); // tipped far over: pours
    const full = b.add(new Vessel('full', 'beaker', cyl())); full.fill(full.shape.capacityMl * 0.98);
    expect(b.pourRate(full, 0.35)).toBeGreaterThan(0);
  });
  it('more tilt (or more liquid) pours faster', () => {
    const b = new Bench(), v = b.add(new Vessel('b', 'beaker', cyl())); v.fill(200);
    expect(b.pourRate(v, 1.3)).toBeGreaterThan(b.pourRate(v, 0.9));
    v.fill(60); expect(b.pourRate(v, 1.3)).toBeGreaterThan(0);
  });
  it('an empty vessel pours nothing', () => { const b = new Bench(), v = b.add(new Vessel('b', 'beaker', cyl())); expect(b.pourRate(v, 1.5)).toBe(0); });
});

describe('volume and solid are conserved', () => {
  it('through many pours between vessels, onto the bench and into a full vessel', () => {
    const b = new Bench(), a = b.add(new Vessel('a', 'beaker', cyl())), c = b.add(new Vessel('c', 'flask', cyl())), d = b.add(new Vessel('d', 'tube', new VesselShape([[0.01, 0], [0.01, 0.1]])));
    a.fill(250, { cloud: 1, lime: 1 }, 1.2);
    const start = b.totalMl(), solid = b.totalSolidG();
    for (let i = 0; i < 400; i++) { b.transfer(a, i % 3 ? c : null, 2.1); b.transfer(c, i % 5 ? d : a, 1.7); b.transfer(d, c, 0.9); }
    expect(b.totalMl()).toBeCloseTo(start, 9); expect(b.totalSolidG()).toBeCloseTo(solid, 9);
    expect(d.ml).toBeLessThanOrEqual(d.shape.capacityMl + 1e-9);
    expect(b.spilledMl).toBeGreaterThan(0);
  });
  it('cannot overfill: the excess stays in the source', () => {
    const b = new Bench(), a = b.add(new Vessel('a', 'beaker', cyl())), t = b.add(new Vessel('t', 'tube', new VesselShape([[0.01, 0], [0.01, 0.05]])));
    a.fill(200); const moved = b.transfer(a, t, 200); expect(moved).toBeCloseTo(t.shape.capacityMl, 6); expect(a.ml).toBeCloseTo(200 - moved, 6);
  });
  it('a filter keeps the solid and passes clear liquid on', () => {
    const b = new Bench(), f = b.add(new Vessel('f', 'funnel', new VesselShape(CONE))), flask = b.add(new Vessel('flask', 'flask', cyl()));
    f.filter = true; f.fill(60, { cloud: 0.9, lime: 1 }, 0.9);
    const total = b.totalMl(), solid = b.totalSolidG();
    for (let i = 0; i < 20000 && f.ml > 0; i++) b.transfer(f, flask, b.dripRate(f) * 0.1);
    expect(flask.ml).toBeCloseTo(60, 6); expect(flask.contents.props.cloud).toBe(0); expect(flask.contents.props.lime).toBeGreaterThan(0.9); expect(flask.contents.solidG).toBe(0);
    expect(f.contents.solidG).toBeCloseTo(0.9, 9); expect(b.totalMl()).toBeCloseTo(total, 9); expect(b.totalSolidG()).toBeCloseTo(solid, 9);
  });
  it('liquid that reacts away is counted, so the total is exact', () => {
    const b = new Bench(), g = b.add(new Vessel('g', 'flask', cyl())); g.fill(40, { acid: 1 }); const t0 = b.totalMl();
    expect(b.consume(g, 15)).toBe(15); expect(g.ml).toBe(25); expect(b.totalMl()).toBeCloseTo(t0, 9); expect(b.consume(g, 99)).toBe(25);
  });
  it('mixing is volume-weighted', () => {
    const m = mix({ ml: 100, solidG: 0, props: { cloud: 1, lime: 0, acid: 0 } }, { ml: 300, solidG: 2, props: clearWater() });
    expect(m.ml).toBe(400); expect(m.props.cloud).toBeCloseTo(0.25, 9); expect(m.solidG).toBe(2);
  });
  it('a stream lands in a vessel only over its mouth', () => { expect(landsIn(0.01, 0, 0, 0, 0.03)).toBe(true); expect(landsIn(0.05, 0, 0, 0, 0.03)).toBe(false); });
});
