// Builds the lab's objects from recipes: glassware (a thick-walled lathe shell with graduation marks, and its liquid that
// stays level in the world), tools (rod, spatula with a powder pile, filter paper, stopper, tubes), the rack, the stand and
// the bench. Everything is generated geometry: no model files and no image textures.
import * as THREE from 'three';
import { Vessel, VesselShape, type VesselKind } from '../liquids';
import { glassMaterial, liquidMaterial, NEON, PROFILE_N, shadowSprite } from './materials';
import type { Recipes, V2, V3, VesselId, VesselRecipe } from './recipes';

const lathe = (pts: V2[], seg = 40) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const steel = () => new THREE.MeshStandardMaterial({ color: '#c8d4de', metalness: 0.85, roughness: 0.28 });
const matte = (c: string, rough = 0.7) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: 0.05 });

/** One piece of glassware on the bench. The group is placed (position, yaw) by the scene; `tilt` turns the vessel about z. */
export class VesselNode {
  readonly group = new THREE.Group();
  readonly tiltGroup = new THREE.Group();
  readonly shape: VesselShape; readonly vessel: Vessel;
  readonly outerR: number; readonly height: number;
  tilt = 0;
  private glass: THREE.Mesh; private liquid: THREE.Mesh; private cap: THREE.Mesh; private menisc: THREE.Mesh; private shadow: THREE.Mesh;
  private liqMat: THREE.ShaderMaterial; private capMat: THREE.ShaderMaterial; private gMat: THREE.ShaderMaterial;
  private mInv = new THREE.Matrix4();
  /** colour of the liquid (set from its contents) */
  color = new THREE.Color('#7fd8f0');

  constructor(readonly id: string, readonly kind: VesselKind, readonly recipe: VesselRecipe, fresnel = true) {
    this.shape = new VesselShape(recipe.inner, recipe.lip);
    this.vessel = new Vessel(id, kind, this.shape);
    const top = recipe.wall.reduce((m, [, y]) => Math.max(m, y), 0);
    this.height = top; this.outerR = recipe.wall.reduce((m, [r]) => Math.max(m, r), 0);
    this.gMat = glassMaterial({ fresnel });
    this.glass = new THREE.Mesh(lathe(recipe.wall, 48), this.gMat); this.glass.renderOrder = 3;
    // the liquid: the inside (a hair smaller), closed at the bottom, and its surface disc
    const inner = recipe.inner, y0 = inner[0]![1];
    const body: V2[] = [[0, y0], ...inner.map(([r, y]) => [r * 0.985, y] as V2)];
    this.liqMat = liquidMaterial(false); this.capMat = liquidMaterial(true);
    this.liquid = new THREE.Mesh(lathe(body, 32), this.liqMat); this.liquid.renderOrder = 2;
    const prof = this.liqMat.uniforms.uProfR!.value as number[];
    for (let i = 0; i < PROFILE_N; i++) prof[i] = this.shape.radiusAt((i / (PROFILE_N - 1)) * this.shape.height) * 0.985;
    for (const m of [this.liqMat, this.capMat]) { m.uniforms.uProfR!.value = prof; m.uniforms.uHeight!.value = this.shape.height; }
    this.cap = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.capMat); this.cap.renderOrder = 2; this.cap.frustumCulled = false;
    this.menisc = new THREE.Mesh(new THREE.TorusGeometry(1, 0.0007, 6, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: NEON.cyan, transparent: true, opacity: 0.55, depthWrite: false })); this.menisc.renderOrder = 4; this.menisc.frustumCulled = false;
    this.tiltGroup.add(this.glass, this.liquid);
    if (recipe.grads?.length) this.tiltGroup.add(this.marks(recipe));
    if (recipe.ribs) this.tiltGroup.add(this.ribLines(recipe));
    this.group.add(this.tiltGroup);
    // a soft contact shadow under it
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowSprite(), transparent: true, depthWrite: false }));
    this.shadow.scale.setScalar(this.outerR * 3.4); this.shadow.renderOrder = 1; this.shadow.position.y = 0.0004;
    this.group.add(this.shadow);
  }
  /** Add the surface disc, ring and shadow to the scene's root (they live in world space, not in the vessel's frame). */
  worldParts() { return [this.cap, this.menisc]; }

  private marks(r: VesselRecipe) {
    const pos: number[] = [], major = r.gradMajor ?? 2;
    r.grads!.forEach((y, i) => {
      const R = this.shape.radiusAt(y - this.shape.y0) + 0.0026, span = (i + 1) % major === 0 ? 0.62 : 0.34;
      const n = 8; for (let k = 0; k < n; k++) { const a0 = -span + (2 * span * k) / n, a1 = -span + (2 * span * (k + 1)) / n; pos.push(R * Math.sin(a0), y, R * Math.cos(a0), R * Math.sin(a1), y, R * Math.cos(a1)); }
    });
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: NEON.cyan, transparent: true, opacity: 0.85, depthWrite: false })); m.renderOrder = 4; return m;
  }
  private ribLines(r: VesselRecipe) {
    const pos: number[] = [], n = r.ribs!, inner = r.inner, k0 = inner.length - 2;
    const [a, b] = [inner[k0]!, inner[k0 + 1]!];
    for (let i = 0; i < n; i++) { const th = (i / n) * Math.PI * 2; pos.push(a[0] * Math.sin(th) * 1.05, a[1], a[0] * Math.cos(th) * 1.05, b[0] * Math.sin(th) * 1.05, b[1], b[0] * Math.cos(th) * 1.05); }
    const m = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)), new THREE.LineBasicMaterial({ color: '#cfe9f5', transparent: true, opacity: 0.5, depthWrite: false })); return m;
  }

  /** The world's up-height of the liquid surface for what is in the vessel now. */
  surfaceY(): number {
    const th = this.tilt, wp = this.group.position;
    return wp.y + this.shape.y0 * Math.cos(th) + this.shape.level(this.vessel.ml, th);
  }
  /** Where the stream leaves (the lip, in world space). */
  lipWorld(out = new THREE.Vector3()): THREE.Vector3 { return this.tiltGroup.localToWorld(out.set(-this.recipe.lip.r, this.recipe.lip.y, 0)); }
  /** The mouth centre in world space. */
  mouthWorld(out = new THREE.Vector3()): THREE.Vector3 { return this.tiltGroup.localToWorld(out.set(0, this.recipe.lip.y, 0)); }

  /** Per frame: place the liquid for the current volume, tilt and turbidity. */
  update(time: number, light: number, tintBy: { cloud: number; lime: number; acid: number }) {
    this.tiltGroup.rotation.z = this.tilt;
    this.tiltGroup.updateMatrixWorld(true);
    const ml = this.vessel.ml, show = ml > 0.05, y = this.surfaceY();
    this.liquid.visible = show; this.cap.visible = show; this.menisc.visible = show && Math.abs(this.tilt) < 0.25;
    if (!show) return;
    const col = this.color.set(tintBy.acid > 0.5 ? '#f0d9a0' : tintBy.lime > 0.3 ? '#9fe7f2' : '#8ad8f0');
    for (const m of [this.liqMat, this.capMat]) {
      const u = m.uniforms; u.uLevel!.value = y; u.uTurb!.value = tintBy.cloud; u.uTime!.value = time; u.uLight!.value = light;
      (u.uColor!.value as THREE.Color).copy(col);
    }
    this.mInv.copy(this.tiltGroup.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(0, this.shape.y0, 0)).invert();
    (this.capMat.uniforms.uInv!.value as THREE.Matrix4).copy(this.mInv);
    const wp = this.group.getWorldPosition(new THREE.Vector3());
    this.cap.position.set(wp.x, y, wp.z); this.cap.scale.set(this.outerR * 3, 1, this.outerR * 3);
    this.menisc.position.set(wp.x, y, wp.z); this.menisc.scale.setScalar(Math.max(0.002, this.shape.radiusAt(Math.max(0, y - wp.y - this.shape.y0)) * 0.985));
  }
  /** The glass fades (for the zoom into the molecules) */
  setGlassFade(f: number) { this.gMat.uniforms.uFade!.value = f; }
  setFresnel(on: boolean) { this.gMat.uniforms.uFresnel!.value = on ? 1 : 0; }
  setShadowY(benchY: number) { this.shadow.position.y = benchY - this.group.position.y + 0.0006; }
}

