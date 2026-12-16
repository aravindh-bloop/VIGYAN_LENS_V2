// FanAr: the Show & Learn AR lab for a CEILING FAN, cartoon-style (toon shading, ink outlines) over the live camera.
// Built entirely in the app from simple shapes, so it appears at once. Pitched at Class 7: electromagnets, a rotating
// magnetic field and the capacitor that starts it, balanced forces, Newton's third law, circular motion, balance,
// power and the electricity bill.
//
// The model: canopy, downrod, capacitor, an outer-rotor motor (fixed STATOR with 8 copper coils inside a spinning ROTOR
// shell), the blades bolted to the rotor, a bottom cover. In WORKSHOP mode every part can be taken off (tap it) and put
// back; the order is a real fan's (blades and cover before the rotor, the rotor before the stator).
//
// The physics (rotor angle θ, spin ω in drawn units; drawn SLOW× slower than real so the blades can be followed):
//   motor torque   induction: Kt·(V/230)²·(1 − ω/ωs)   (the regulator lowers V; a ceiling fan has an induction motor)
//                  BLDC:      Kt·(1 − ω/(ωs·level/5))  (electronics set the speed)
//                  no capacitor: the field only pulses, so there is NO starting torque: it hums; flicked, it runs either way
//   air drag       Cd·ω|ω|,  Cd grows with blade count, tilt (pitch) and length³
//   bearings       B·ω + a constant friction FC (so it coasts to a stop in a few seconds)
//   air pushed     ∝ blades · sin(2·pitch) · length³ · ω²   (and the air pushes the fan up: Newton's third law)
//   wobble         a missing blade leaves the rotor unbalanced: it shakes ∝ imbalance · ω²
//   power          shaft power ∝ Cd·ω³ (22 W at full speed, standard fan); input = shaft / efficiency + idle
//                  (induction ≈ 33% → about 73 W, BLDC ≈ 85% → about 28 W); the rest is heat
import * as THREE from 'three';
import { HandTracker, type HandInput } from './hands';

const INK = '#1e2a3a';
export const SLOW = 2.6;                         // drawn speed = real speed ÷ SLOW
const WS = 16;                                   // the field's speed (drawn rad/s)
// bearing friction (viscous B, plus a constant FC): with the power off it coasts to a stop in a few seconds
const KT = 41.3, B = 0.35, FC = 0.8;
const VOLTS = [0, 110, 140, 170, 200, 230];
const CD0 = 0.003 + 0.016 * 3 * Math.sin(THREE.MathUtils.degToRad(12)) ** 2;
const W_FULL = 13.5;                             // drawn ω at full speed, standard fan

function ramp() { const t = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 200, 200, 200, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; }
const RAMP = ramp();
const toon = (color: string, o: Partial<THREE.MeshToonMaterialParameters> = {}) => new THREE.MeshToonMaterial({ color, gradientMap: RAMP, ...o });
const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
function inked(geo: THREE.BufferGeometry, mat: THREE.Material, grow = 1.06) {
  const m = new THREE.Mesh(geo, mat);
  const o = new THREE.Mesh(geo, inkMat); o.scale.setScalar(grow); o.userData.ink = true; m.add(o);
  return m;
}

export type FanPart = 'canopy' | 'downrod' | 'capacitor' | 'cover' | 'rotor' | 'stator' | `blade-${number}`;
export type MotorType = 'induction' | 'bldc';
export type FanState = {
  omega: number; level: number; volts: number; rpm: number; tipKmh: number; airflow: number; lift: number;
  pIn: number; pShaft: number; pHeat: number; wobble: number; humming: boolean; running: boolean;
  out: string[]; blades: number; bladesOn: number; grabbed: boolean; locked: boolean;
  /** engineer view */ current: number; torque: number; fieldRpm: number; slip: number; efficiency: number; touching: boolean; pitch: number; motor: MotorType; xray: boolean; workshop: boolean;
};

type Part = { id: FanPart; obj: THREE.Object3D; home: THREE.Object3D; pos: THREE.Vector3; quat: THREE.Quaternion; tray: THREE.Vector3; trayQuat: THREE.Quaternion; trayScale: number; out: boolean; label: string; index: number };

