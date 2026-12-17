// Clean text labels for the AR scenes: ordinary DOM text, positioned from a 3D point. They are repositioned only when
// the scene draws, and only touch the DOM when the text or the place really changed.
import * as THREE from 'three';

type L = { el: HTMLDivElement; pos: THREE.Vector3; text: string; x: number; y: number; show: boolean };

export class Labels {
  private layer = document.createElement('div');
  private items = new Map<string, L>();
  private w = 1; private h = 1;
  private tmp = new THREE.Vector3();
  constructor(parent: HTMLElement) { this.layer.className = 'ar-labels'; parent.appendChild(this.layer); }
  resize(w: number, h: number) { this.w = w; this.h = h; for (const l of this.items.values()) l.x = NaN; }
  /** Create or update a label at a world position. `cls` picks the colour class (e.g. "cyan"). */
  set(id: string, text: string, at: THREE.Vector3 | { x: number; y: number; z: number }, cls = '') {
    let l = this.items.get(id);
    if (!l) {
      const el = document.createElement('div'); el.className = `ar-label ${cls}`; this.layer.appendChild(el);
      l = { el, pos: new THREE.Vector3(), text: '', x: NaN, y: NaN, show: true }; this.items.set(id, l);
    }
    l.pos.set(at.x, at.y, at.z);
    if (l.text !== text) { l.text = text; l.el.textContent = text; }
    if (!l.show) { l.show = true; l.el.style.display = ''; }
  }
  hide(id: string) { const l = this.items.get(id); if (l?.show) { l.show = false; l.el.style.display = 'none'; } }
  hideAll() { for (const id of this.items.keys()) this.hide(id); }
  /** Move the labels to where their points are on the screen now. */
  flush(camera: THREE.Camera) {
    for (const l of this.items.values()) {
      if (!l.show) continue;
      this.tmp.copy(l.pos).project(camera);
      const x = Math.round((this.tmp.x * 0.5 + 0.5) * this.w), y = Math.round((-this.tmp.y * 0.5 + 0.5) * this.h);
      if (x !== l.x || y !== l.y) { l.x = x; l.y = y; l.el.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px)`; }
    }
  }
  dispose() { this.layer.remove(); this.items.clear(); }
}