// ---- tools
export function makeRod(r: Recipes) {
  const g = new THREE.Group(), len = r.rod.len, rad = r.rod.r;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, len, 14), glassMaterial({ tint: '#d8f6ff', strength: 1.6 }));
  const cap = new THREE.SphereGeometry(rad, 12, 8), a = new THREE.Mesh(cap, m.material), b = new THREE.Mesh(cap, m.material);
  a.position.y = len / 2; b.position.y = -len / 2; g.add(m, a, b); return g; // the rod's centre is the group origin; long axis = y
}
export function makeSpatula(r: Recipes) {
  const g = new THREE.Group(), s = r.spatula;
  const shape = new THREE.Shape(); s.blade.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y))); shape.closePath();
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.0009, bevelEnabled: true, bevelThickness: 0.0003, bevelSize: 0.0003, bevelSegments: 1 }), steel());
  blade.position.z = -0.00045;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(s.r, s.r * 0.8, s.handle, 10), steel()); handle.position.y = -s.handle / 2;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(s.r * 1.5, s.r * 1.5, 0.06, 12), matte('#ff5fd2', 0.5)); grip.position.y = -s.handle + 0.03;
  const pile = new THREE.Mesh(lathe([[0, 0], [0.006, 0.0006], [0.0045, 0.004], [0.002, 0.0075], [0, 0.0085]], 14), matte('#f4f1ea', 0.95)); pile.position.set(0, 0.014, 0.0006); pile.name = 'pile'; pile.visible = false;
  g.add(blade, handle, grip, pile); return g; // origin at the blade's base; tip at +y
}
export function makeFilter(r: Recipes) {
  // paper: a flat disc that folds into a cone (animated by setFold 0..1)
  const g = new THREE.Group(); const geo = new THREE.ConeGeometry(r.filter.r, r.filter.h, 28, 1, true).rotateX(Math.PI); // apex down
  const mat = new THREE.MeshStandardMaterial({ color: '#f6f2e8', roughness: 0.95, side: THREE.DoubleSide, transparent: true, opacity: 0.94 });
  const cone = new THREE.Mesh(geo, mat); cone.name = 'cone'; g.add(cone);
  const crease = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -r.filter.h / 2, 0), new THREE.Vector3(r.filter.r, r.filter.h / 2, 0), new THREE.Vector3(0, -r.filter.h / 2, 0), new THREE.Vector3(-r.filter.r, r.filter.h / 2, 0)]), new THREE.LineBasicMaterial({ color: '#b9b09c' })); g.add(crease);
  const residue = new THREE.Mesh(new THREE.SphereGeometry(r.filter.r * 0.55, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), matte('#efeae0', 0.95)); residue.scale.set(1, 0.5, 1); residue.position.y = -r.filter.h * 0.28; residue.name = 'residue'; residue.visible = false; g.add(residue);
  return g;
}
export const setFold = (g: THREE.Object3D, f: number) => { const c = g.getObjectByName('cone')!; const e = 1 - Math.pow(1 - Math.min(1, Math.max(0, f)), 3); c.scale.set(1.35 - 0.35 * e, 0.04 + 0.96 * e, 1.35 - 0.35 * e); };
export function makeStopper(r: Recipes) { return new THREE.Mesh(lathe([[0, 0], [r.stopper.bottom, 0], [r.stopper.top, r.stopper.h], [0, r.stopper.h]], 24), matte('#b5412e', 0.85)); }
export function makeTube(points: V3[], radius: number, color = '#cfeaf5', glass = true) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'catmullrom', 0.4);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, radius, 10, false), glass ? glassMaterial({ tint: color, strength: 1.5 }) : matte(color));
  return { mesh, curve };
}
export function makeRack(r: Recipes) {
  const g = new THREE.Group(), { w, d, h, holes, holeR } = r.rack;
  const plate = (y: number) => { const s = new THREE.Shape(); s.moveTo(-w / 2, -d / 2); s.lineTo(w / 2, -d / 2); s.lineTo(w / 2, d / 2); s.lineTo(-w / 2, d / 2); s.closePath(); for (const [x, z] of holes) { const p = new THREE.Path(); p.absarc(x, -z, holeR, 0, Math.PI * 2, true); s.holes.push(p); } const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false }).rotateX(-Math.PI / 2), matte('#2a3a52', 0.55)); m.position.y = y; return m; };
  g.add(plate(h - 0.006), plate(h * 0.45));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, h, 8), steel()); leg.position.set(sx * (w / 2 - 0.006), h / 2, sz * (d / 2 - 0.006)); g.add(leg); }
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 0.006, d)), new THREE.LineBasicMaterial({ color: NEON.cyan, transparent: true, opacity: 0.7 })); edge.position.y = h - 0.003; g.add(edge);
  return g;
}
export function makeStand(r: Recipes) {
  const g = new THREE.Group(), { w, d, rodH, rodR } = r.stand;
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d), matte('#1c2b40', 0.5)); base.position.y = 0.006;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(rodR, rodR, rodH, 12), steel()); rod.position.set(-w / 2 + 0.015, rodH / 2, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r.ring.R, r.ring.r, 8, 36).rotateX(Math.PI / 2), steel()); ring.position.set(0, r.ring.rodH, 0); ring.name = 'ring';
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, w / 2 - 0.015 + 0.01, 8).rotateZ(Math.PI / 2), steel()); arm.position.set(-w / 4 + 0.0075, r.ring.rodH, 0);
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.016, 0.02), matte('#3c4f6a', 0.4)); clamp.position.set(-w / 2 + 0.015, r.ring.rodH, 0);
  g.add(base, rod, ring, arm, clamp); return g;
}
export function makeBench(r: Recipes) {
  const g = new THREE.Group(), { w, d, grid } = r.bench;
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#07101c', transparent: true, opacity: 0.72, depthWrite: false })); mat.renderOrder = 0;
  const pos: number[] = [];
  for (let x = -w / 2; x <= w / 2 + 1e-6; x += grid) pos.push(x, 0.0003, -d / 2, x, 0.0003, d / 2);
  for (let z = -d / 2; z <= d / 2 + 1e-6; z += grid) pos.push(-w / 2, 0.0003, z, w / 2, 0.0003, z);
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)), new THREE.LineBasicMaterial({ color: NEON.cyan, transparent: true, opacity: 0.16, depthWrite: false }));
  const border = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, z]) => new THREE.Vector3(x, 0.0006, z))), new THREE.LineBasicMaterial({ color: NEON.cyan, transparent: true, opacity: 0.7 }));
  g.add(mat, lines, border); return g;
}
/** What each vessel id is for the liquid model. */
export const KINDS: Record<VesselId, VesselKind> = { beaker: 'beaker', flask: 'flask', tube: 'tube', funnel: 'funnel', jar: 'bottle', bottle: 'bottle' };
