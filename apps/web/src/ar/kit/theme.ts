// One look for every experiment: a dark scene, neon accents, a soft glow, clean labels.
import * as THREE from 'three';

export const NEON = { cyan: '#22d3ee', magenta: '#e879f9', lime: '#a3e635', amber: '#fbbf24', coral: '#fb7185', blue: '#60a5fa', white: '#e6edf7' } as const;
export const BG = '#070b14';
export const GRID = '#16233a';
export const INK = '#9fb3d1';

let glow: THREE.CanvasTexture | null = null;
/** A soft round glow (white to transparent), shared by every scene; tinted by the material colour. */
export function glowTexture(): THREE.CanvasTexture {
  if (glow) return glow;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  glow = new THREE.CanvasTexture(c);
  return glow;
}
/** A glowing dot: an additive sprite. */
export function glowDot(color: string, size: number): THREE.Sprite {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(size);
  return s;
}
/** A flat neon material (no lights needed: cheap on the GPU). */
export const neon = (color: string, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, ...o });
export const lineMat = (color: string, opacity = 1) => new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

/** Free everything under an object. The shared glow texture is released with `releaseShared`. */
export function disposeTree(o: THREE.Object3D) {
  o.traverse((n: any) => {
    n.geometry?.dispose?.();
    const m = n.material;
    if (Array.isArray(m)) m.forEach((x) => x.dispose()); else m?.dispose?.();
  });
}
export function releaseShared() { glow?.dispose(); glow = null; }
