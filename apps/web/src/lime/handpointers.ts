// Turns tracked hands into the world's pointers: where the hand is on the bench (from the palm and the hand's size, so
// pushing the hand toward the camera brings it nearer), whether it is gripping (a pinch), and how far the wrist has rolled
// since the grab. Left and right hands are both supported; each keeps its own smoothing.
import * as THREE from 'three';
import { DepthTracker, Smoother2, gripPoint, palmCentre, handSize, pinchState, relativeRoll, rollAngle, sideOf, type LM, type Side } from './hand';
import type { Pointer } from './world';
import type { RawHand } from './handtracker';

export type Skeleton = { id: string; side: Side; pts: { x: number; y: number }[]; grip: boolean };
/** Image fractions → pixels of the element the video covers (object-fit: cover), as the camera view shows them. */
export type ToScreen = (x: number, y: number) => { x: number; y: number };
/** A pixel and a depth factor → a point on the bench. */
export type ToBench = (px: number, py: number, depth: number) => THREE.Vector3;

const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
export const BONE_PAIRS = BONES as [number, number][];

type Per = { smooth: Smoother2; depth: DepthTracker; grip: boolean; angle0: number; seenAt: number; last: Pointer };
export class HandPointers {
  private per = new Map<string, Per>();
  constructor(private rear = true) {}
  reset() { this.per.clear(); }
  /** `t` in seconds. Returns a pointer for every hand seen now, plus the ones just lost (seen: false) so the world can freeze. */
  update(hands: RawHand[], t: number, toScreen: ToScreen, toBench: ToBench): { pointers: Pointer[]; skeletons: Skeleton[] } {
    const pointers: Pointer[] = [], skeletons: Skeleton[] = [], seen = new Set<string>();
    // identify: by the label; if both say the same, the leftmost on the screen is 'left'
    const sorted = [...hands].sort((a, b) => palmCentre(a.lm).x - palmCentre(b.lm).x);
    const sides: Side[] = hands.length === 2 && sorted[0]!.label === sorted[1]!.label ? ['left', 'right'] : sorted.map((h) => (h.label ? sideOf(h.label, this.rear) : 'right'));
    sorted.forEach((h, i) => {
      const id = `hand-${sides[i]}`; seen.add(id);
      let s = this.per.get(id); if (!s) { s = { smooth: new Smoother2(), depth: new DepthTracker(), grip: false, angle0: 0, seenAt: t, last: { id, p: new THREE.Vector3(), grip: false, roll: 0, seen: false } }; this.per.set(id, s); }
      const wasGrip = s.grip; s.grip = pinchState(h.lm, s.grip);
      if (s.grip && !wasGrip) s.angle0 = rollAngle(h.lm);
      const gp = gripPoint(h.lm, s.grip), pc = palmCentre(h.lm);
      // the point a held thing sits at: between the thumb and finger while pinching, else the palm
      const a = s.grip ? gp : pc, sm = s.smooth.filter(toScreen(a.x, a.y), t), depth = s.depth.update(handSize(h.lm), t);
      const roll = s.grip ? relativeRoll(h.lm, s.angle0) : 0;
      s.last = { id, p: toBench(sm.x, sm.y, depth), grip: s.grip, roll, seen: true }; s.seenAt = t;
      pointers.push(s.last);
      skeletons.push({ id, side: sides[i]!, pts: h.lm.map((q) => toScreen(q.x, q.y)), grip: s.grip });
    });
    for (const [id, s] of this.per) if (!seen.has(id)) { s.grip = false; pointers.push({ ...s.last, seen: false, grip: s.last.grip }); if (t - s.seenAt > 5) this.per.delete(id); }
    return { pointers, skeletons };
  }
}
export type { LM };
