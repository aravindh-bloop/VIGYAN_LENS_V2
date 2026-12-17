// The Lime Water Lab's world: the things on the bench, who is holding what, and the rules (grab, tilt, pour, drip, stir,
// snap into the rack or onto the flask). No drawing here: the scene reads these positions and draws them, so the rules
// are tested without a graphics context. Coordinates are the bench's own: x to the right, y up, z toward the student;
// the bench top is at y = benchY. Metres.
import * as THREE from 'three';
import { HandHold, StirDetector } from './hand';
import { Bench, Vessel, VesselShape, landsIn, type VesselKind } from './liquids';
import type { Recipes, VesselId } from './scene/recipes';

export type Phase = 'prepare' | 'setup' | 'blow' | 'zoom' | 'control';
export type SceneEvent = 'powder_loaded' | 'powder_added' | 'stirred' | 'funnel_on' | 'filtered' | 'tube_placed' | 'straw_fixed' | 'vinegar' | 'cloud' | 'cleared' | 'generated_cloud' | 'grab' | 'release' | 'hand_lost' | 'hand_back';
export type Pointer = { id: string; p: THREE.Vector3; grip: boolean; roll: number; seen: boolean };
export type PropKind = VesselId | 'rod' | 'spatula' | 'straw' | 'genflask';
export type Prop = {
  id: string; kind: PropKind; pos: THREE.Vector3; tilt: number; tiltTarget: number; vy: number;
  vessel?: Vessel; shape?: VesselShape; lip?: { r: number; y: number };
  grabR: number; centreY: number; visible: boolean; interactive: boolean;
  heldBy: string | null; off: THREE.Vector3; placed: string | null;
  loaded?: boolean; dwell?: number;
};
export type Stream = { kind: 'pour' | 'drip'; from: string; origin: THREE.Vector3; vel: THREE.Vector3; flow: number; landing: THREE.Vector3; target: string };

const G = 9.8;
/** A local offset (x, y) turned by `tilt` about z. */
export const turn = (x: number, y: number, tilt: number, out = new THREE.Vector3()) => out.set(x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt), 0);
const MAX_TILT = Math.PI * 0.62;
/** Wrist roll (radians, positive = anticlockwise) to the tilt of a held vessel: a dead zone, then 1:1.2, never past 112°. */
export const tiltFromRoll = (roll: number) => Math.min(MAX_TILT, Math.max(0, (roll - 0.12) * 1.2));

export class World {
  readonly bench = new Bench(); readonly props = new Map<string, Prop>(); readonly streams: Stream[] = [];
  readonly rackPos = new THREE.Vector3(); rackVisible = false;
  stirT = 0; swirl = 0; paperFold = 0; paperOn = false;
  private holds = new Map<string, HandHold>(); private prevState = new Map<string, string>(); private stir = new StirDetector(1.2, 0.7, 0.006, 0.09);
  private fired = new Set<string>(); private lostFired = false;
  constructor(readonly recipes: Recipes, readonly benchY: number, private emit: (e: SceneEvent) => void = () => {}) {}

  // ---- building
  vessel(id: string, rid: VesselId, kind: VesselKind, pos: THREE.Vector3): Prop {
    const r = this.recipes.vessels[rid], shape = new VesselShape(r.inner, r.lip), vessel = new Vessel(id, kind, shape);
    this.bench.add(vessel);
    const p: Prop = { id, kind: rid, pos: pos.clone(), tilt: 0, tiltTarget: 0, vy: 0, vessel, shape, lip: r.lip, grabR: Math.max(0.035, shape.mouthR + 0.012), centreY: r.lip.y * 0.5, visible: true, interactive: true, heldBy: null, off: new THREE.Vector3(), placed: null };
    this.props.set(id, p); return p;
  }
  tool(id: string, kind: 'rod' | 'spatula' | 'straw', pos: THREE.Vector3, grabR = 0.045): Prop {
    const p: Prop = { id, kind, pos: pos.clone(), tilt: 0, tiltTarget: 0, vy: 0, grabR, centreY: 0, visible: true, interactive: true, heldBy: null, off: new THREE.Vector3(), placed: null, loaded: false, dwell: 0 };
    this.props.set(id, p); return p;
  }
  get(id: string) { return this.props.get(id); }
  once(e: SceneEvent, key = e) { if (this.fired.has(key)) return; this.fired.add(key); this.emit(e); }
  reset() { this.props.clear(); this.bench.vessels.clear(); this.holds.clear(); this.prevState.clear(); this.fired.clear(); this.stirT = 0; this.swirl = 0; this.paperFold = 0; this.paperOn = false; this.streams.length = 0; this.stir.reset(); }

