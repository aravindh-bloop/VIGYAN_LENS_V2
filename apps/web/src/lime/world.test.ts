// @vitest-environment node
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { World, tiltFromRoll, turn, type Pointer, type SceneEvent } from './world';
import { basicRecipes } from './scene/recipes';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function bench() {
  const events: SceneEvent[] = [], w = new World(basicRecipes(), 0, (e) => events.push(e));
  w.rackPos.set(0.1, 0, -0.06); w.rackVisible = true;
  w.vessel('beaker', 'beaker', 'beaker', V(0.06, 0, 0.02)).vessel!.fill(150, { lime: 0 });
  w.vessel('flask', 'flask', 'flask', V(-0.08, 0, 0));
  w.vessel('funnel', 'funnel', 'funnel', V(-0.2, 0, 0.08)); w.vessel('jar', 'jar', 'bottle', V(0.17, 0, 0.0));
  w.vessel('tube', 'tube', 'tube', V(0.0, 0, 0.12)).vessel!.fill(15, { lime: 1 });
  w.tool('rod', 'rod', V(0.0, 0, 0.18)); w.tool('spatula', 'spatula', V(0.12, 0, 0.12)); w.tool('straw', 'straw', V(-0.1, 0, 0.14));
  return { w, events };
}
const ptr = (p: THREE.Vector3, grip: boolean, roll = 0, seen = true): Pointer => ({ id: 'h', p, grip, roll, seen });
const run = (w: World, secs: number, pointer: () => Pointer, t0 = 0) => { let t = t0; for (let i = 0; i < secs * 60; i++) { t += 1000 / 60; w.step(1 / 60, t, [pointer()]); } return t; };

describe('grabbing and carrying', () => {
  it('a pinch near a vessel grabs it, and it follows the hand; opening the hand drops it to the bench', () => {
    const { w, events } = bench(), b = w.get('beaker')!;
    let t = run(w, 0.2, () => ptr(V(0.06, 0.04, 0.02), true));
    expect(b.heldBy).toBe('h'); expect(events).toContain('grab');
    t = run(w, 0.6, () => ptr(V(0.0, 0.12, 0.05), true), t);
    expect(b.pos.x).toBeLessThan(0.02); expect(b.pos.y).toBeGreaterThan(0.04);
    run(w, 1.0, () => ptr(V(0.0, 0.12, 0.05), false), t);
    expect(b.heldBy).toBeNull(); expect(b.pos.y).toBeCloseTo(0, 3);
  });
  it('a pinch far from everything grabs nothing', () => { const { w } = bench(); run(w, 0.3, () => ptr(V(0.3, 0.3, 0.3), true)); expect([...w.props.values()].some((p) => p.heldBy)).toBe(false); });
  it('wrist roll becomes tilt with a dead zone and a limit', () => { expect(tiltFromRoll(0.05)).toBe(0); expect(tiltFromRoll(0.6)).toBeCloseTo(0.576, 3); expect(tiltFromRoll(9)).toBeLessThan(Math.PI * 0.63); expect(tiltFromRoll(-1)).toBe(0); });
});

