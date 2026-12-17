// Decides when the hand mode is too slow for this phone (then: touch + gyro mode), and when the scene should draw less.
// Hand: the average inference time over the last 30 frames above 40 ms, or the model failing to load. Scene: the 95th
// percentile of the last 120 frame times above 33 ms steps the quality level down (3 → 0), never back up in one session.
export const HAND_BUDGET_MS = 40, FRAME_BUDGET_MS = 33;
export class HandGovernor {
  private ms: number[] = []; failed = false;
  get tooSlow() { return this.failed || (this.ms.length >= 30 && this.ms.reduce((a, b) => a + b, 0) / this.ms.length > HAND_BUDGET_MS); }
  get average() { return this.ms.length ? this.ms.reduce((a, b) => a + b, 0) / this.ms.length : 0; }
  inference(ms: number) { this.ms.push(ms); if (this.ms.length > 30) this.ms.shift(); }
  fail() { this.failed = true; }
}
export class QualityGovernor {
  level = 3; private f: number[] = []; private since = 0;
  /** Feed one frame time (ms); returns true when the level just dropped. */
  frame(ms: number): boolean {
    this.f.push(ms); if (this.f.length > 120) this.f.shift();
    this.since++;
    if (this.level > 0 && this.f.length >= 60 && this.since >= 60 && this.p95() > FRAME_BUDGET_MS) { this.level--; this.since = 0; this.f = []; return true; }
    return false;
  }
  p95() { const s = [...this.f].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(0.95 * s.length))]! : 0; }
}
/** Particle and molecule counts for a quality level. */
export const budget = (level: number) => ({ droplets: [90, 160, 240, 300][level]!, bubbles: [30, 60, 90, 120][level]!, cloud: [350, 700, 1100, 1500][level]!, molecules: [50, 80, 120, 150][level]!, fresnel: level >= 2 });
