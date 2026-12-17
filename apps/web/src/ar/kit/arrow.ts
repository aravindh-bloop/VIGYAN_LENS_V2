// A vector arrow: a thin shaft and a cone head, drawn from `from` to `to`. Nothing is allocated when it moves.
import * as THREE from 'three';
import { neon } from './theme';

const UP = new THREE.Vector3(0, 1, 0);
const d = new THREE.Vector3(), q = new THREE.Quaternion();

export class VectorArrow {
  readonly group = new THREE.Group();
  private shaft: THREE.Mesh; private head: THREE.Mesh;
  constructor(color: string, private thick = 0.035) {
    const mat = neon(color);
    this.shaft = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1), mat);
    this.head = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 12, 1), mat);
    this.group.add(this.shaft, this.head);
  }
  /** Points from `from` to `to`. */
  set(from: THREE.Vector3, to: THREE.Vector3) {
    d.subVectors(to, from);
    const len = d.length();
    this.group.visible = len > 1e-4;
    if (!this.group.visible) return;
    d.divideScalar(len);
    q.setFromUnitVectors(UP, d);
    const hl = Math.min(len * 0.35, this.thick * 7), sl = len - hl;
    this.shaft.scale.set(this.thick, sl, this.thick); this.shaft.position.copy(from).addScaledVector(d, sl / 2); this.shaft.quaternion.copy(q);
    this.head.scale.set(this.thick * 2.6, hl, this.thick * 2.6); this.head.position.copy(from).addScaledVector(d, sl + hl / 2); this.head.quaternion.copy(q);
  }
  setColor(c: string) { (this.shaft.material as THREE.MeshBasicMaterial).color.set(c); }
}
