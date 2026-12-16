// OverlayAr: the interactive AR pendulum lab. The back camera's live video fills the screen; a transparent three.js
// layer draws, cartoon-style, two pendulums from one pivot: the REAL one (coral), swinging with the period the phone
// MEASURED, and the Prediction Ghost (sky blue, translucent), swinging with the period the student PREDICTED. They are
// real simulations (θ'' = −ω0² sin θ, a little damping), not animations, so the student can play with them:
//   drag a bob         pull the pendulum aside (both pendulums follow, so they start together); let go and it swings
//   YOUR HAND          reach into the camera's view and pinch a ball to grab it, move, open your fingers to let go
//                      (MediaPipe hand tracking, hands.ts); pinch the handle to carry the pendulum
//   drag empty space   move the pendulum around the room;  pinch: make it bigger or smaller
//   setLocked(true)    the handle stays put: no moving, resizing or turning with the phone; the balls still swing
//   setLength(cm)      a longer or shorter string (the periods follow √L, with the g the phone measured)
//   setMass(kg)        a heavier or lighter bob: it looks different, the period does not change
// The phone's orientation sensor turns the drawing against the phone's roll. WebXR is not available in Android's
// WebView, so this is not world-anchored; a native ARCore plugin can replace it behind ArSurface (types.ts).
import * as THREE from 'three';
import type { ArData, ArKind, ArSurface } from './types';
import { HandTracker, type HandInput } from './hands';

const INK = '#1e2a3a';
const VIEW_H = 2.4; // world units from the bottom to the top of the screen
const BASE_L = 1.0; // the string as drawn for the measured length (the real length is in the readout)

function ramp() { const t = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 200, 200, 200, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; }
const RAMP = ramp();
const toon = (color: string, o: Partial<THREE.MeshToonMaterialParameters> = {}) => new THREE.MeshToonMaterial({ color, gradientMap: RAMP, ...o });

/** A thick line from a to b (WebGL lines are 1 px): a unit plane, stretched and turned. */
function segment(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, width: number) {
  const d = b.clone().sub(a);
  mesh.position.copy(a.clone().add(b).multiplyScalar(0.5));
  mesh.scale.set(width, Math.max(d.length(), 1e-4), 1);
  mesh.rotation.z = Math.atan2(d.y, d.x) - Math.PI / 2;
}
class Arrow {
  group = new THREE.Group();
  private shaft: THREE.Mesh; private head: THREE.Mesh; private shaftInk: THREE.Mesh; private headInk: THREE.Mesh;
  constructor(color: string) {
    const m = new THREE.MeshBasicMaterial({ color }), ink = new THREE.MeshBasicMaterial({ color: INK });
    const tri = (s: number) => { const t = new THREE.Shape(); t.moveTo(-0.05 * s, 0); t.lineTo(0.05 * s, 0); t.lineTo(0, 0.1 * s); t.closePath(); return new THREE.ShapeGeometry(t); };
    this.shaftInk = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ink); this.shaft = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
    this.headInk = new THREE.Mesh(tri(1.45), ink); this.head = new THREE.Mesh(tri(1), m);
    this.shaft.position.z = this.head.position.z = 0.002;
    this.group.add(this.shaftInk, this.headInk, this.shaft, this.head);
  }
  set(from: THREE.Vector3, dir: THREE.Vector3, len: number) {
    const u = dir.clone().normalize();
    const end = from.clone().add(u.clone().multiplyScalar(Math.max(0.02, len - 0.09)));
    segment(this.shaftInk, from, end, 0.05); segment(this.shaft, from, end, 0.026);
    const rot = Math.atan2(u.y, u.x) - Math.PI / 2;
    for (const h of [this.head, this.headInk]) { h.position.copy(from.clone().add(u.clone().multiplyScalar(len - 0.1))); h.rotation.z = rot; }
    this.headInk.position.add(u.clone().multiplyScalar(-0.022));
  }
  dispose() { this.group.traverse((o: any) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); }
}

