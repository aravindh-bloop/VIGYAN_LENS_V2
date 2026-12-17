// Hand maths for the Lime Water Lab: pure functions on MediaPipe's 21 landmarks (x, y in 0..1 of the camera image, y down;
// z is depth relative to the wrist). No browser APIs, so they are tested on synthetic landmark sequences.
export type LM = { x: number; y: number; z?: number };
export type Side = 'left' | 'right';
export const WRIST = 0, THUMB_TIP = 4, INDEX_MCP = 5, INDEX_TIP = 8, MIDDLE_MCP = 9, PINKY_MCP = 17;

const dist = (a: LM, b: LM) => Math.hypot(a.x - b.x, a.y - b.y);
export const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

/** The hand's size in the image (wrist to the middle knuckle): shrinks as the hand moves away from the camera. */
export const handSize = (lm: LM[]) => dist(lm[WRIST]!, lm[MIDDLE_MCP]!);
/** The point between the thumb and index tips while pinching, else the index tip. */
export const gripPoint = (lm: LM[], pinching: boolean) => pinching ? { x: (lm[THUMB_TIP]!.x + lm[INDEX_TIP]!.x) / 2, y: (lm[THUMB_TIP]!.y + lm[INDEX_TIP]!.y) / 2 } : { x: lm[INDEX_TIP]!.x, y: lm[INDEX_TIP]!.y };
/** The palm's centre: the mean of the wrist and the four knuckles. */
export const palmCentre = (lm: LM[]) => { const ids = [0, 5, 9, 13, 17]; return { x: ids.reduce((s, i) => s + lm[i]!.x, 0) / 5, y: ids.reduce((s, i) => s + lm[i]!.y, 0) / 5 }; };

/** The hand's roll in the image: the direction from the index knuckle to the pinky knuckle, radians. */
export const rollAngle = (lm: LM[]) => Math.atan2(lm[PINKY_MCP]!.y - lm[INDEX_MCP]!.y, lm[PINKY_MCP]!.x - lm[INDEX_MCP]!.x);
/** How far the wrist has rolled since the grab. Positive = anticlockwise on the screen (tipping a held vessel to the left),
 *  for either hand: it is a change of angle, so a left and a right hand roll the same way. */
export const relativeRoll = (lm: LM[], atGrab: number) => -wrap(rollAngle(lm) - atGrab);

/** Pinch with hysteresis: thumb-index gap as a fraction of the hand's size. */
export const PINCH_ON = 0.32, PINCH_OFF = 0.45;
export function pinchState(lm: LM[], was: boolean): boolean {
  const gap = dist(lm[THUMB_TIP]!, lm[INDEX_TIP]!) / (handSize(lm) || 0.1);
  return was ? gap < PINCH_OFF : gap < PINCH_ON;
}

// ---- One-Euro filter (Casiez et al., 2012): little lag when moving fast, little jitter when still
const alpha = (cut: number, dt: number) => { const tau = 1 / (2 * Math.PI * cut); return 1 / (1 + tau / dt); };
export class OneEuro {
  private x: number | null = null; private dx = 0; private t = 0;
  constructor(private minCut = 1.2, private beta = 0.02, private dCut = 1) {}
  reset() { this.x = null; this.dx = 0; }
  filter(v: number, t: number): number {
    if (this.x === null) { this.x = v; this.t = t; return v; }
    const dt = Math.max(1e-3, t - this.t); this.t = t;
    const rawD = (v - this.x) / dt;
    this.dx += alpha(this.dCut, dt) * (rawD - this.dx);
    const cut = this.minCut + this.beta * Math.abs(this.dx);
    this.x += alpha(cut, dt) * (v - this.x);
    return this.x;
  }
}
export class Smoother2 { private fx = new OneEuro(); private fy = new OneEuro(); filter(p: { x: number; y: number }, t: number) { return { x: this.fx.filter(p.x, t), y: this.fy.filter(p.y, t) }; } reset() { this.fx.reset(); this.fy.reset(); } }

/** How much nearer (>1) or farther (<1) the hand is than when it was first seen, from its image size; filtered, clamped. */
export class DepthTracker {
  private ref = 0; private f = new OneEuro(0.8, 0.01);
  reset() { this.ref = 0; this.f.reset(); }
  update(size: number, t: number): number { if (!this.ref) this.ref = size; return Math.min(1.8, Math.max(0.55, this.f.filter(size / this.ref, t))); }
}

// ---- stirring: a circle drawn by the fingertip
export type StirOut = { stirring: boolean; revPerSec: number; cx: number; cy: number; radius: number; angle: number };
export class StirDetector {
  private pts: { x: number; y: number; t: number }[] = [];
  constructor(private windowS = 1.2, private minTurns = 0.75, private rMin = 0.012, private rMax = 0.3) {}
  reset() { this.pts = []; }
  push(p: { x: number; y: number }, t: number): StirOut {
    this.pts.push({ ...p, t });
    while (this.pts.length && t - this.pts[0]!.t > this.windowS) this.pts.shift();
    const n = this.pts.length, none: StirOut = { stirring: false, revPerSec: 0, cx: p.x, cy: p.y, radius: 0, angle: 0 };
    if (n < 8) return none;
    const cx = this.pts.reduce((s, q) => s + q.x, 0) / n, cy = this.pts.reduce((s, q) => s + q.y, 0) / n;
    let wind = 0, r = 0, prev = Math.atan2(this.pts[0]!.y - cy, this.pts[0]!.x - cx);
    for (const q of this.pts) { const a = Math.atan2(q.y - cy, q.x - cx); wind += wrap(a - prev); prev = a; r += Math.hypot(q.x - cx, q.y - cy); }
    r /= n;
    const span = this.pts[n - 1]!.t - this.pts[0]!.t;
    // a circle: it winds one way by most of a turn, at a radius that is neither a tremble nor a wave
    const stirring = Math.abs(wind) >= this.minTurns * 2 * Math.PI && r >= this.rMin && r <= this.rMax && span > 0.4;
    return { stirring, revPerSec: stirring ? Math.abs(wind) / (2 * Math.PI) / span : 0, cx, cy, radius: r, angle: prev };
  }
}

// ---- holding: lose the hand and the vessel freezes upright (never spills)
export type HoldState = 'free' | 'held' | 'frozen';
export class HandHold {
  state: HoldState = 'free'; private lastSeen = 0; private grabbedAt = 0;
  constructor(private lostMs = 300) {}
  /** Feed every frame: whether the hand is seen and pinching/gripping. Returns the state. */
  update(tMs: number, seen: boolean, gripping: boolean): HoldState {
    if (seen) this.lastSeen = tMs;
    if (this.state === 'free') { if (seen && gripping) { this.state = 'held'; this.grabbedAt = tMs; } }
    else if (this.state === 'held') {
      if (!seen && tMs - this.lastSeen > this.lostMs) this.state = 'frozen';
      else if (seen && !gripping) this.state = 'free';
    } else if (this.state === 'frozen') { if (seen && gripping) this.state = 'held'; else if (seen && !gripping) this.state = 'free'; }
    return this.state;
  }
  release() { this.state = 'free'; }
  get heldMs() { return this.state === 'held' ? this.lastSeen - this.grabbedAt : 0; }
}

/** Which side of the screen a hand is on, from MediaPipe's label. The rear camera is not mirrored, MediaPipe's labels assume a mirrored (selfie) image, so they swap. */
export const sideOf = (label: string, rearCamera = true): Side => ((label.toLowerCase() === 'left') !== rearCamera ? 'left' : 'right');
