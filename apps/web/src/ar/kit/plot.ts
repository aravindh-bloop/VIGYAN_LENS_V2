// The live graph plotter: a 2D plot drawn on a canvas and shown as a texture on a plane in the scene. It redraws only
// when data changes (and at most ~12 times a second), so a graph costs nothing while it is idle.
import * as THREE from 'three';
import { GRID, INK, NEON } from './theme';

export type Series = { points: { x: number; y: number }[]; color: string; dots?: boolean; line?: boolean; label?: string };
type Opts = { w: number; h: number; xLabel: string; yLabel: string; xMin?: number; xMax: number; yMin?: number; yMax: number; px?: number };

export class LivePlot {
  readonly mesh: THREE.Mesh;
  private canvas = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private series = new Map<string, Series>();
  private last = 0; private pending = false;
  private o: Required<Opts>;
  constructor(o: Opts) {
    this.o = { xMin: 0, yMin: 0, px: 256, ...o };
    this.canvas.width = this.o.px; this.canvas.height = Math.round(this.o.px * (o.h / o.w));
    this.g = this.canvas.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true }));
    this.draw();
  }
  setRange(r: Partial<Pick<Opts, 'xMin' | 'xMax' | 'yMin' | 'yMax'>>) { Object.assign(this.o, r); this.pending = true; }
  setSeries(id: string, s: Series) { this.series.set(id, s); this.pending = true; }
  clear() { this.series.clear(); this.pending = true; }
  /** Call every frame: redraws when something changed. Returns true if it did (the scene should render). */
  tick(now: number): boolean {
    if (!this.pending || now - this.last < 80) return false;
    this.last = now; this.pending = false; this.draw();
    return true;
  }
  private draw() {
    const { g, canvas: c, o } = this;
    const W = c.width, H = c.height, L = 34, B = 24, T = 8, R = 8;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(10,18,34,0.78)'; g.fillRect(0, 0, W, H);
    g.strokeStyle = GRID; g.lineWidth = 1;
    const sx = (x: number) => L + ((x - o.xMin) / (o.xMax - o.xMin)) * (W - L - R), sy = (y: number) => H - B - ((y - o.yMin) / (o.yMax - o.yMin)) * (H - B - T);
    g.font = '10px system-ui, sans-serif'; g.fillStyle = INK; g.textAlign = 'center';
    for (let i = 0; i <= 4; i++) {
      const x = o.xMin + ((o.xMax - o.xMin) * i) / 4, y = o.yMin + ((o.yMax - o.yMin) * i) / 4;
      g.beginPath(); g.moveTo(sx(x), T); g.lineTo(sx(x), H - B); g.moveTo(L, sy(y)); g.lineTo(W - R, sy(y)); g.stroke();
      g.fillText(fmt(x), sx(x), H - B + 11); g.textAlign = 'right'; g.fillText(fmt(y), L - 3, sy(y) + 3); g.textAlign = 'center';
    }
    g.fillStyle = NEON.white; g.fillText(o.xLabel, (L + W - R) / 2, H - 3);
    g.save(); g.translate(9, (T + H - B) / 2); g.rotate(-Math.PI / 2); g.fillText(o.yLabel, 0, 0); g.restore();
    g.save(); g.beginPath(); g.rect(L, T, W - L - R, H - B - T); g.clip();
    for (const s of this.series.values()) {
      g.strokeStyle = g.fillStyle = s.color; g.lineWidth = 2;
      if (s.line !== false && s.points.length > 1) { g.beginPath(); s.points.forEach((p, i) => (i ? g.lineTo(sx(p.x), sy(p.y)) : g.moveTo(sx(p.x), sy(p.y)))); g.stroke(); }
      if (s.dots) for (const p of s.points) { g.beginPath(); g.arc(sx(p.x), sy(p.y), 3.2, 0, 7); g.fill(); }
    }
    g.restore();
    this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); (this.mesh.geometry as THREE.BufferGeometry).dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
const fmt = (v: number) => (Math.abs(v) >= 100 || Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(Math.abs(v) < 1 ? 2 : 1));