type Pend = { group: THREE.Group; string: THREE.Mesh; stringInk: THREE.Mesh; bob: THREE.Mesh; arc: THREE.Line; theta: number; omega: number; w0: number; drawL: number };
export type PlayState = { angleDeg: number; realPeriod: number; ghostPeriod?: number; swings: number; lengthCm: number; massKg: number; dragging: boolean; apart: number; locked: boolean };

export class OverlayAr implements ArSurface {
  readonly mode = 'overlay' as const;
  private root = new THREE.Group(); // the pivot: moved and scaled by the student
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  private renderer: THREE.WebGLRenderer | null = null;
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private el: HTMLElement | null = null;
  private labels = new Map<string, HTMLDivElement>();
  private raf = 0;
  private last = performance.now();
  private t0 = performance.now();
  private real: Pend | null = null;
  private ghost: Pend | null = null;
  private arrows: { g: Arrow; t: Arrow } | null = null;
  private data: ArData | null = null;
  private on = new Set<ArKind>();
  private roll = 0;
  private baseRoll: number | null = null;
  // the student's hands
  private grab: { pointer: number } | null = null;
  private move: { pointer: number; x: number; y: number; px: number; py: number } | null = null;
  private pinch: { d: number; scale: number } | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private lengthCm = 30;
  private massKg = 0.2;
  private gMeasured = 9.8;
  private swings = 0;
  private lastSign = 0;
  private apartPhase = 0;
  onState?: (s: PlayState) => void;
  private lastReport = 0;
  private locked = false;
  private hands: HandTracker | null = null;
  private cursor: HTMLDivElement | null = null;
  private handGrab = false;
  onHand?: (h: HandInput) => void;

  private onOrient = (e: DeviceOrientationEvent) => { if (e.gamma == null) return; this.baseRoll ??= e.gamma; this.roll = e.gamma - this.baseRoll; };
  private onResize = () => this.resize();