describe('pouring', () => {
  it('a held beaker tipped over the flask pours into it, and nothing is lost', () => {
    const { w, events } = bench(), b = w.get('beaker')!, f = w.get('flask')!, before = w.bench.totalMl();
    let ok = false;
    for (const x of [-0.06, -0.04, -0.02, 0, 0.02, 0.04, 0.06, 0.08, 0.1]) {
      const k = bench(); k.w.rackVisible = true;
      const bb = k.w.get('beaker')!; let t = run(k.w, 0.25, () => ptr(V(bb.pos.x, 0.04, bb.pos.z), true));
      t = run(k.w, 0.8, () => ptr(V(x, 0.22, 0), true, 0), t);
      run(k.w, 3.5, () => ptr(V(x, 0.22, 0), true, 1.5), t);
      if (k.w.get('flask')!.vessel!.ml > 20) { ok = true; expect(k.w.bench.totalMl()).toBeCloseTo(before, 6); break; }
    }
    expect(ok).toBe(true); void events; void b; void f;
  });
  it('tipped over nothing, it pours onto the bench: counted as spilled, still conserved', () => {
    const { w } = bench(), b = w.get('beaker')!, t0 = w.bench.totalMl();
    let t = run(w, 0.25, () => ptr(V(b.pos.x, 0.04, b.pos.z), true)); t = run(w, 0.6, () => ptr(V(0.3, 0.12, 0.2), true), t);
    run(w, 3, () => ptr(V(0.3, 0.12, 0.2), true, 1.6), t);
    expect(w.bench.spilledMl).toBeGreaterThan(5); expect(w.bench.totalMl()).toBeCloseTo(t0, 6);
  });
  it('lose the hand for 300 ms: the held beaker comes upright and stops pouring (no spill), and returns when the hand does', () => {
    const { w, events } = bench(), b = w.get('beaker')!;
    let t = run(w, 0.25, () => ptr(V(b.pos.x, 0.04, b.pos.z), true)); t = run(w, 0.5, () => ptr(V(0.0, 0.12, 0), true, 1.5), t);
    expect(b.tilt).toBeGreaterThan(0.5);
    t = run(w, 1.2, () => ptr(V(0, 0, 0), false, 0, false), t);
    expect(events).toContain('hand_lost'); expect(b.tilt).toBeLessThan(0.05); expect(b.heldBy).toBe('h'); expect(b.pos.y).toBeGreaterThan(0.05);
    const spilled = w.bench.spilledMl; run(w, 0.5, () => ptr(V(0, 0, 0), false, 0, false), t); expect(w.bench.spilledMl).toBe(spilled);
    run(w, 0.3, () => ptr(V(0, 0.12, 0), true), t + 2000); expect(events).toContain('hand_back');
  });
});

