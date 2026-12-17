// "Overlay AR with orientation tracking": the phone's orientation sensor keeps the virtual bench fixed in space as the phone
// turns; a tap places it about half a metre away, on a table height below the eye. It is NOT plane-tracked (no ARCore): it
// does not know where the real table is and it drifts a little over time. This module does the maths and the smoothing.
import * as THREE from 'three';

const Z = new THREE.Vector3(0, 0, 1), EUL = new THREE.Euler(), Q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
/** The camera orientation for the sensor's alpha/beta/gamma (degrees) and the screen's rotation (degrees). */
export function orientationQuat(out: THREE.Quaternion, alpha: number, beta: number, gamma: number, screen = 0): THREE.Quaternion {
  const d = Math.PI / 180;
  EUL.set(beta * d, alpha * d, -gamma * d, 'YXZ');
  out.setFromEuler(EUL).multiply(Q1).multiply(new THREE.Quaternion().setFromAxisAngle(Z, -screen * d));
  return out;
}

/** Where the bench goes when placed: `distance` away along the view, on a table `drop` metres below the eye. */
export function placeBench(forward: THREE.Vector3, distance = 0.5): { x: number; z: number; y: number; yaw: number } {
  const y = Math.min(-0.18, Math.max(-0.45, forward.y * distance));
  const flat = Math.hypot(forward.x, forward.z) || 1, h = Math.sqrt(Math.max(0.04, distance * distance - y * y));
  const fx = Math.hypot(forward.x, forward.z) < 1e-4 ? 0 : forward.x / flat, fz = Math.hypot(forward.x, forward.z) < 1e-4 ? -1 : forward.z / flat;
  return { x: fx * h, z: fz * h, y, yaw: Math.atan2(-fx, -fz) + Math.PI };
}

export class Anchor {
  readonly quat = new THREE.Quaternion(); private target = new THREE.Quaternion(); private has = false;
  /** the gamma reading (the phone's roll) in degrees, for the touch-mode tilt control */
  roll = 0;
  private on = (e: DeviceOrientationEvent) => {
    if (e.alpha == null || e.beta == null || e.gamma == null) return;
    orientationQuat(this.target, e.alpha, e.beta, e.gamma, screen.orientation?.angle ?? 0); this.has = true; this.roll = e.gamma;
  };
  start() { window.addEventListener('deviceorientation', this.on); }
  stop() { window.removeEventListener('deviceorientation', this.on); }
  get tracking() { return this.has; }
  /** Fixed orientation for tests and for devices without the sensor: looking forward and a little down. */
  setFixed(pitchDeg = -35, yawDeg = 0) { this.target.setFromEuler(new THREE.Euler(pitchDeg * Math.PI / 180, yawDeg * Math.PI / 180, 0, 'YXZ')); this.quat.copy(this.target); this.has = false; }
  /** Smooth toward the sensor (a slerp whose strength depends on dt, so it behaves the same at any frame rate). */
  update(dt: number) { if (this.has) this.quat.slerp(this.target, 1 - Math.exp(-dt * 14)); }
}

/** The average brightness of the camera picture (0..1) from an 8x8 copy, smoothed: it tints the scene to match the room. */
export class Brightness {
  private c = document.createElement('canvas'); private g: CanvasRenderingContext2D | null; value = 0.6; private t = 0;
  constructor() { this.c.width = this.c.height = 8; this.g = this.c.getContext('2d', { willReadFrequently: true }); }
  update(dt: number, video: HTMLVideoElement | null) {
    this.t += dt; if (this.t < 0.5 || !video || video.readyState < 2 || !this.g) return; this.t = 0;
    try { this.g.drawImage(video, 0, 0, 8, 8); const d = this.g.getImageData(0, 0, 8, 8).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!; this.value += (s / (64 * 255) - this.value) * 0.4; } catch { /* a frame is not ready */ }
  }
  /** a multiplier for the lights: dim rooms are not lit up to a studio's level */
  get light() { return 0.55 + 0.9 * Math.min(1, this.value * 1.4); }
}
