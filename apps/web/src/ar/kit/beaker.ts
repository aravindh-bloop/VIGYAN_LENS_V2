// A beaker with a liquid whose level and colour can change: a glass tube drawn as glowing rim lines, and a cylinder of
// liquid scaled in height. Two meshes, no per-frame allocation.
import * as THREE from 'three';
import { lineMat } from './theme';

export class Beaker {
  readonly group = new THREE.Group();
  private liquid: THREE.Mesh; private surface: THREE.Mesh;
  private level = 0.5; private target = 0.5;
  constructor(readonly radius = 0.8, readonly height = 1.8) {
    const glass = new THREE.CylinderGeometry(radius, radius * 0.92, height, 32, 1, true);
    const rim = new THREE.LineSegments(new THREE.EdgesGeometry(glass, 1), lineMat('#9fe9ff', 0.55));
    const body = new THREE.Mesh(glass, new THREE.MeshBasicMaterial({ color: '#9fe9ff', transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }));
    this.liquid = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.97, radius * 0.9, 1, 32), new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.72 }));
    this.surface = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.97, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.25, side: THREE.DoubleSide }));
    this.surface.rotation.x = -Math.PI / 2;
    this.group.add(body, rim, this.liquid, this.surface);
    this.apply();
  }
  setColor(hex: string) { (this.liquid.material as THREE.MeshBasicMaterial).color.set(hex); }
  setLevel(f: number) { this.target = Math.min(1, Math.max(0, f)); }
  /** Eases the liquid to its target level. Returns true while it still moves. */
  step(dt: number): boolean {
    const d = this.target - this.level;
    if (Math.abs(d) < 0.002) { if (d !== 0) { this.level = this.target; this.apply(); } return false; }
    this.level += d * Math.min(1, dt * 5); this.apply();
    return true;
  }
  /** The y of the liquid surface in the group's own space. */
  get surfaceY() { return -this.height / 2 + this.level * this.height * 0.92; }
  private apply() {
    const h = Math.max(0.001, this.level * this.height * 0.92);
    this.liquid.scale.y = h; this.liquid.position.y = -this.height / 2 + h / 2;
    this.surface.position.y = -this.height / 2 + h;
  }
}