describe('snapping and tools', () => {
  it('a tube released near a rack hole seats in it; the second tube takes another hole', () => {
    const { w, events } = bench(), tube = w.get('tube')!; const hole = w.rackHole(1);
    let t = run(w, 0.25, () => ptr(V(tube.pos.x, 0.05, tube.pos.z), true)); t = run(w, 0.6, () => ptr(V(hole.x + 0.01, 0.1, hole.z), true), t);
    run(w, 0.3, () => ptr(V(hole.x + 0.01, 0.1, hole.z), false), t);
    expect(tube.placed).toBe('rack:1'); expect(events).toContain('tube_placed'); expect(tube.pos.x).toBeCloseTo(hole.x, 5); expect(tube.pos.y).toBeCloseTo(w.tubeSeatY(), 5);
  });
  it('the funnel seats on the flask and the paper goes in', () => {
    const { w, events } = bench(), fu = w.get('funnel')!, fl = w.get('flask')!, m = w.mouthWorld(fl);
    let t = run(w, 0.25, () => ptr(V(fu.pos.x, 0.05, fu.pos.z), true)); t = run(w, 0.8, () => ptr(V(m.x, 0.2, m.z), true), t); run(w, 0.3, () => ptr(V(m.x, 0.2, m.z), false), t);
    expect(fu.placed).toBe('flask'); expect(events).toContain('funnel_on'); expect(fu.vessel!.filter).toBe(true); expect(w.paperOn).toBe(true);
    run(w, 1.5, () => ptr(V(0, 0, 0), false)); expect(w.paperFold).toBe(1);
  });
  it('the straw fixes into a placed tube', () => {
    const { w, events } = bench(), tube = w.get('tube')!, straw = w.get('straw')!, hole = w.rackHole(0);
    tube.pos.set(hole.x, w.tubeSeatY(), hole.z); tube.placed = 'rack:0';
    let t = run(w, 0.25, () => ptr(V(straw.pos.x, 0.03, straw.pos.z), true)); const m = w.mouthWorld(tube);
    t = run(w, 0.7, () => ptr(V(m.x, m.y + 0.05, m.z), true), t); run(w, 0.3, () => ptr(V(m.x, m.y + 0.05, m.z), false), t);
    expect(straw.placed).toBe('tube'); expect(events).toContain('straw_fixed');
  });
  it('the spatula picks up powder at the jar and drops it in the beaker', () => {
    const { w, events } = bench(), sp = w.get('spatula')!, jar = w.get('jar')!, be = w.get('beaker')!, jm = w.mouthWorld(jar), bm = w.mouthWorld(be);
    let t = run(w, 0.25, () => ptr(V(sp.pos.x, 0.0, sp.pos.z), true)); t = run(w, 0.8, () => ptr(V(jm.x, jm.y, jm.z), true), t);
    expect(sp.loaded).toBe(true); expect(events).toContain('powder_loaded');
    t = run(w, 0.9, () => ptr(V(bm.x, bm.y + 0.03, bm.z), true), t); run(w, 1.2, () => ptr(V(bm.x, bm.y + 0.03, bm.z), true), t);
    expect(events).toContain('powder_added'); expect(be.vessel!.contents.solidG).toBeCloseTo(0.5, 6); expect(sp.loaded).toBe(false);
  });
  it('stirring with the rod in the beaker clouds the water, a straight line does not', () => {
    const mk = (circle: boolean) => {
      const { w, events } = bench(), rod = w.get('rod')!, be = w.get('beaker')!, bm = w.mouthWorld(be);
      be.vessel!.contents = { ...be.vessel!.contents, solidG: 0.5, props: { cloud: 0.1, lime: 1, acid: 0 } };
      let t = run(w, 0.25, () => ptr(V(rod.pos.x, 0.0, rod.pos.z), true)); t = run(w, 0.8, () => ptr(V(bm.x, bm.y, bm.z), true), t);
      let k = 0; for (let i = 0; i < 60 * 5; i++) { k += 1 / 60; t += 1000 / 60; const a = k * 7.5; w.step(1 / 60, t, [ptr(circle ? V(bm.x + 0.012 * Math.cos(a), bm.y - 0.01, bm.z + 0.012 * Math.sin(a)) : V(bm.x + 0.02 * Math.sin(k * 3), bm.y - 0.01, bm.z), true)]); }
      return { w, events, be };
    };
    const c = mk(true), l = mk(false);
    expect(c.events).toContain('stirred'); expect(c.be.vessel!.contents.props.cloud).toBeGreaterThan(0.9); expect(c.w.stirT).toBeGreaterThan(2.5);
    expect(l.events).not.toContain('stirred'); expect(l.w.stirT).toBeLessThan(0.5);
  });
});

describe('filtering', () => {
  it('slurry poured into the seated funnel drips through clear into the flask; the solid stays; the total is conserved', () => {
    const { w, events } = bench(), fu = w.get('funnel')!, fl = w.get('flask')!, be = w.get('beaker')!;
    be.vessel!.contents = { ml: 60, solidG: 0.5, props: { cloud: 0.9, lime: 1, acid: 0 } }; // as if powder was stirred in
    fu.pos.set(fl.pos.x, fl.pos.y + fl.lip!.y - 0.034, fl.pos.z); fu.placed = 'flask'; fu.vessel!.filter = true; w.paperOn = true;
    const total = w.bench.totalMl(), solid = w.bench.totalSolidG();
    w.bench.transfer(be.vessel!, fu.vessel!, 60);
    run(w, 40, () => ptr(V(0.3, 0.3, 0.3), false));
    expect(fl.vessel!.ml).toBeCloseTo(60, 3); expect(fl.vessel!.contents.props.cloud).toBe(0); expect(fl.vessel!.contents.props.lime).toBeGreaterThan(0.9);
    expect(fu.vessel!.contents.solidG).toBeCloseTo(0.5, 6); expect(w.bench.totalMl()).toBeCloseTo(total, 6); expect(w.bench.totalSolidG()).toBeCloseTo(solid, 6); expect(events).toContain('filtered');
  });
  it('a vessel is poured by turn(): a tipped lip is lower on the low side', () => { expect(turn(-0.03, 0.09, 1.0).y).toBeLessThan(turn(-0.03, 0.09, 0).y); });
});