  // ---- geometry helpers
  lipWorld(p: Prop, out = new THREE.Vector3()) { return turn(-p.lip!.r, p.lip!.y, p.tilt, out).add(p.pos); }
  mouthWorld(p: Prop, out = new THREE.Vector3()) { return turn(0, p.lip!.y, p.tilt, out).add(p.pos); }
  /** The world height of the liquid surface in a vessel prop. */
  surfaceY(p: Prop) { return p.pos.y + p.shape!.y0 * Math.cos(p.tilt) + p.shape!.level(p.vessel!.ml, p.tilt); }
  rackHole(k: number, out = new THREE.Vector3()) { const [x, z] = this.recipes.rack.holes[k]!; return out.set(this.rackPos.x + x, this.rackPos.y, this.rackPos.z + z); }
  tubeSeatY() { return this.rackPos.y + this.recipes.rack.h * 0.25 + 0.006; }

  /** Trace the arc of a stream from a lip: which vessel's mouth does it fall into, and where does it land? */
  trace(origin: THREE.Vector3, v0: THREE.Vector3, ignore: string): { target: string; landing: THREE.Vector3; t: number } {
    const p = origin.clone(), v = v0.clone(), dt = 0.008;
    for (let t = 0; t < 1.4; t += dt) {
      const prevY = p.y; v.y -= G * dt; p.addScaledVector(v, dt);
      if (v.y < 0) for (const o of this.props.values()) {
        if (o.id === ignore || !o.visible || !o.vessel) continue;
        if (o.kind === 'flask' && this.props.get('funnel')?.placed === 'flask') continue; // the funnel sits in the neck: the flask's mouth is covered
        const m = this.mouthWorld(o);
        if (prevY >= m.y && p.y < m.y && landsIn(p.x, p.z, m.x, m.z, o.shape!.mouthR * 0.95)) return { target: o.id, landing: new THREE.Vector3(p.x, Math.max(this.surfaceY(o), m.y - 0.06), p.z), t };
      }
      if (p.y <= this.benchY) return { target: 'bench', landing: new THREE.Vector3(p.x, this.benchY, p.z), t };
    }
    return { target: 'bench', landing: new THREE.Vector3(p.x, this.benchY, p.z), t: 1.4 };
  }

  // ---- one frame
  step(dt: number, tMs: number, pointers: Pointer[]) {
    this.streams.length = 0;
    this.hands(dt, tMs, pointers);
    for (const p of this.props.values()) this.move(p, dt);
    this.pour(dt); this.drip(dt); this.tools(dt);
    this.swirl += ((this.stirring() ? 1 : 0) - this.swirl) * (1 - Math.exp(-dt * 3));
  }
  private stirring() { const rod = this.props.get('rod'); return !!rod?.heldBy && this.rodInBeaker(rod) && this.stirNow; }
  private stirNow = false;

