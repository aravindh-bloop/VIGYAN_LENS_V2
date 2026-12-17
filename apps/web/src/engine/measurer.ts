// The common part of every measurement module: the state, who is watching it, the sensor listeners to let go of, and a
// throttled "something changed" so a 50 Hz sensor does not cause 50 renders a second.
import type { MeasureState, Measurer } from './module';

export abstract class BaseMeasurer implements Measurer {
  state: MeasureState = { status: 'idle', live: {}, trials: [] };
  private subs = new Set<(s: MeasureState) => void>();
  private offs: (() => void)[] = [];
  private lastEmit = 0;
  private timer = 0;

  subscribe(fn: (s: MeasureState) => void) { this.subs.add(fn); return () => { this.subs.delete(fn); }; }
  /** Listen to a sensor; it is let go of in stop(). */
  protected hold(off: () => void) { this.offs.push(off); }
  /** Change the status or other structure: tell everyone now. */
  protected set(patch: Partial<MeasureState>) { this.state = { ...this.state, ...patch }; this.emit(true); }
  /** Fast changes to `live` / `trace` made in place: tell everyone at most ~15 times a second. */
  protected touch() {
    const now = performance.now();
    if (now - this.lastEmit >= 66) this.emit(true);
    else if (!this.timer) this.timer = window.setTimeout(() => this.emit(true), 66 - (now - this.lastEmit));
  }
  private emit(_now: boolean) {
    clearTimeout(this.timer); this.timer = 0; this.lastEmit = performance.now();
    const copy: MeasureState = { ...this.state, live: { ...this.state.live } };
    for (const f of this.subs) f(copy);
  }
  protected releaseSensors() { this.offs.splice(0).forEach((f) => f()); }
  /** Subclasses finish their trial here (called by stop() after the sensors are released). */
  protected finish(): void {}
  abstract start(): Promise<void>;
  poke?(kind: string, value?: number): void;
  stop() {
    const was = this.state.status;
    this.releaseSensors();
    if (was === 'running' || was === 'calibrating') this.finish();
    else if (was === 'idle') return;
  }
}