  async mount(el: HTMLElement) {
    this.el = el;
    let camera = false;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      const v = document.createElement('video');
      v.autoplay = true; v.muted = true; v.playsInline = true; v.setAttribute('playsinline', '');
      v.className = 'ar-video'; v.srcObject = this.stream;
      el.appendChild(v); await v.play().catch(() => {});
      this.video = v; camera = true;
    } catch { el.classList.add('no-camera'); }
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.domElement.className = 'ar-canvas';
    el.appendChild(r.domElement);
    this.renderer = r;
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#ffd8a8', 1.4));
    const key = new THREE.DirectionalLight('#ffffff', 1.2); key.position.set(1, 2, 3); this.scene.add(key);
    // start in the open middle of the screen (the tutor's words above, the controls below), a little smaller
    this.root.position.set(0, 0.66, 0); this.root.scale.setScalar(0.72);
    this.scene.add(this.root);
    this.resize();
    window.addEventListener('resize', this.onResize);
    window.addEventListener('deviceorientation', this.onOrient);
    r.domElement.addEventListener('pointerdown', this.onDown);
    r.domElement.addEventListener('pointermove', this.onMove);
    r.domElement.addEventListener('pointerup', this.onUp);
    r.domElement.addEventListener('pointercancel', this.onUp);
    const loop = () => { this.frame(); this.raf = requestAnimationFrame(loop); };
    loop();
    return { camera };
  }

  private resize() {
    if (!this.el || !this.renderer) return;
    const w = this.el.clientWidth || innerWidth, h = this.el.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    const aspect = w / h, half = VIEW_H / 2;
    Object.assign(this.cam, { left: -half * aspect, right: half * aspect, top: half, bottom: -half });
    this.cam.updateProjectionMatrix();
  }

  private label(id: string, cls: string) {
    let d = this.labels.get(id);
    if (!d) { d = document.createElement('div'); d.className = `ar-label ${cls}`; this.el?.appendChild(d); this.labels.set(id, d); }
    return d;
  }
  private place(d: HTMLDivElement, p: THREE.Vector3) {
    if (!this.el) return;
    const v = p.clone().project(this.cam);
    const w = this.el.clientWidth, half = (d.offsetWidth || 120) / 2 + 6;
    const x = Math.min(Math.max(((v.x + 1) / 2) * w, half), w - half);
    d.style.transform = `translate(-50%, -50%) translate(${x}px, ${((1 - v.y) / 2) * this.el.clientHeight}px)`;
  }

  // ---- building the pendulums
  private makePendulum(color: string, ghost: boolean, x: number, periodS: number): Pend {
    const group = new THREE.Group();
    group.position.set(x, 0, ghost ? -0.05 : 0);
    const op = ghost ? { transparent: true, opacity: 0.55 } : {};
    const stringInk = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: INK, ...op }));
    const string = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: ghost ? '#c8f2ff' : '#ffffff', ...op }));
    string.position.z = 0.001;
    const bob = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), toon(color, op));
    const ink = new THREE.Mesh(new THREE.SphereGeometry(1.14, 32, 20), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, ...op }));
    bob.add(ink);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 48; i++) { const a = -0.3 + (0.6 * i) / 48; pts.push(new THREE.Vector3(Math.sin(a), -Math.cos(a), 0)); }
    const arc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: ghost ? '#1e88e5' : INK, dashSize: 0.05, gapSize: 0.04, transparent: true, opacity: 0.5 }));
    arc.computeLineDistances();
    group.add(arc, stringInk, string, bob);
    if (!ghost) {
      const pivot = new THREE.Mesh(new THREE.CircleGeometry(0.045, 20), new THREE.MeshBasicMaterial({ color: '#ffcc33' }));
      const pivotInk = new THREE.Mesh(new THREE.CircleGeometry(0.065, 20), new THREE.MeshBasicMaterial({ color: INK }));
      pivot.position.z = 0.003; pivotInk.position.z = 0.002;
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.06), new THREE.MeshBasicMaterial({ color: '#e08e45' }));
      const barInk = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.1), new THREE.MeshBasicMaterial({ color: INK }));
      bar.position.set(0, 0.03, 0.001); barInk.position.set(0, 0.03, 0);
      group.add(barInk, bar, pivotInk, pivot);
    }
    this.root.add(group);
    return { group, string, stringInk, bob, arc, theta: 0.26, omega: 0, w0: (2 * Math.PI) / periodS, drawL: BASE_L };
  }
  private disposePend(p: Pend | null) { if (!p) return; this.root.remove(p.group); p.group.traverse((o: any) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); }

  show(kind: ArKind, data: ArData) {
    const fresh = !this.data || data.measured_period_s !== this.data.measured_period_s || data.predicted_period_s !== this.data.predicted_period_s;
    this.data = data;
    this.on.add(kind);
    if (fresh || !this.real || (this.on.has('ghost') && !this.ghost && data.predicted_period_s)) {
      this.lengthCm = data.length_cm;
      // the g this trial measured: the real pendulum keeps it when the student changes the length
      this.gMeasured = (4 * Math.PI * Math.PI * (data.length_cm / 100)) / (data.measured_period_s ** 2);
      const start = ((data.amplitude_deg ?? 12) * Math.PI) / 180;
      this.disposePend(this.real); this.disposePend(this.ghost); this.ghost = null;
      this.real = this.makePendulum('#ff7a59', false, 0, data.measured_period_s);
      if (this.on.has('ghost') && data.predicted_period_s) this.ghost = this.makePendulum('#4fc3f7', true, 0, data.predicted_period_s);
      for (const p of [this.real, this.ghost]) if (p) { p.theta = start; p.omega = 0; }
      this.swings = 0; this.apartPhase = 0;
      this.applyLength(); this.applyMass();
    }
    if (this.on.has('arrows') && !this.arrows) {
      const g = new Arrow('#58cc02'), t = new Arrow('#ffcc33');
      this.scene.add(g.group, t.group);
      this.arrows = { g, t };
    }
  }
  hide(kind: ArKind) {
    this.on.delete(kind);
    if (kind === 'ghost') { this.disposePend(this.ghost); this.ghost = null; this.labels.get('ghost')?.remove(); this.labels.delete('ghost'); }
    if (kind === 'arrows' && this.arrows) { this.scene.remove(this.arrows.g.group, this.arrows.t.group); this.arrows.g.dispose(); this.arrows.t.dispose(); this.arrows = null; for (const id of ['g', 't']) { this.labels.get(id)?.remove(); this.labels.delete(id); } }
  }
  elapsed() { return (performance.now() - this.t0) / 1000; }

  // ---- what the student can change
  /** A longer or shorter string: the real pendulum keeps the measured g; the ghost scales its guess by √L. */
  setLength(cm: number) { this.lengthCm = Math.min(150, Math.max(5, cm)); this.applyLength(); }
  private applyLength() {
    const d = this.data; if (!d || !this.real) return;
    const L = this.lengthCm / 100;
    this.real.w0 = Math.sqrt(this.gMeasured / L);
    // the drawn string grows with the real one, kept on the screen
    // (capped, so the bob stays above the controls; the physics uses the real length)
    const drawL = THREE.MathUtils.clamp(BASE_L * Math.sqrt(this.lengthCm / d.length_cm), 0.5, 1.08);
    this.real.drawL = drawL;
    if (this.ghost && d.predicted_period_s) {
      const ghostT = d.predicted_period_s * Math.sqrt(this.lengthCm / d.length_cm);
      this.ghost.w0 = (2 * Math.PI) / ghostT; this.ghost.drawL = drawL;
    }
    for (const p of [this.real, this.ghost]) if (p) p.arc.scale.set(p.drawL, p.drawL, 1);
  }
  /** A heavier bob is drawn bigger; the period is not touched (that is the point). */
  setMass(kg: number) { this.massKg = kg; this.applyMass(); }
  private applyMass() { const r = 0.05 + 0.05 * Math.cbrt(this.massKg / 0.2); for (const p of [this.real, this.ghost]) p?.bob.scale.setScalar(r); }
  /** Pull both pendulums to an angle and let go together. */
  release(deg: number) { for (const p of [this.real, this.ghost]) if (p) { p.theta = (deg * Math.PI) / 180; p.omega = 0; } this.swings = 0; this.apartPhase = 0; }

  // ---- touch
  private toWorld(x: number, y: number) {
    const r = this.renderer!.domElement.getBoundingClientRect();
    return new THREE.Vector3(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1, 0).unproject(this.cam).setZ(0);
  }
  private onDown = (e: PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2 && !this.locked) {
      // two fingers: pinch to resize
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), scale: this.root.scale.x };
      this.grab = null; this.move = null; return;
    }
    if (!this.real) return;
    const p = this.toWorld(e.clientX, e.clientY);
    const bobs = [this.real, this.ghost].filter(Boolean) as Pend[];
    const near = bobs.some((b) => b.bob.getWorldPosition(new THREE.Vector3()).setZ(0).distanceTo(p) < 0.28 * this.root.scale.x + 0.08);
    if (near) this.grab = { pointer: e.pointerId };
    else if (!this.locked) this.move = { pointer: e.pointerId, x: e.clientX, y: e.clientY, px: this.root.position.x, py: this.root.position.y };
  };
  private onMove = (e: PointerEvent) => {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const s = THREE.MathUtils.clamp(this.pinch.scale * Math.hypot(a!.x - b!.x, a!.y - b!.y) / this.pinch.d, 0.5, 2);
      this.root.scale.setScalar(s); return;
    }
    if (this.grab?.pointer === e.pointerId && this.real) {
      this.holdAt(this.toWorld(e.clientX, e.clientY));
    } else if (this.move?.pointer === e.pointerId && this.renderer) {
      const r = this.renderer.domElement.getBoundingClientRect();
      const k = VIEW_H / r.height;
      this.root.position.x = this.move.px + (e.clientX - this.move.x) * k;
      this.root.position.y = THREE.MathUtils.clamp(this.move.py - (e.clientY - this.move.y) * k, -0.4, 1.0);
    }
  };
  /** The bob follows a finger (or the hand) around the pivot, within ±60°; both pendulums are held at the same angle. */
  private holdAt(p: THREE.Vector3) {
    if (!this.real) return;
    const pivot = this.root.getWorldPosition(new THREE.Vector3());
    const th = THREE.MathUtils.clamp(Math.atan2(p.x - pivot.x, -(p.y - pivot.y)) - this.root.rotation.z, -1.05, 1.05);
    for (const q of [this.real, this.ghost]) if (q) { q.theta = th; q.omega = 0; }
    this.swings = 0; this.apartPhase = 0;
  }

  /** Lock the handle: it stays where it is (no moving, resizing or turning with the phone). */
  setLocked(on: boolean) { this.locked = on; if (on) { this.move = null; this.pinch = null; this.handMove = null; } }

  // ---- the student's own hand, seen by the camera
  private handMove: { x: number; y: number; px: number; py: number } | null = null;
  private wasPinch = false;
  /** Turn hand control on (loads the hand model the first time). Resolves false when this device cannot run it. */
  async enableHands(on: boolean): Promise<boolean> {
    if (!on) { this.hands?.stop(); this.handGrab = false; this.handMove = null; if (this.cursor) this.cursor.style.display = 'none'; return true; }
    if (!this.video || !this.el) return false;
    if (!this.hands) {
      const h = new HandTracker();
      try { await h.load(); } catch (e) { console.warn('[hands] not available', e); return false; }
      this.hands = h;
      h.onHand = (x) => this.hand(x);
    }
    this.hands.start(this.video, this.el);
    return true;
  }
  private hand(h: HandInput) {
    this.onHand?.(h);
    if (!this.el || !this.renderer) return;
    this.cursor ??= Object.assign(document.createElement('div'), { className: 'hand-cursor' });
    if (!this.cursor.parentElement) this.el.appendChild(this.cursor);
    this.cursor.style.display = h.present ? '' : 'none';
    if (!h.present) { this.handGrab = false; this.handMove = null; this.wasPinch = false; return; }
    this.cursor.style.transform = `translate(${h.x}px, ${h.y}px)`;
    this.cursor.classList.toggle('pinch', h.pinch);
    const r = this.el.getBoundingClientRect();
    const p = this.toWorld(r.left + h.x, r.top + h.y);
    if (h.pinch && !this.wasPinch && this.real) {
      // a new pinch: on a ball, grab it; on the handle (and unlocked), carry the pendulum
      const nearBob = [this.real, this.ghost].some((b) => b && b.bob.getWorldPosition(new THREE.Vector3()).setZ(0).distanceTo(p) < 0.3 * this.root.scale.x + 0.12);
      const nearPivot = this.root.getWorldPosition(new THREE.Vector3()).setZ(0).distanceTo(p) < 0.35 * this.root.scale.x + 0.1;
      if (nearBob) this.handGrab = true;
      else if (nearPivot && !this.locked) this.handMove = { x: p.x, y: p.y, px: this.root.position.x, py: this.root.position.y };
      this.cursor.classList.toggle('holding', this.handGrab || !!this.handMove);
    }
    if (!h.pinch && this.wasPinch) { this.handGrab = false; this.handMove = null; this.cursor.classList.remove('holding'); }
    if (this.handGrab) this.holdAt(p);
    if (this.handMove) { this.root.position.x = this.handMove.px + (p.x - this.handMove.x); this.root.position.y = THREE.MathUtils.clamp(this.handMove.py + (p.y - this.handMove.y), -0.4, 1.0); }
    this.wasPinch = h.pinch;
  }

  private onUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.grab?.pointer === e.pointerId) this.grab = null;
    if (this.move?.pointer === e.pointerId) this.move = null;
  };

  // ---- physics and drawing
  private step(p: Pend, dt: number) {
    // θ'' = −ω0² sin θ − c θ' (a gentle damping so a big swing slowly settles), semi-implicit Euler in small steps
    const c = 0.03;
    p.omega += (-(p.w0 * p.w0) * Math.sin(p.theta) - c * p.omega) * dt;
    p.theta += p.omega * dt;
  }
  private draw(p: Pend) {
    const pos = new THREE.Vector3(Math.sin(p.theta) * p.drawL, -Math.cos(p.theta) * p.drawL, 0.01);
    p.bob.position.copy(pos);
    segment(p.stringInk, new THREE.Vector3(0, 0, 0), pos, 0.034);
    segment(p.string, new THREE.Vector3(0, 0, 0.001), pos, 0.014);
  }

  private frame() {
    if (!this.renderer) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    // turn against the phone's roll, gently
    this.root.rotation.z = THREE.MathUtils.lerp(this.root.rotation.z, this.locked ? 0 : THREE.MathUtils.degToRad(THREE.MathUtils.clamp(this.roll, -25, 25)), 0.15);
    const d = this.data;
    if (this.real && d) {
      const held = !!this.grab || this.handGrab;
      if (!held) for (let i = 0; i < 8; i++) for (const p of [this.real, this.ghost]) if (p) this.step(p, dt / 8);
      // count the real pendulum's swings (one each time it turns round on the same side)
      const sign = Math.sign(this.real.omega);
      if (!held && this.lastSign < 0 && sign > 0) this.swings++;
      this.lastSign = sign;
      if (this.ghost) this.apartPhase = Math.abs(this.real.theta - this.ghost.theta);
      this.draw(this.real); if (this.ghost) this.draw(this.ghost);
      const bobW = this.real.bob.getWorldPosition(new THREE.Vector3());
      const rl = this.label('real', 'real'); rl.textContent = `Measured ${(2 * Math.PI / this.real.w0).toFixed(2)} s`; this.place(rl, bobW.clone().add(new THREE.Vector3(-0.5, -0.06, 0)));
      if (this.ghost) { const gw = this.ghost.bob.getWorldPosition(new THREE.Vector3()); const gl = this.label('ghost', 'ghost'); gl.textContent = `Your guess ${(2 * Math.PI / this.ghost.w0).toFixed(2)} s`; this.place(gl, gw.clone().add(new THREE.Vector3(0.5, 0.14, 0))); }
      if (this.arrows) {
        // gravity: straight down, mg. Tension: along the string to the pivot, T = mg(3cosθ − 2cosθ0), changing as it swings
        const amp = Math.sqrt(this.real.theta ** 2 + (this.real.omega / this.real.w0) ** 2);
        const tension = Math.max(0.25, 3 * Math.cos(this.real.theta) - 2 * Math.cos(Math.min(amp, 1.2)));
        const pivot = this.real.group.getWorldPosition(new THREE.Vector3());
        const toPivot = pivot.clone().sub(bobW).normalize();
        const sc = this.root.scale.x * (0.85 + 0.15 * Math.cbrt(this.massKg / 0.2)); // forces scale with mass, drawn gently
        this.arrows.g.set(bobW.clone().setZ(0.2), new THREE.Vector3(0, -1, 0), 0.38 * sc);
        this.arrows.t.set(bobW.clone().setZ(0.2), toPivot, 0.38 * sc * Math.min(tension, 1.6));
        const gl = this.label('g', 'g'); gl.textContent = 'gravity mg'; this.place(gl, bobW.clone().add(new THREE.Vector3(0.32, -0.34 * sc, 0)));
        const tl = this.label('t', 't'); tl.textContent = 'tension T'; this.place(tl, bobW.clone().add(toPivot.clone().multiplyScalar(0.38 * sc * tension)).add(new THREE.Vector3(0.32, 0, 0)));
      }
      if (now - this.lastReport > 100) {
        this.lastReport = now;
        this.onState?.({ angleDeg: (this.real.theta * 180) / Math.PI, realPeriod: (2 * Math.PI) / this.real.w0, ghostPeriod: this.ghost ? (2 * Math.PI) / this.ghost.w0 : undefined, swings: this.swings, lengthCm: this.lengthCm, massKg: this.massKg, dragging: held, apart: this.apartPhase, locked: this.locked });
      }
    }
    this.renderer.render(this.scene, this.cam);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.hands?.dispose(); this.hands = null; this.cursor?.remove();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('deviceorientation', this.onOrient);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.video?.remove();
    for (const d of this.labels.values()) d.remove();
    this.labels.clear();
    this.disposePend(this.real); this.disposePend(this.ghost);
    this.arrows?.g.dispose(); this.arrows?.t.dispose();
    this.renderer?.dispose(); this.renderer?.domElement.remove();
    this.renderer = null;
  }
}