  private hands(dt: number, tMs: number, pointers: Pointer[]) {
    let anyLost = false;
    for (const ptr of pointers) {
      const hold = this.holds.get(ptr.id) ?? this.holds.set(ptr.id, new HandHold()).get(ptr.id)!;
      const was = this.prevState.get(ptr.id) ?? 'free', st = hold.update(tMs, ptr.seen, ptr.grip);
      this.prevState.set(ptr.id, st);
      if (st === 'held' && was !== 'held') {
        if (was === 'free') this.grab(ptr);
        else this.emit('hand_back');
      } else if (st === 'free' && was !== 'free') this.release(ptr.id);
      if (st === 'frozen') anyLost = true;
      for (const p of this.props.values()) {
        if (p.heldBy !== ptr.id) continue;
        if (st === 'frozen' || !ptr.seen) { p.tiltTarget = 0; continue; } // the hand is gone: hold still, upright, spill nothing
        const want = ptr.p.clone().add(p.off);
        p.pos.lerp(want, 1 - Math.exp(-dt * 16)); p.pos.y = Math.max(p.pos.y, this.benchY);
        p.tiltTarget = p.vessel ? tiltFromRoll(ptr.roll) : p.kind === 'spatula' ? tiltFromRoll(ptr.roll) : 0;
        if (p.kind === 'rod') { this.stirNow = this.stir.push({ x: p.pos.x, y: p.pos.z }, tMs / 1000).stirring; }
      }
    }
    if (anyLost && !this.lostFired) { this.lostFired = true; this.emit('hand_lost'); } else if (!anyLost) this.lostFired = false;
    if (!pointers.some((q) => this.props.get('rod')?.heldBy === q.id)) this.stirNow = false;
  }
  private grab(ptr: Pointer) {
    let best: Prop | null = null, bd = Infinity;
    for (const p of this.props.values()) {
      if (!p.visible || !p.interactive || p.heldBy) continue;
      const c = new THREE.Vector3(p.pos.x, p.pos.y + p.centreY, p.pos.z), d = c.distanceTo(ptr.p);
      if (d < p.grabR + 0.025 && d < bd) { best = p; bd = d; }
    }
    if (!best) return;
    best.heldBy = ptr.id; best.placed = null; best.vy = 0;
    best.off.copy(best.pos).sub(ptr.p); best.off.y = Math.max(best.off.y, 0); best.off.clampLength(0, 0.06);
    this.emit('grab');
  }
  private release(id: string) {
    for (const p of this.props.values()) if (p.heldBy === id) { p.heldBy = null; p.tiltTarget = 0; this.emit('release'); this.snap(p); }
  }
  /** Put a released prop where it belongs if it is close enough. */
  snap(p: Prop) {
    if (p.kind === 'tube') {
      let best = -1, bd = 0.045; const used = new Set([...this.props.values()].filter((o) => o.kind === 'tube' && o.placed?.startsWith('rack') && o !== p).map((o) => o.placed));
      for (let k = 0; k < this.recipes.rack.holes.length; k++) { if (!this.rackVisible || used.has(`rack:${k}`)) continue; const h = this.rackHole(k), d = Math.hypot(h.x - p.pos.x, h.z - p.pos.z); if (d < bd) { bd = d; best = k; } }
      if (best >= 0) { const h = this.rackHole(best); p.pos.set(h.x, this.tubeSeatY(), h.z); p.placed = `rack:${best}`; p.tilt = 0; this.emit('tube_placed'); }
    } else if (p.kind === 'funnel') {
      const f = this.props.get('flask'); if (!f || !f.visible) return;
      const m = this.mouthWorld(f);
      if (Math.hypot(m.x - p.pos.x, m.z - p.pos.z) < 0.055) { p.pos.set(f.pos.x, f.pos.y + f.lip!.y - 0.034, f.pos.z); p.placed = 'flask'; p.tilt = 0; p.vessel!.filter = true; this.paperOn = true; this.emit('funnel_on'); }
    } else if (p.kind === 'straw') {
      for (const t of this.props.values()) {
        if (t.kind !== 'tube' || !t.placed || !t.visible) continue;
        const m = this.mouthWorld(t);
        if (Math.hypot(m.x - p.pos.x, m.z - p.pos.z) < 0.055 && p.pos.y > t.pos.y) { p.pos.set(t.pos.x, t.pos.y + 0.004, t.pos.z); p.placed = t.id; p.tilt = 0; this.emit('straw_fixed'); return; }
      }
    }
  }
  private move(p: Prop, dt: number) {
    p.tilt += (p.tiltTarget - p.tilt) * (1 - Math.exp(-dt * (p.heldBy ? 12 : 5)));
    if (Math.abs(p.tilt) < 1e-4) p.tilt = 0;
    if (p.heldBy || p.placed) return;
    // a free prop falls to the bench (a funnel on the flask, a tube in the rack stay where they were put)
    if (p.pos.y > this.benchY + 1e-4) { p.vy -= G * dt; p.pos.y = Math.max(this.benchY, p.pos.y + p.vy * dt); if (p.pos.y <= this.benchY) p.vy = 0; }
  }

