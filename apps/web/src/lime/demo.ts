// Demo hands: a scripted "student" that uses the same pointer interface as a real hand or finger, so the demo shows the
// real rules working (grab, carry, pour, stir, snap), not a recording. Each phase has a script: a list of steps run in
// order; a step returns true when it is done. Used for the demo mode, the "do it for me" fallback and the headless checks.
import * as THREE from 'three';
import { VesselShape } from './liquids';
import type { World, Pointer, Phase, Prop } from './world';
import { turn } from './world';

export type Driver = (t: number, w: World) => Pointer | null;
type Ctx = { w: World; dt: number; t: number; ptr: Pointer; local: number };
type Step = (c: Ctx) => boolean;

const SPEED = 0.55; // m/s: a calm hand
const moveTo = (c: Ctx, target: THREE.Vector3, speed = SPEED) => { const d = target.clone().sub(c.ptr.p), len = d.length(), s = speed * c.dt; if (len <= s) { c.ptr.p.copy(target); return true; } c.ptr.p.addScaledVector(d, s / len); return false; };
const wait = (secs: number): Step => (c) => c.local >= secs;
const grip = (on: boolean): Step => (c) => { c.ptr.grip = on; if (!on) c.ptr.roll = 0; return c.local > 0.12; };
const go = (f: (w: World) => THREE.Vector3, speed?: number): Step => (c) => moveTo(c, f(c.w), speed);
const roll = (to: number, secs: number): Step => { let from = 0; return (c) => { if (c.local === 0 || c.local < c.dt * 1.5) from = c.ptr.roll; const k = Math.min(1, c.local / secs); c.ptr.roll = from + (to - from) * k; return k >= 1; }; };
const grabPoint = (w: World, id: string) => { const p = w.get(id)!; return new THREE.Vector3(p.pos.x, p.pos.y + p.centreY, p.pos.z); };
const lift = (y = 0.2): Step => (c) => moveTo(c, c.ptr.p.clone().setY(c.w.benchY + y));

/** Where to hold `from` (its base point) so that a stream poured while tipping toward `tilt` falls into `to`'s mouth: checked at
 *  several tilts on the way (the vessel starts to pour before it is fully tipped), choosing the spot that hits most often. */
export function pourSpot(w: World, from: Prop, to: Prop, tilt: number, above = 0.07): THREE.Vector3 {
  const m = w.mouthWorld(to), sh = from.shape!, ml = Math.max(from.vessel!.ml, 20), tilts = [0.82, 0.9, 1].map((k) => tilt * k);
  const y = m.y + above - turn(-from.lip!.r, from.lip!.y, tilt).y;
  let best = new THREE.Vector3(m.x + 0.08, y, m.z), score = -Infinity;
  for (let x = m.x - 0.05; x <= m.x + 0.25; x += 0.003) {
    let hits = 0, dist = 0;
    for (const t of tilts) {
      const over = Math.max(0.004, sh.level(ml, t) - sh.lipHeight(t)), vh = 0.1 + 0.9 * Math.sqrt(over * 2 * 9.8);
      const lip = new THREE.Vector3(x, y, m.z).add(turn(-from.lip!.r, from.lip!.y, t)), hit = w.trace(lip, new THREE.Vector3(-vh, 0, 0), from.id);
      if (hit.target === to.id) { hits++; dist += Math.hypot(hit.landing.x - m.x, hit.landing.z - m.z); }
    }
    const sc = hits * 1 - dist * 4; if (hits > 0 && sc > score) { score = sc; best = new THREE.Vector3(x, y, m.z); }
  }
  return best;
}
/** Carry a held vessel above a target, tip it, and keep pouring until it is nearly empty (or time is up), then straighten. */
function pourSteps(fromId: string, toId: string, tilt = 1.55): Step[] {
  let spot = new THREE.Vector3(), off = new THREE.Vector3();
  return [
    (c) => { const from = c.w.get(fromId)!; off.copy(from.off); spot = pourSpot(c.w, from, c.w.get(toId)!, tilt).sub(off); return true; },
    (c) => moveTo(c, spot.clone().setY(Math.max(c.ptr.p.y, spot.y))),
    (c) => moveTo(c, spot),
    roll(tilt / 1.2 + 0.12, 2.0),
    (c) => { const from = c.w.get(fromId)!; return from.vessel!.ml < 2 || c.local > 16; },
    roll(0, 0.8),
  ];
}

export function makeDemo(phase: Phase): Driver {
  const steps: Step[] = [];
  const grabTool = (id: string): Step[] => [go((w) => grabPoint(w, id).add(new THREE.Vector3(0, 0.0, 0.02))), go((w) => grabPoint(w, id)), grip(true)];
  if (phase === 'prepare') {
    steps.push(...grabTool('spatula'), lift(), go((w) => { const j = w.get('jar')!, m = w.mouthWorld(j); return new THREE.Vector3(m.x, m.y + 0.01, m.z); }), wait(0.5),
      go((w) => { const b = w.get('beaker')!, m = w.mouthWorld(b); return new THREE.Vector3(m.x, m.y + 0.03, m.z); }), (c) => c.w.get('spatula')!.loaded === false && c.local > 0.3, go((w) => new THREE.Vector3(0.2, w.benchY + 0.05, 0.12)), grip(false), wait(0.4));
    steps.push(...grabTool('rod'), go((w) => { const b = w.get('beaker')!, m = w.mouthWorld(b); return new THREE.Vector3(m.x, m.y - 0.02, m.z); }));
    steps.push((c) => { const b = c.w.get('beaker')!, m = c.w.mouthWorld(b), a = c.local * 8; c.ptr.p.set(m.x + 0.012 * Math.cos(a), m.y - 0.02, m.z + 0.012 * Math.sin(a)); return c.local > 4.5; });
    steps.push(go((w) => new THREE.Vector3(0.1, w.benchY + 0.12, 0.14)), grip(false), wait(0.3));
    steps.push(...grabTool('funnel'), go((w) => { const m = w.mouthWorld(w.get('flask')!); return new THREE.Vector3(m.x, m.y + 0.03, m.z); }), grip(false), wait(0.5));
    steps.push(...grabTool('beaker'), ...pourSteps('beaker', 'funnel'), grip(false));
  } else if (phase === 'setup') {
    steps.push(...grabTool('tube'), go((w) => { const h = w.rackHole(1); return new THREE.Vector3(h.x, w.tubeSeatY() + 0.05, h.z); }), grip(false), wait(0.4));
    steps.push(...grabTool('straw'), go((w) => { const t = w.get('tube')!; return new THREE.Vector3(t.pos.x, t.pos.y + 0.12, t.pos.z); }), grip(false));
  } else if (phase === 'control') {
    steps.push(...grabTool('bottle'), ...pourSteps('bottle', 'genflask', 1.9), grip(false));
  }
  steps.push(wait(0.2));
  let i = 0, at = 0, last = -1; const ptr: Pointer = { id: 'demo', p: new THREE.Vector3(0.0, 0.3, 0.2), grip: false, roll: 0, seen: true };
  return (t, w) => {
    if (last < 0 || t < last) { i = 0; at = t; ptr.p.set(0, w.benchY + 0.25, 0.2); ptr.grip = false; ptr.roll = 0; }
    const dt = last < 0 ? 0.033 : Math.min(0.1, t - last); last = t;
    if (i >= steps.length) return ptr;
    const c: Ctx = { w, dt, t, ptr, local: t - at };
    const done = steps[i]!(c);
    if (done) { i++; at = t; }
    return ptr;
  };
}