export class FanAr {
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(45, 1, 0.05, 50);
  private renderer: THREE.WebGLRenderer | null = null;
  private el: HTMLElement | null = null;
  private video: HTMLVideoElement | null = null;
  private raf = 0;
  private last = performance.now();
  // the model
  private root = new THREE.Group();
  private fan = new THREE.Group();
  private spinner = new THREE.Group();          // turns with the rotor
  private statorG = new THREE.Group();
  private rotorShell!: THREE.Mesh;
  private shellMat = toon('#f4f1e8', { transparent: true, opacity: 1 });
  private coils: THREE.Mesh[] = [];
  private fieldArrow = new THREE.Group();
  private bladeGroups: THREE.Group[] = [];
  private bladePivots: THREE.Group[] = [];
  private parts = new Map<string, Part>();
  private particles!: THREE.Points;
  private pData = new Float32Array(0);
  // settings
  private theta = 0; private omega = 0; private field = 0;
  level = 0;
  private pitch = THREE.MathUtils.degToRad(12);
  private nBlades = 3;
  private lengthR = 1;                            // blade length relative to a 1200 mm fan
  private reverse = false;
  private motor: MotorType = 'induction';
  private xray = false;
  private workshop = false;
  private realSpeed = false;
  private locked = false;
  // pointers and hands
  private pointers = new Map<number, { x: number; y: number }>();
  private grab: { id: number | 'hand'; lastX: number; lastT: number; w: number } | null = null;
  private orbit: { id: number; x: number; y: number; yaw: number; pitch: number } | null = null;
  private pinch: { d: number; s: number } | null = null;
  private hands: HandTracker | null = null;
  private cursor: HTMLDivElement | null = null;
  private wasPinch = false;
  private labels = new Map<string, HTMLDivElement>();
  private ray = new THREE.Raycaster();
  onState?: (s: FanState) => void;
  onHand?: (h: HandInput) => void;
  onPart?: (p: FanPart, out: boolean) => void;
  onMessage?: (m: string) => void;
  /** the part the hand is pointing at (its name shows in the status line instead of tags over the parts) */
  onHover?: (p: FanPart | null, label: string) => void;
  private showTags = false;
  onGesture?: (text: string) => void;
  onLevel?: (level: number) => void;
  onXray?: (on: boolean) => void;
  // carrying a part (finger or hand), the slot it would snap into, and the rotor+stator motor built on the tray
  private carry: { id: FanPart; via: number | 'hand'; sx: number; sy: number; moved: boolean; to: THREE.Vector3 | null } | null = null;
  private slot = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 40), new THREE.MeshBasicMaterial({ color: '#58cc02', transparent: true, opacity: 0.85, depthTest: false }));
  private tray = { w: 0, angle: 0, mated: false, hum: false, saidMate: false, saidRun: false };
  private g = { palmSince: 0, fistSince: 0, palmY: [] as { t: number; y: number }[], cool: 0 };
  private lastReport = 0;
  /** Built and drawn once (shaders compiled) but not running: made while the student asks, shown when ready. */
  paused = false;
  private drawnOnce = false;

  constructor() { this.build(); }

  // ---------------------------------------------------------------- the model
  // the tray: taken-off parts lie in rows just under the fan (blades face the camera), never behind the lesson card
  private static TRAY: Record<string, { at: [number, number, number]; rot?: [number, number, number]; scale?: number }> = {
    rotor: { at: [-0.62, -1.08, 0] }, stator: { at: [0.04, -1.08, 0], scale: 1.15 }, cover: { at: [0.64, -1.02, 0], rot: [Math.PI, 0, 0], scale: 1.4 },
    canopy: { at: [-0.68, -1.52, 0], scale: 1.4 }, capacitor: { at: [-0.16, -1.52, 0], scale: 1.9 }, downrod: { at: [0.44, -1.52, 0], rot: [0, 0, Math.PI / 2] },
  };
  private addPart(id: FanPart, label: string, obj: THREE.Object3D, parent: THREE.Object3D, _tray: [number, number, number], index = 0) {
    parent.add(obj);
    obj.traverse((o) => { o.userData.part = id; });
    const isBlade = id.startsWith('blade-');
    const t = isBlade ? { at: [-0.62, -1.9 - 0.2 * index, 0.1] as [number, number, number], rot: [-1.1, 0, 0] as [number, number, number], scale: 0.72 } : FanAr.TRAY[id] ?? { at: _tray };
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(t.rot ?? [0, 0, 0])));
    this.parts.set(id, { id, obj, home: parent, pos: obj.position.clone(), quat: obj.quaternion.clone(), tray: new THREE.Vector3(...t.at), trayQuat: q, trayScale: t.scale ?? 1, out: false, label, index });
  }
  private build() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight('#ffffff', '#ffd8a8', 1.5));
    const key = new THREE.DirectionalLight('#ffffff', 1.3); key.position.set(2, 4, 4); s.add(key);
    this.cam.position.set(0, 0.1, 3.8); this.cam.lookAt(0, 0.3, 0);
    s.add(this.root); this.root.add(this.fan);
    this.root.position.set(0, 0, 0);
    this.root.scale.setScalar(0.8);
    this.root.rotation.x = 0.38;                // seen a little from below, as you see a ceiling fan
    const white = toon('#f4f1e8'), grey = toon('#9aa7b6');

    // the ceiling it hangs from (a faint patch, not a part)
    const ceil = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = 1.02; this.fan.add(ceil);
    const canopy = inked(new THREE.CylinderGeometry(0.1, 0.15, 0.09, 28), white); canopy.position.y = 0.95;
    this.addPart('canopy', 'Canopy', canopy, this.fan, [-1.45, 0.7, 0]);
    const rod = inked(new THREE.CylinderGeometry(0.024, 0.024, 0.52, 12), toon('#9aa7b6'), 1.25); rod.position.y = 0.64;
    this.addPart('downrod', 'Downrod', rod, this.fan, [-1.5, 0.2, 0]);
    // capacitor: a small black can with a coloured band, wired near the top of the motor
    const cap = new THREE.Group();
    const can = inked(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 18), toon('#2b2f36'), 1.12); can.rotation.z = Math.PI / 2; cap.add(can);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 18), toon('#4fc3f7')); band.rotation.z = Math.PI / 2; cap.add(band);
    cap.position.set(0.11, 0.37, 0.06);
    this.addPart('capacitor', 'Capacitor', cap, this.fan, [1.45, 0.7, 0]);
    // stator: fixed iron core and 8 copper coils, inside the rotor
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 32), grey); this.statorG.add(core);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, 0.06), toon('#d9822b', { emissive: new THREE.Color('#ff9f1c'), emissiveIntensity: 0 }));
      c.position.set(Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17); c.rotation.y = -a;
      this.coils.push(c); this.statorG.add(c);
    }
    const arrowShape = new THREE.Shape(); arrowShape.moveTo(-0.014, 0); arrowShape.lineTo(0.014, 0); arrowShape.lineTo(0.014, 0.1); arrowShape.lineTo(0.035, 0.1); arrowShape.lineTo(0, 0.15); arrowShape.lineTo(-0.035, 0.1); arrowShape.lineTo(-0.014, 0.1); arrowShape.closePath();
    const arrow = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape), new THREE.MeshBasicMaterial({ color: '#ffcc33', side: THREE.DoubleSide, depthTest: false }));
    arrow.rotation.x = -Math.PI / 2; arrow.position.y = 0.07; arrow.renderOrder = 5; this.fieldArrow.add(arrow); this.statorG.add(this.fieldArrow);
    this.statorG.position.y = 0.2;
    this.addPart('stator', 'Stator (coils)', this.statorG, this.fan, [1.5, -0.75, 0]);
    // the spinning part: rotor shell + blades
    this.spinner.position.y = 0.2; this.fan.add(this.spinner);
    this.rotorShell = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.17, 40), this.shellMat);
    const shellInk = new THREE.Mesh(this.rotorShell.geometry, inkMat); shellInk.scale.setScalar(1.05); shellInk.userData.ink = true; this.rotorShell.add(shellInk);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.012, 6, 48), toon('#ffcc33')); trim.rotation.x = Math.PI / 2; trim.position.y = -0.085; this.rotorShell.add(trim);
    this.addPart('rotor', 'Rotor', this.rotorShell, this.spinner, [0, -1.0, 0]);
    // bottom cover
    const cover = inked(new THREE.SphereGeometry(0.17, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), white, 1.06); cover.position.y = 0.11;
    this.addPart('cover', 'Bottom cover', cover, this.fan, [-0.6, -1.0, 0]);
    this.buildBlades();
    // the air under the fan
    const N = 300;
    this.pData = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { this.pData[i * 3] = Math.random() * Math.PI * 2; this.pData[i * 3 + 1] = 0.3 + Math.sqrt(Math.random()) * 0.85; this.pData[i * 3 + 2] = -Math.random() * 1.9; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.particles = new THREE.Points(g, new THREE.PointsMaterial({ color: '#e8f7ff', size: 0.035, transparent: true, opacity: 0.8, depthWrite: false }));
    this.particles.position.y = 0.12; this.fan.add(this.particles);
    this.slot.visible = false; this.slot.renderOrder = 9; s.add(this.slot);
  }

  private buildBlades() {
    for (const g of this.bladeGroups) { g.parent?.remove(g); g.traverse((o: any) => { o.geometry?.dispose?.(); if (o.material && o.material !== inkMat) o.material.dispose?.(); }); }
    for (const k of [...this.parts.keys()]) if (k.startsWith('blade-')) this.parts.delete(k);
    this.bladeGroups = []; this.bladePivots = [];
    const L = 0.85 * this.lengthR;
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.075); shape.lineTo(L, -0.095); shape.quadraticCurveTo(L + 0.09, 0, L, 0.095); shape.lineTo(0, 0.075); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelEnabled: false, curveSegments: 10 });
    geo.rotateX(-Math.PI / 2); geo.translate(0.36, 0, 0);
    const wood = ['#c98b5a', '#d49a68', '#c08050', '#cf9562', '#c4885a'];
    for (let i = 0; i < this.nBlades; i++) {
      const arm = new THREE.Group(); arm.rotation.y = (i * 2 * Math.PI) / this.nBlades;
      const bracket = inked(new THREE.BoxGeometry(0.16, 0.025, 0.05), toon('#46505e'), 1.15); bracket.position.x = 0.32; arm.add(bracket);
      const pivot = new THREE.Group(); pivot.rotation.x = this.pitch;
      const blade = inked(geo, toon(wood[i % wood.length]!), 1.0);
      const o = blade.children[0] as THREE.Mesh; o.scale.set(1.0, 2.0, 1.06); o.position.y = -0.01;
      pivot.add(blade); arm.add(pivot);
      arm.position.y = -0.06;
      const id = `blade-${i}` as FanPart;
      this.addPart(id, `Blade ${i + 1}`, arm, this.spinner, [-1.2 + i * 0.55, -1.45, 0.2], i);
      this.bladeGroups.push(arm); this.bladePivots.push(pivot);
    }
  }

  // ---------------------------------------------------------------- mounting
  /** Put the lab over `el`, using the camera `video` already playing there (no second camera start). */
  mount(el: HTMLElement, video: HTMLVideoElement | null) {
    this.el = el; this.video = video;
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    r.setPixelRatio(Math.min(1.75, devicePixelRatio));
    r.domElement.className = 'ar-canvas fan-canvas';
    el.appendChild(r.domElement);
    this.renderer = r;
    this.resize();
    r.compile(this.scene, this.cam);
    addEventListener('resize', this.resize);
    const c = r.domElement;
    c.addEventListener('pointerdown', this.down); c.addEventListener('pointermove', this.move); c.addEventListener('pointerup', this.up); c.addEventListener('pointercancel', this.up);
    const loop = () => { this.frame(); this.raf = requestAnimationFrame(loop); };
    loop();
  }
  private resize = () => {
    if (!this.el || !this.renderer) return;
    const w = this.el.clientWidth || innerWidth, h = this.el.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.fov = w / h < 0.7 ? 58 : 45;
    this.cam.updateProjectionMatrix();
    this.applyView(true);
  };
  // where the free space is (px from the top and from the bottom), so the fan sits in its middle
  private space = { top: 120, bottom: 200 };
  private viewY = 0; private lookY = 0.3; private userScale = 1;
  setSpace(top: number, bottom: number) { this.space = { top, bottom }; }
  private applyView(snap = false) {
    if (!this.el) return;
    const w = this.el.clientWidth || innerWidth, h = this.el.clientHeight || innerHeight;
    const targetLook = this.workshop ? -0.42 : 0.3;
    const targetScale = (this.workshop ? 0.56 : 0.8) * this.userScale;
    const freeMid = (this.space.top + (h - this.space.bottom)) / 2;
    const targetY = h / 2 - freeMid;
    const k = snap ? 1 : 0.12;
    this.viewY += (targetY - this.viewY) * k; this.lookY += (targetLook - this.lookY) * k;
    const sc = this.root.scale.x + (targetScale - this.root.scale.x) * k; this.root.scale.setScalar(sc);
    this.cam.lookAt(0, this.lookY * sc / 0.8, 0);
    this.cam.setViewOffset(w, h, 0, this.viewY, w, h);
    this.cam.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- controls
  setLevel(l: number) { this.level = Math.max(0, Math.min(5, Math.round(l))); }
  setPitch(deg: number) { this.pitch = THREE.MathUtils.degToRad(deg); for (const p of this.bladePivots) p.rotation.x = this.pitch; }
  setBlades(n: number) {
    if (n === this.nBlades) return;
    if (this.isOut('rotor')) { this.onMessage?.('Put the rotor back first.'); return; }
    this.nBlades = n; this.buildBlades();
  }
  /** Sweep (tip to tip) in mm: 900–1400; 1200 mm is the common size. */
  setSweep(mm: number) {
    if (this.isOut('rotor')) return;
    const outs = [...this.parts.values()].filter((p) => p.id.startsWith('blade-') && p.out).map((p) => p.id);
    this.lengthR = mm / 1200; this.buildBlades();
    for (const id of outs) { const p = this.parts.get(id); if (p) { this.fan.attach(p.obj); p.out = true; } }
  }
  setReverse(on: boolean) { this.reverse = on; }
  setMotor(m: MotorType) { this.motor = m; }
  setXray(on: boolean) { this.xray = on; }
  setWorkshop(on: boolean) { this.workshop = on; this.grab = null; if (!on) { this.setHover(null); for (const d of this.labels.values()) d.style.display = 'none'; } }
  setRealSpeed(on: boolean) { this.realSpeed = on; }
  setLocked(on: boolean) { this.locked = on; if (on) { this.orbit = null; this.pinch = null; } }
  kick(w: number) { if (this.isOut('rotor')) return; this.omega += w; }
  isOut(id: string) { return !!this.parts.get(id)?.out; }

  /** Take a part off (or put it back). The order is a real fan's: blades and cover before the rotor, rotor before the stator. */
  toggle(id: FanPart, quiet = false): boolean {
    const p = this.parts.get(id); if (!p) return false;
    const blades = [...this.parts.values()].filter((x) => x.id.startsWith('blade-'));
    const say = (m: string) => { if (!quiet) this.onMessage?.(m); return false; };
    if (!p.out) {
      if (id === 'rotor' && (blades.some((b) => !b.out) || !this.isOut('cover'))) return say('Take off the blades and the bottom cover first: they hold the rotor in.');
      if (id === 'stator' && !this.isOut('rotor')) return say('The stator sits inside the rotor: take the rotor off first.');
      if (id === 'downrod' && !this.isOut('canopy')) return say('Lift the canopy off first: it covers where the downrod hangs.');
      if (Math.abs(this.omega) > 1.5 && (id === 'rotor' || id === 'cover' || id.startsWith('blade-'))) return say('Switch the fan off and let it stop before you take that off!');
      this.fan.attach(p.obj); p.out = true;
    } else {
      if (id.startsWith('blade-') && this.isOut('rotor')) return say('Put the rotor back first: the blades bolt onto it.');
      if (id === 'rotor' && this.isOut('stator')) return say('Put the stator back first: the rotor turns around it.');
      if (id === 'canopy' && this.isOut('downrod')) return say('Put the downrod back first.');
      p.home.attach(p.obj); p.out = false;
    }
    if (!quiet) this.onPart?.(id, p.out);
    return true;
  }
  /** Everything back in place, in the right order. */
  reassemble() {
    for (const id of ['stator', 'rotor', 'downrod', 'canopy', 'capacitor', 'cover']) if (this.isOut(id)) this.toggle(id as FanPart, true);
    for (const p of this.parts.values()) if (p.out) this.toggle(p.id, true);
  }
  /** Take every part off (in a working order), for a look at all of them. */
  takeAllApart() {
    if (Math.abs(this.omega) > 1.5) { this.onMessage?.('Switch the fan off and let it stop first!'); return; }
    for (const p of [...this.parts.values()]) if (p.id.startsWith('blade-')) this.toggle(p.id, true);
    for (const id of ['cover', 'canopy', 'downrod', 'capacitor', 'rotor', 'stator']) this.toggle(id as FanPart, true);
  }

  // ---------------------------------------------------------------- touch
  private screen(v: THREE.Vector3) { const r = this.renderer!.domElement.getBoundingClientRect(); const p = v.clone().project(this.cam); return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height }; }
  /** Where the blades are on the screen: the hub, and how far the tips reach (px). */
  hubScreen() {
    const c = this.screen(this.spinner.getWorldPosition(new THREE.Vector3()));
    const reach = 0.36 + 0.9 * this.lengthR;
    const t1 = this.screen(this.spinner.parent!.localToWorld(this.spinner.position.clone().add(new THREE.Vector3(reach, 0, 0))));
    return { cx: c.x, cy: c.y, R: Math.max(70, Math.hypot(t1.x - c.x, t1.y - c.y)) };
  }
  private onBlades(x: number, y: number) { const h = this.hubScreen(); return Math.abs(x - h.cx) < h.R && Math.abs(y - h.cy) < h.R * 0.55; }
  private pick(x: number, y: number): FanPart | null {
    const r = this.renderer!.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.cam);
    const hit = this.ray.intersectObjects(this.fan.children, true).find((h) => h.object.userData.part && !h.object.userData.ink);
    if (hit) return hit.object.userData.part as FanPart;
    // missed by a little: the nearest part (its middle on the screen) within 56 px, so small parts are easy to get
    let best: FanPart | null = null, bd = 56;
    for (const p of this.parts.values()) {
      const c = new THREE.Box3().setFromObject(p.obj).getCenter(new THREE.Vector3());
      const sp = this.screen(c), d = Math.hypot(sp.x - x, sp.y - y);
      if (d < bd) { bd = d; best = p.id; }
    }
    return best;
  }
  private toFan(x: number, y: number): THREE.Vector3 | null {
    const r = this.renderer!.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.cam);
    const n = this.cam.getWorldDirection(new THREE.Vector3()).negate();
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, this.fan.getWorldPosition(new THREE.Vector3()));
    const hit = new THREE.Vector3();
    return this.ray.ray.intersectPlane(plane, hit) ? this.fan.worldToLocal(hit) : null;
  }
  private homeWorld(p: Part) { return p.home.localToWorld(p.pos.clone()); }
  private worldOf(id: string) { const p = this.parts.get(id); return p ? p.obj.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(); }
  private snapDist() { return 0.32 * this.root.scale.x / 0.6; }
  private startCarry(id: FanPart, via: number | 'hand', x: number, y: number) { this.carry = { id, via, sx: x, sy: y, moved: false, to: null }; }
  private moveCarry(x: number, y: number) {
    const c = this.carry; if (!c) return;
    if (!c.moved) {
      if (Math.hypot(x - c.sx, y - c.sy) < 12) return;
      // lifting it off the fan: the same rules as taking it off
      if (!this.isOut(c.id) && !this.toggle(c.id)) { this.carry = null; return; }
      c.moved = true;
    }
    c.to = this.toFan(x, y);
  }
  private endCarry() {
    const c = this.carry; this.carry = null; this.slot.visible = false;
    if (!c) return;
    if (!c.moved) { this.toggle(c.id); return; }                 // a tap: off or back on
    const p = this.parts.get(c.id)!;
    const at = p.obj.getWorldPosition(new THREE.Vector3());
    if (at.distanceTo(this.homeWorld(p)) < this.snapDist()) { if (this.toggle(c.id)) this.onGesture?.(`✓ ${p.label} fitted`); else p.tray.copy(this.fan.worldToLocal(at.clone())); return; }
    // left where it was dropped; a rotor dropped on the stator (or the other way round) sits on it: that is a motor
    p.tray.copy(this.fan.worldToLocal(at.clone()));
    const other = c.id === 'rotor' ? 'stator' : c.id === 'stator' ? 'rotor' : null;
    if (other && this.isOut(other) && at.distanceTo(this.worldOf(other)) < this.snapDist() * 1.3) {
      const o = this.parts.get(other)!; p.tray.copy(o.tray);
      if (!this.tray.saidMate) { this.tray.saidMate = true; this.onGesture?.('Rotor on stator: this pair IS the motor. Switch it on!'); }
    }
  }
  // pushing the blades round: a sideways move over them turns them, like pushing a merry-go-round
  private startGrab(id: number | 'hand', x: number) { this.grab = { id, lastX: x, lastT: performance.now(), w: this.omega }; }
  private moveGrab(x: number) {
    if (!this.grab) return;
    const h = this.hubScreen(), now = performance.now(), dt = Math.max(0.008, (now - this.grab.lastT) / 1000);
    const dTh = ((x - this.grab.lastX) / h.R) * 1.6;
    this.theta += dTh;
    this.grab.w = this.grab.w * 0.5 + (dTh / dt) * 0.5;
    this.grab.lastX = x; this.grab.lastT = now;
  }
  private endGrab() { if (!this.grab) return; this.omega = THREE.MathUtils.clamp(this.grab.w, -30, 30); this.grab = null; }

  private down = (e: PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      this.endGrab(); this.orbit = null;
      if (this.locked) return;
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), s: this.userScale }; return;
    }
    if (this.workshop) { const p = this.pick(e.clientX, e.clientY); if (p) { this.startCarry(p, e.pointerId, e.clientX, e.clientY); return; } }
    else if (!this.isOut('rotor') && this.onBlades(e.clientX, e.clientY)) { this.startGrab(e.pointerId, e.clientX); return; }
    if (!this.locked) this.orbit = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: this.root.rotation.y, pitch: this.root.rotation.x };
  };
  private move = (e: PointerEvent) => {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size === 2) { const [a, b] = [...this.pointers.values()]; this.userScale = THREE.MathUtils.clamp(this.pinch.s * Math.hypot(a!.x - b!.x, a!.y - b!.y) / this.pinch.d, 0.6, 1.4); return; }
    if (this.carry?.via === e.pointerId) this.moveCarry(e.clientX, e.clientY);
    else if (this.grab?.id === e.pointerId) this.moveGrab(e.clientX);
    else if (this.orbit?.id === e.pointerId) {
      this.root.rotation.y = this.orbit.yaw + (e.clientX - this.orbit.x) * 0.008;
      this.root.rotation.x = THREE.MathUtils.clamp(this.orbit.pitch + (e.clientY - this.orbit.y) * 0.004, -0.2, 1.1);
    }
  };
  private up = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.carry?.via === e.pointerId) this.endCarry();
    if (this.grab?.id === e.pointerId) this.endGrab();
    if (this.orbit?.id === e.pointerId) this.orbit = null;
  };

  /** The real hand: pinch over the blades to hold them (a brake) and move sideways to push them; in the workshop, pinch a part to take it off. */
  async enableHands(on: boolean): Promise<boolean> {
    if (!on) { this.hands?.stop(); if (this.grab?.id === 'hand') this.endGrab(); if (this.cursor) this.cursor.style.display = 'none'; return true; }
    if (!this.video || !this.el) return false;
    if (!this.hands) {
      const h = new HandTracker();
      try { await h.load(); } catch { return false; }
      this.hands = h; h.onHand = (x) => this.hand(x);
    }
    this.hands.start(this.video, this.el);
    return true;
  }
  private handLast: { x: number; t: number } | null = null;
  private hover: { id: FanPart; since: number } | null = null;
  private touching = false;
  private hand(h: HandInput) {
    this.onHand?.(h);
    if (!this.el) return;
    this.cursor ??= Object.assign(document.createElement('div'), { className: 'hand-cursor' });
    if (!this.cursor.parentElement) this.el.appendChild(this.cursor);
    this.cursor.style.display = h.present ? '' : 'none';
    const now = performance.now();
    if (!h.present) { this.handLast = null; this.touching = false; this.setHover(null); this.wasPinch = false; if (this.carry?.via === 'hand') this.endCarry(); this.g.palmSince = this.g.fistSince = 0; this.cursor.classList.remove('touching', 'holding'); return; }
    const r = this.el.getBoundingClientRect(), x = r.left + h.x, y = r.top + h.y;
    this.cursor.style.transform = `translate(${h.x}px, ${h.y}px)`;
    this.cursor.classList.toggle('pinch', h.pinch);
    this.cursor.dataset.g = h.gesture;
    // ---- whole-hand gestures
    const g = this.g;
    if (h.gesture === 'palm') {
      g.palmSince ||= now;
      g.palmY.push({ t: now, y: h.palmY }); g.palmY = g.palmY.filter((p) => now - p.t < 400);
      const dy = g.palmY.length > 1 ? g.palmY[g.palmY.length - 1]!.y - g.palmY[0]!.y : 0;
      if (now > g.cool && Math.abs(dy) > r.height * 0.12) {
        // swipe up = faster, down = slower
        const l = Math.max(0, Math.min(5, this.level + (dy < 0 ? 1 : -1)));
        if (l !== this.level) { this.setLevel(l); this.onLevel?.(l); this.onGesture?.(l === 0 ? '🖐 Swipe down: off' : `🖐 Swipe ${dy < 0 ? 'up' : 'down'}: speed ${l}`); }
        g.cool = now + 650; g.palmY = []; g.palmSince = now;
      } else if (now > g.cool && now - g.palmSince > 900 && this.level > 0 && Math.abs(dy) < r.height * 0.04) {
        this.setLevel(0); this.onLevel?.(0); this.onGesture?.('🖐 Open palm: stop!'); g.cool = now + 1200;
      }
    } else { g.palmSince = 0; g.palmY = []; }
    if (h.gesture === 'fist') {
      g.fistSince ||= now;
      if (now > g.cool && now - g.fistSince > 800) { this.xray = !this.xray; this.onXray?.(this.xray); this.onGesture?.(`✊ X-ray ${this.xray ? 'on' : 'off'}`); g.cool = now + 1500; g.fistSince = now + 99999; }
    } else g.fistSince = 0;
    const handFree = h.gesture !== 'palm' && h.gesture !== 'fist';
    // ---- carrying a part with a pinch
    if (this.workshop && this.carry?.via === 'hand') {
      if (h.pinch) this.moveCarry(x, y); else this.endCarry();
      this.cursor.classList.add('holding');
      this.handLast = { x, t: now }; this.wasPinch = h.pinch; return;
    }
    this.cursor.classList.remove('holding');
    if (this.workshop && h.pinch && !this.wasPinch) {
      const p = this.pick(x, y);
      if (p) { this.setHover(null); this.startCarry(p, 'hand', x, y); this.handLast = { x, t: now }; this.wasPinch = true; return; }
    }
    if (!handFree) { this.setHover(null); this.touching = false; this.cursor.classList.remove('touching', 'dwelling'); this.handLast = { x, t: now }; this.wasPinch = h.pinch; return; }
    if (this.workshop) {
      // point at a part: it lights up; hold there about a second (or pinch) to take it off / put it back
      const p = this.pick(x, y);
      if (p !== this.hover?.id) this.setHover(p);
      const held = this.hover ? (now - this.hover.since) / 1100 : 0; // pointing still ~1.4 s: off / back on
      this.cursor.style.setProperty('--dwell', `${Math.min(1, held) * 360}deg`);
      this.cursor.classList.toggle('dwelling', !!this.hover);
      if (this.hover && held >= 1.25) { this.toggle(this.hover.id); this.hover = { id: this.hover.id, since: now + 900 }; }
    } else {
      // the fingertip over the blades is a hand touching them: moving it pushes them, holding it still brakes them
      this.setHover(null); this.cursor.classList.remove('dwelling');
      const on = !this.isOut('rotor') && this.onBlades(x, y);
      if (on && this.handLast) {
        const dt = Math.max(0.03, (now - this.handLast.t) / 1000);
        const hub = this.hubScreen();
        const target = (((x - this.handLast.x) / hub.R) * 1.6) / dt;
        const k = Math.min(1, dt * (h.pinch ? 10 : 6));
        this.omega += (THREE.MathUtils.clamp(target, -30, 30) - this.omega) * k;
      }
      this.touching = on;
      this.cursor.classList.toggle('touching', on);
    }
    this.handLast = { x, t: now };
    this.wasPinch = h.pinch;
  }
  private setHover(id: FanPart | null) {
    if (this.hover?.id === id) return;
    const glow = (pid: string | undefined, on: boolean) => {
      const p = pid ? this.parts.get(pid) : null; if (!p) return;
      p.obj.traverse((o: any) => { if (o.userData.ink || !o.material?.emissive || this.coils.includes(o)) return; o.material.emissive.set(on ? '#ffcc33' : '#000000'); o.material.emissiveIntensity = on ? 0.55 : 0; });
    };
    glow(this.hover?.id, false);
    this.hover = id ? { id, since: performance.now() } : null;
    glow(id ?? undefined, true);
    this.onHover?.(id, id ? this.parts.get(id)?.label ?? '' : '');
  }

  // ---------------------------------------------------------------- physics and drawing
  private bladesOn() { let n = 0; for (const p of this.parts.values()) if (p.id.startsWith('blade-') && !p.out) n++; return n; }
  private cd(n = this.bladesOn()) { return 0.003 + 0.016 * n * Math.sin(this.pitch) ** 2 * this.lengthR ** 3; }

  private frame() {
    if (!this.renderer) return;
    if (this.paused && this.drawnOnce) { this.last = performance.now(); return; }
    this.drawnOnce = true;
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    const dir = this.reverse ? -1 : 1, s = this.level, V = VOLTS[s]!, v2 = (V / 230) ** 2;
    const rotorIn = !this.isOut('rotor'), statorIn = !this.isOut('stator'), capIn = !this.isOut('capacitor');
    // the motor built on the tray: rotor sitting on the stator, both out of the fan
    const T = this.tray;
    T.mated = !rotorIn && !statorIn && this.worldOf('rotor').distanceTo(this.worldOf('stator')) < this.snapDist() * 1.3;
    const trayCap = capIn || this.worldOf('capacitor').distanceTo(this.worldOf('stator')) < this.snapDist() * 2.4;
    const trayPowered = T.mated && s > 0;
    T.hum = trayPowered && !trayCap && Math.abs(T.w) < 0.6;
    if (trayPowered && (trayCap || Math.abs(T.w) > 0.6)) T.w += (dir * WS * 0.85 * Math.max(0.35, v2) - T.w) * Math.min(1, dt * 1.6);
    else T.w *= Math.max(0, 1 - dt * 1.8);
    T.angle += T.w * dt;
    if (T.mated && Math.abs(T.w) > 6 && !T.saidRun) { T.saidRun = true; this.onGesture?.('It spins with no blades and no fan: the turning magnetic field drags the rotor. Rotor + stator = motor!'); }
    const powered = s > 0 && (statorIn ? !this.isOut('downrod') : T.mated);
    const n = this.bladesOn(), inertia = 1 + 0.15 * n * this.lengthR ** 2;
    let humming = T.hum;
    const torque = (w: number) => {
      if (!powered || !rotorIn) return 0;
      if (this.motor === 'bldc') { const ws = WS * (s / 5); return dir * KT * (1 - (dir * w) / ws); }
      if (!capIn) {
        // one set of coils only: the field pulses back and forth instead of turning. No push to start;
        // once turning, it keeps pushing whichever way it already goes.
        if (Math.abs(w) < 0.6) { humming = true; return 0; }
        return Math.sign(w) * KT * 0.7 * v2 * (1 - Math.abs(w) / WS);
      }
      return dir * KT * v2 * (1 - (dir * w) / WS);
    };
    let tm = 0;
    if (!rotorIn) this.omega = 0;
    else if (!this.grab) {
      for (let i = 0; i < 4; i++) {
        const h = dt / 4;
        tm = torque(this.omega);
        const fc = Math.abs(this.omega) > 0.05 ? FC * Math.sign(this.omega) : 0;
        this.omega += ((tm - this.cd(n) * this.omega * Math.abs(this.omega) - B * this.omega - fc) / inertia) * h;
        if (tm === 0 && Math.abs(this.omega) < 0.08) this.omega = 0;
        this.theta += this.omega * h;
      }
      if (Math.abs(this.omega) < 0.01 && tm === 0) this.omega = 0;
    } else {
      // held still: the spin dies away (the hand is the brake)
      if (now - this.grab.lastT > 80) this.grab.w *= 0.8;
      this.omega = this.grab.w; tm = torque(this.omega);
      if (tm === 0 && powered && rotorIn && Math.abs(this.omega) < 0.6) humming = true;
    }
    // the magnetic field: turning (with the capacitor, or BLDC electronics) or only pulsing (no capacitor)
    const pulse = (statorIn ? !capIn : !trayCap) && this.motor === 'induction' && powered;
    if (powered && !pulse) this.field += dir * (this.motor === 'bldc' ? (WS * s) / 5 : WS) * dt;
    const ac = Math.sin((now / 1000) * 2 * Math.PI * 2.5) > 0;
    const active = ((Math.round(this.field / (Math.PI / 4)) % 8) + 8) % 8;
    this.coils.forEach((c, i) => {
      const on = powered && (pulse ? i % 4 === 0 && ac : i === active || i === (active + 4) % 8);
      const m = c.material as THREE.MeshToonMaterial; m.emissiveIntensity = THREE.MathUtils.lerp(m.emissiveIntensity, on ? 1 : 0, 0.5);
    });
    this.fieldArrow.rotation.y = pulse ? (ac ? 0 : Math.PI) : -this.field;
    this.fieldArrow.visible = powered;
    // rotation (real speed shows the stroboscopic effect: 60 pictures a second cannot follow a fast fan)
    this.spinner.rotation.y = this.realSpeed ? this.theta * SLOW : this.theta;
    // see inside
    this.shellMat.opacity = THREE.MathUtils.lerp(this.shellMat.opacity, this.xray ? 0.2 : 1, 0.15);
    this.shellMat.depthWrite = this.shellMat.opacity > 0.9;
    // parts glide to where they belong (in place, or out on the tray)
    for (const p of this.parts.values()) {
      const carried = this.carry?.id === p.id && this.carry.moved && this.carry.to;
      if (carried) { p.obj.position.lerp(this.carry!.to!, 0.45); p.obj.quaternion.slerp(p.trayQuat, 0.2); p.obj.scale.lerp(new THREE.Vector3(p.trayScale * 1.1, p.trayScale * 1.1, p.trayScale * 1.1), 0.2); }
      else if (p.out) {
        p.obj.position.lerp(p.tray, 0.14); p.obj.scale.lerp(new THREE.Vector3(p.trayScale, p.trayScale, p.trayScale), 0.14);
        if (p.id === 'rotor' && T.mated) { p.obj.position.y += 0.0; p.obj.quaternion.setFromEuler(new THREE.Euler(0, T.angle, 0)); } else p.obj.quaternion.slerp(p.trayQuat, 0.12);
      }
      else { p.obj.position.lerp(p.pos, 0.18); p.obj.quaternion.slerp(p.quat, 0.18); p.obj.scale.lerp(new THREE.Vector3(1, 1, 1), 0.18); }
    }
    // while carrying: show where the part fits; green when it is close enough to snap in
    if (this.carry?.moved) {
      const p = this.parts.get(this.carry.id)!;
      const home = this.homeWorld(p);
      this.slot.position.copy(home); this.slot.quaternion.copy(this.cam.quaternion);
      const near = p.obj.getWorldPosition(new THREE.Vector3()).distanceTo(home) < this.snapDist();
      (this.slot.material as THREE.MeshBasicMaterial).color.set(near ? '#58cc02' : '#ffcc33');
      this.slot.scale.setScalar((near ? 1.25 : 1) * (0.9 + 0.1 * Math.sin(now / 120)) * this.root.scale.x / 0.6);
      this.slot.visible = true;
    } else this.slot.visible = false;
    // balance: with a blade missing, the others' weight is not cancelled → the whole fan shakes
    let sx = 0, sz = 0;
    for (const p of this.parts.values()) if (p.id.startsWith('blade-') && !p.out) { const a = this.spinner.rotation.y + (p.index * 2 * Math.PI) / this.nBlades; sx += Math.cos(a); sz += Math.sin(a); }
    const imb = n > 0 && n < this.nBlades ? Math.hypot(sx, sz) : 0;
    const amp = Math.min(0.09, 0.00055 * imb * this.omega ** 2 * this.lengthR);
    const ang = Math.atan2(sz, sx);
    this.fan.position.set(amp * Math.cos(ang), 0, -amp * Math.sin(ang));
    this.fan.rotation.z = amp * 0.6 * Math.cos(ang);
    // the air: down in summer, up in winter (reverse)
    const air = n * Math.sin(2 * this.pitch) * this.lengthR ** 3 * this.omega * Math.abs(this.omega);
    const AIR0 = 3 * Math.sin(2 * THREE.MathUtils.degToRad(12)) * W_FULL ** 2;
    const airN = THREE.MathUtils.clamp(air / AIR0, -1.6, 1.6);
    const pos = this.particles.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array, d = this.pData, N = d.length / 3;
    const vy = -1.8 * airN, swirl = this.omega * 0.03;
    for (let i = 0; i < N; i++) {
      d[i * 3 + 2]! += (Math.abs(airN) < 0.03 ? 0.04 * Math.sin(now / 900 + i) : vy) * dt;
      d[i * 3]! += swirl * dt;
      if (d[i * 3 + 2]! < -1.9) d[i * 3 + 2] = 0; if (d[i * 3 + 2]! > 0) d[i * 3 + 2] = -1.85;
      const yy = d[i * 3 + 2]!, rr = d[i * 3 + 1]! * this.lengthR * (1 - 0.25 * Math.min(1, -yy / 1.9));
      arr[i * 3] = Math.cos(d[i * 3]!) * rr; arr[i * 3 + 1] = yy; arr[i * 3 + 2] = Math.sin(d[i * 3]!) * rr;
    }
    pos.needsUpdate = true;
    (this.particles.material as THREE.PointsMaterial).opacity = 0.15 + 0.75 * Math.min(1, Math.abs(airN) * 1.4);
    this.applyView();
    this.renderer.render(this.scene, this.cam);
    this.placeLabels();
    if (now - this.lastReport > 100) {
      this.lastReport = now;
      const wReal = Math.abs(this.omega) * SLOW;
      const pShaft = rotorIn ? (22 * (this.cd(n) * Math.abs(this.omega) ** 3)) / (CD0 * W_FULL ** 3) : 0;
      const eff = this.motor === 'bldc' ? 0.85 : 0.33;
      const idle = powered ? (this.motor === 'bldc' ? 2 : 6) : 0;
      // a stalled induction motor (no capacitor, or held) still draws current: it all turns into heat
      const stall = powered && rotorIn && this.motor === 'induction' && Math.abs(this.omega) < 0.6 ? 40 * v2 : 0;
      const pIn = powered ? pShaft / eff + idle + stall : 0;
      this.onState?.({
        omega: this.omega, level: s, volts: powered ? (this.motor === 'induction' ? V : 230) : 0,
        rpm: (wReal * 60) / (2 * Math.PI), tipKmh: wReal * 0.6 * this.lengthR * 3.6,
        airflow: Math.abs(airN) * 230, lift: Math.abs(airN) * 8, pIn, pShaft, pHeat: Math.max(0, pIn - pShaft),
        wobble: amp / 0.09, humming, running: Math.abs(this.omega) > 0.6,
        out: [...this.parts.values()].filter((p) => p.out).map((p) => p.id), blades: this.nBlades, bladesOn: n, grabbed: !!this.grab || this.touching, locked: this.locked,
        current: powered ? pIn / (Math.max(1, this.motor === 'induction' ? V : 230) * 0.9) : 0,
        torque: wReal > 0.5 ? pShaft / wReal : 0,
        fieldRpm: powered && !pulse ? ((this.motor === 'bldc' ? (WS * s) / 5 : WS) * SLOW * 60) / (2 * Math.PI) : 0,
        slip: powered && !pulse && this.motor === 'induction' ? Math.max(0, 1 - Math.abs(this.omega) / WS) : 0,
        efficiency: pIn > 0.5 ? pShaft / pIn : 0, touching: this.touching,
        pitch: THREE.MathUtils.radToDeg(this.pitch), motor: this.motor, xray: this.xray, workshop: this.workshop,
      });
    }
  }

  private placeLabels() {
    if (!this.el || !this.workshop || !this.showTags) return;
    const w = this.el.clientWidth, h = this.el.clientHeight, box = this.el.getBoundingClientRect();
    const anchor: Record<string, THREE.Vector3> = {
      canopy: new THREE.Vector3(0.24, 0, 0), downrod: new THREE.Vector3(0.12, 0.08, 0), capacitor: new THREE.Vector3(0.1, 0.07, 0),
      rotor: new THREE.Vector3(0.38, 0, 0), cover: new THREE.Vector3(0, -0.14, 0), stator: new THREE.Vector3(0.3, 0, 0),
    };
    const firstIn = [...this.parts.values()].find((b) => b.id.startsWith('blade-') && !b.out)?.id;
    for (const p of this.parts.values()) {
      let d = this.labels.get(p.id);
      if (!d) { d = document.createElement('div'); d.className = 'ar-label part-label'; d.onclick = () => this.toggle(p.id); this.el.appendChild(d); this.labels.set(p.id, d); }
      // one label for the blades still on (one is enough), and every part on the tray
      const show = !p.id.startsWith('blade-') || p.out || p.id === firstIn;
      d.style.display = show ? '' : 'none';
      if (!show) continue;
      d.textContent = p.out ? `↩ ${p.label}` : p.id.startsWith('blade-') ? 'Blades' : p.label;
      d.classList.toggle('out', p.out);
      const a = p.id.startsWith('blade-') ? new THREE.Vector3(0.36 + 0.85 * this.lengthR, 0.08, 0) : (anchor[p.id] ?? new THREE.Vector3());
      const sp = this.screen(p.obj.localToWorld(a.clone()));
      const x = Math.min(Math.max(sp.x - box.left, 54), w - 54), y = Math.min(Math.max(sp.y - box.top, 20), h - 20);
      d.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this.resize);
    this.hands?.dispose(); this.hands = null; this.cursor?.remove();
    for (const d of this.labels.values()) d.remove();
    this.scene.traverse((o: any) => { o.geometry?.dispose?.(); if (o.material && o.material !== inkMat) o.material.dispose?.(); });
    this.renderer?.dispose(); this.renderer?.domElement.remove(); this.renderer = null;
  }
}