  // ---- pouring: a tipped vessel pours over its lip once the surface is above it
  private pour(dt: number) {
    for (const p of this.props.values()) {
      if (!p.vessel || !p.visible || p.tilt < 0.15 || p.vessel.ml <= 0 || p.vessel.filter) continue;
      const rate = this.bench.pourRate(p.vessel, p.tilt); if (rate <= 0.01) continue;
      const lip = this.lipWorld(p), over = Math.max(0, p.shape!.level(p.vessel.ml, p.tilt) - p.shape!.lipHeight(p.tilt));
      const vh = 0.1 + 0.9 * Math.sqrt(over * 2 * G), vel = new THREE.Vector3(-vh, 0, 0);
      const hit = this.trace(lip, vel, p.id);
      const to = hit.target === 'bench' ? null : this.props.get(hit.target)!.vessel!;
      const moved = this.bench.transfer(p.vessel, to, rate * dt);
      if (moved > 0) this.streams.push({ kind: 'pour', from: p.id, origin: lip, vel, flow: rate, landing: hit.landing, target: hit.target });
      if (to && p.kind === 'bottle' && hit.target === 'genflask' && moved > 0) this.once('vinegar');
    }
  }
  /** The filter paper in the funnel: slow clear drips into the flask below. */
  private drip(dt: number) {
    const f = this.props.get('funnel'); if (!f?.vessel || !f.vessel.filter || !f.placed || !f.visible) return;
    const rate = this.bench.dripRate(f.vessel); if (rate <= 0) return;
    const flask = this.props.get('flask')!, moved = this.bench.transfer(f.vessel, flask.vessel!, rate * dt);
    const origin = new THREE.Vector3(f.pos.x, f.pos.y - 0.004, f.pos.z);
    if (moved > 0) this.streams.push({ kind: 'drip', from: 'funnel', origin, vel: new THREE.Vector3(0, -0.15, 0), flow: Math.min(8, rate), landing: new THREE.Vector3(f.pos.x, this.surfaceY(flask), f.pos.z), target: 'flask' });
    const lm = flask.vessel!; if (lm.ml >= 30 && lm.contents.props.lime > 0.5 && lm.contents.props.cloud < 0.05) this.once('filtered');
  }
  private rodInBeaker(rod: Prop) { const b = this.props.get('beaker'); if (!b?.visible) return false; const m = this.mouthWorld(b); return Math.hypot(rod.pos.x - b.pos.x, rod.pos.z - b.pos.z) < b.shape!.mouthR && rod.pos.y < m.y + 0.06; }
  private tools(dt: number) {
    const jar = this.props.get('jar'), beaker = this.props.get('beaker'), sp = this.props.get('spatula'), rod = this.props.get('rod');
    if (sp?.visible && jar?.visible && beaker?.visible && sp.heldBy) {
      const jm = this.mouthWorld(jar), bm = this.mouthWorld(beaker);
      if (!sp.loaded && Math.hypot(sp.pos.x - jm.x, sp.pos.z - jm.z) < jar.shape!.mouthR && Math.abs(sp.pos.y - jm.y) < 0.06) { sp.loaded = true; this.once('powder_loaded'); }
      if (sp.loaded && Math.hypot(sp.pos.x - bm.x, sp.pos.z - bm.z) < beaker.shape!.mouthR + 0.012 && sp.pos.y > bm.y - 0.02 && sp.pos.y < bm.y + 0.09) {
        sp.dwell = (sp.dwell ?? 0) + dt;
        if (sp.tilt > 0.5 || sp.dwell > 0.9) { sp.loaded = false; sp.dwell = 0; const c = beaker.vessel!.contents; beaker.vessel!.contents = { ...c, solidG: c.solidG + 0.5, props: { ...c.props, lime: 1, cloud: Math.max(c.props.cloud, 0.12) } }; this.once('powder_added'); }
      } else sp.dwell = 0;
    }
    if (rod?.visible && beaker?.visible && rod.heldBy && this.stirNow && this.rodInBeaker(rod) && beaker.vessel!.contents.solidG > 0) {
      this.stirT += dt;
      const c = beaker.vessel!.contents; beaker.vessel!.contents = { ...c, props: { ...c.props, cloud: Math.min(1, 0.12 + (this.stirT / 3) * 0.88) * Math.min(1, c.solidG / 0.3) } };
      if (this.stirT >= 2.5) this.once('stirred');
    }
    if (this.paperOn) this.paperFold = Math.min(1, this.paperFold + dt / 1.2);
  }
  /** The stirring state, for the scene's swirl. */
  get stirringNow() { return this.stirNow && !!this.props.get('rod')?.heldBy; }
}
