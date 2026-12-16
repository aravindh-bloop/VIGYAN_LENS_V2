// The app's one AudioContext. Browsers only allow sound after the person has touched the page, so the context is made
// on the first tap or key; anything that needs it can wait on `whenReady()`.
const EVENTS = ['pointerdown', 'keydown', 'touchend'] as const;

class Sound {
  ctx: AudioContext | null = null;
  private waiting = false;
  private onReady!: () => void;
  private readyPromise = new Promise<void>((resolve) => { this.onReady = resolve; });

  /** Resolves once the context exists. Calling it before any touch waits for the first one. */
  whenReady(): Promise<void> { this.unlock(); return this.readyPromise; }

  /** Call from a tap or key handler. Safe to repeat. Called before any touch, it arranges to run on the first one. */
  unlock(): void {
    if (!this.ctx) {
      const touched = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive;
      if (touched === false) { this.runOnFirstTouch(); return; }
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)({ latencyHint: 'interactive' });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.ctx?.resume().catch(() => {}); });
      this.onReady();
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  private runOnFirstTouch() {
    if (this.waiting) return;
    this.waiting = true;
    const go = () => { for (const e of EVENTS) window.removeEventListener(e, go, true); this.unlock(); };
    for (const e of EVENTS) window.addEventListener(e, go, true);
  }
}

export const sound = new Sound();
