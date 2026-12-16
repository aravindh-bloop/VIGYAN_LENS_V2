// A small 2D pendulum simulator for the concept explorer, drawn cartoon-style on a canvas: one or more pendulums from
// pivots along the top, each a real simulation (θ'' = −(g/L) sin θ), with an optional drag on any bob to pull it and
// let go. Light enough to run several at once on any phone.

export type SimPendulum = {
  lengthM: number;
  g: number;
  massKg: number;
  color: string;
  label?: string;
  theta: number;
  omega: number;
  /** damping per second (air), 0 = none */
  damping?: number;
  ghost?: boolean;
};

const INK = '#1e2a3a';

export class PendulumSim {
  pends: SimPendulum[] = [];
  private raf = 0;
  private last = 0;
  private drag: { i: number; id: number } | null = null;
  /** metres shown from the pivot line to the bottom of the canvas */
  viewM = 1.2;
  showArc = true;
  showLabels = true;
  /** called every frame with the pendulums, after the physics step */
  onFrame?: (p: SimPendulum[]) => void;
  private ctx: CanvasRenderingContext2D;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.moveP);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.up);
    this.last = performance.now();
    const loop = (t: number) => { this.tick(t); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }

  private geom() {
    const dpr = Math.min(2, devicePixelRatio), w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (this.canvas.width !== Math.round(w * dpr)) { this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr); }
    const n = Math.max(1, this.pends.length);
    const top = 34, scale = (h - top - 30) / this.viewM;
    return { dpr, w, h, top, scale, x: (i: number) => (w * (i + 0.5)) / n };
  }
  private bobPos(i: number) {
    const g = this.geom(), p = this.pends[i]!;
    const L = Math.min(p.lengthM, this.viewM) * g.scale;
    return { px: g.x(i), py: g.top, bx: g.x(i) + Math.sin(p.theta) * L, by: g.top + Math.cos(p.theta) * L, r: 10 + 9 * Math.cbrt(p.massKg / 0.2) };
  }

  private down = (e: PointerEvent) => {
    const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = -1, bd = 1e9;
    this.pends.forEach((_, i) => { const b = this.bobPos(i); const d = Math.hypot(b.bx - x, b.by - y); if (d < bd) { bd = d; best = i; } });
    if (best >= 0 && bd < 60) { this.drag = { i: best, id: e.pointerId }; this.canvas.setPointerCapture(e.pointerId); this.moveP(e); }
  };
  private moveP = (e: PointerEvent) => {
    if (!this.drag || this.drag.id !== e.pointerId) return;
    const r = this.canvas.getBoundingClientRect(), b = this.bobPos(this.drag.i);
    const th = Math.max(-1.3, Math.min(1.3, Math.atan2(e.clientX - r.left - b.px, e.clientY - r.top - b.py)));
    // pulling one pulls them all, so they start together and can be compared
    for (const p of this.pends) { p.theta = th; p.omega = 0; }
  };
  private up = (e: PointerEvent) => { if (this.drag?.id === e.pointerId) this.drag = null; };
  get dragging() { return !!this.drag; }

  /** Pull every pendulum to an angle (degrees) and let go together. */
  release(deg: number) { for (const p of this.pends) { p.theta = (deg * Math.PI) / 180; p.omega = 0; } }

  private tick(t: number) {
    const dt = Math.min(0.05, (t - this.last) / 1000); this.last = t;
    if (!this.drag) {
      for (let k = 0; k < 8; k++) for (const p of this.pends) {
        const h = dt / 8;
        p.omega += (-(p.g / p.lengthM) * Math.sin(p.theta) - (p.damping ?? 0) * p.omega) * h;
        p.theta += p.omega * h;
      }
    }
    this.onFrame?.(this.pends);
    this.draw();
  }

  private draw() {
    const g = this.geom(), c = this.ctx;
    c.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
    c.clearRect(0, 0, g.w, g.h);
    // the beam they hang from
    c.fillStyle = '#e08e45'; c.strokeStyle = INK; c.lineWidth = 3;
    c.beginPath(); c.roundRect(10, g.top - 14, g.w - 20, 12, 6); c.fill(); c.stroke();
    this.pends.forEach((p, i) => {
      const b = this.bobPos(i);
      c.globalAlpha = p.ghost ? 0.5 : 1;
      if (this.showArc) {
        const L = Math.hypot(b.bx - b.px, b.by - b.py), amp = Math.max(Math.abs(p.theta), 0.15);
        c.setLineDash([5, 6]); c.strokeStyle = 'rgba(30,42,58,0.35)'; c.lineWidth = 2;
        c.beginPath(); c.arc(b.px, b.py, L, Math.PI / 2 - amp, Math.PI / 2 + amp); c.stroke(); c.setLineDash([]);
      }
      // string: ink under white
      c.lineCap = 'round';
      c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(b.px, b.py); c.lineTo(b.bx, b.by); c.stroke();
      c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(b.px, b.py); c.lineTo(b.bx, b.by); c.stroke();
      // pivot
      c.fillStyle = '#ffcc33'; c.lineWidth = 3; c.strokeStyle = INK; c.beginPath(); c.arc(b.px, b.py, 6, 0, Math.PI * 2); c.fill(); c.stroke();
      // bob with a shine
      c.fillStyle = p.color; c.beginPath(); c.arc(b.bx, b.by, b.r, 0, Math.PI * 2); c.fill(); c.lineWidth = 3.5; c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(b.bx - b.r * 0.35, b.by - b.r * 0.35, b.r * 0.28, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
      if (this.showLabels && p.label) {
        c.font = '600 13px Fredoka, system-ui'; c.textAlign = 'center';
        const tw = c.measureText(p.label).width + 14, ly = Math.min(g.h - 14, b.by + b.r + 18);
        c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.roundRect(b.bx - tw / 2, ly - 12, tw, 22, 8); c.fill(); c.stroke();
        c.fillStyle = INK; c.fillText(p.label, b.bx, ly + 4);
      }
    });
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('pointerdown', this.down);
    this.canvas.removeEventListener('pointermove', this.moveP);
    this.canvas.removeEventListener('pointerup', this.up);
    this.canvas.removeEventListener('pointercancel', this.up);
  }
}

/** The period of a pendulum, with the large-swing correction (θ0 in radians). */
export function periodOf(lengthM: number, g: number, theta0 = 0) {
  const t0 = 2 * Math.PI * Math.sqrt(lengthM / g);
  return t0 * (1 + theta0 ** 2 / 16 + (11 * theta0 ** 4) / 3072);
}
