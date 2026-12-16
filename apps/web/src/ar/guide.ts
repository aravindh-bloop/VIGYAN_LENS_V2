// The AR set-up teacher: over the live camera, a 3D model shows each step of setting up the pendulum, animated.
//   0 pouch   the phone slides into a pouch hung from two strings (so it cannot spin)
//   1 length  a tape measure from the knot to the middle of the phone; the student picks the length
//   2 hang    the string over a rod (a broom across two chairs), the phone hanging still
//   3 angle   a protractor: the safe zone (under 15°) in green; the student tilts their own phone and the model follows
//   4 ready   hands-free: the phone listens to itself, the model swings
// Drag to turn the model. Same approach as OverlayAr (three.js over the video, no WebXR); procedural models only.
import * as THREE from 'three';

export type GuideStep = 0 | 1 | 2 | 3 | 4;
const TOP = 1.25; // the knot / pivot height in model units (1 unit ≈ 30 cm of string)

function rulerTexture(cm: number) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 1024;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f2cc60'; g.fillRect(0, 0, 128, 1024);
  g.fillStyle = '#1b1f24'; g.font = 'bold 34px system-ui';
  for (let i = 0; i <= cm; i++) {
    const y = (i / cm) * 1000 + 12;
    const long = i % 5 === 0;
    g.fillRect(0, y - 1.5, long ? 56 : 30, 3);
    if (long && i) g.fillText(String(i), 62, y + 12);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class SetupGuideScene {
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(42, 1, 0.05, 30);
  private renderer: THREE.WebGLRenderer | null = null;
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private el: HTMLElement | null = null;
  private model = new THREE.Group();
  private raf = 0;
  private t0 = performance.now();
  private step: GuideStep = 0;
  private stepStart = performance.now();
  private lengthCm = 30;
  private tiltDeg = 0;
  private userYaw = 0;
  private drag: { x: number; yaw: number } | null = null;
  // parts
  private swingArm = new THREE.Group(); // pivot at the knot: string + pouch + phone
  private phone!: THREE.Group;
  private pouch!: THREE.Group;
  private mainString!: THREE.Mesh;
  private vStrings: THREE.Mesh[] = [];
  private ruler!: THREE.Mesh;
  private rod!: THREE.Group;
  private protractor!: THREE.Group;
  private labels = new Map<string, HTMLDivElement>();
  onTilt?: (deg: number) => void;

  private onOrient = (e: DeviceOrientationEvent) => { if (e.gamma != null) { this.tiltDeg = e.gamma; this.onTilt?.(e.gamma); } };
  private onResize = () => this.resize();
  private onDown = (e: PointerEvent) => { this.drag = { x: e.clientX, yaw: this.userYaw }; };
  private onMove = (e: PointerEvent) => { if (this.drag) this.userYaw = this.drag.yaw + (e.clientX - this.drag.x) * 0.01; };
  private onUp = () => { this.drag = null; };

  async mount(el: HTMLElement) {
    this.el = el;
    let camera = false;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      const v = document.createElement('video');
      v.autoplay = true; v.muted = true; v.playsInline = true; v.setAttribute('playsinline', '');
      v.className = 'ar-video'; v.srcObject = this.stream; el.appendChild(v); await v.play().catch(() => {});
      this.video = v; camera = true;
    } catch { el.classList.add('no-camera'); }
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.domElement.className = 'ar-canvas'; el.appendChild(r.domElement);
    this.renderer = r;
    this.build();
    this.resize();
    window.addEventListener('resize', this.onResize);
    window.addEventListener('deviceorientation', this.onOrient);
    r.domElement.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    const loop = () => { this.frame(); this.raf = requestAnimationFrame(loop); };
    loop();
    return { camera };
  }

  private build() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight('#ffffff', '#334455', 1.1));
    const d = new THREE.DirectionalLight('#ffffff', 0.9); d.position.set(2, 3, 4); s.add(d);
    this.cam.position.set(0, 0.75, 4.6); this.cam.lookAt(0, 0.55, 0);
    s.add(this.model);
    const ramp = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 200, 200, 200, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
    // cartoon (toon) shading, like the rest of the app
    const lambert = (c: string, o: Partial<THREE.MeshToonMaterialParameters> = {}) => new THREE.MeshToonMaterial({ color: c, gradientMap: ramp, ...o });

    // the phone: a dark slab with a glowing screen
    this.phone = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.7, 0.04), lambert('#1c2128'));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.64), new THREE.MeshBasicMaterial({ color: '#3fb950' }));
    screen.position.z = 0.021;
    const cam = new THREE.Mesh(new THREE.CircleGeometry(0.025, 16), new THREE.MeshBasicMaterial({ color: '#0d1117' }));
    cam.position.set(0, 0.28, 0.022);
    this.phone.add(body, screen, cam);

    // the pouch: an open cloth bag (front a little see-through, so the phone shows)
    this.pouch = new THREE.Group();
    const cloth = lambert('#c9763b');
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.62, 0.02), cloth); back.position.z = -0.06;
    const front = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.5, 0.02), lambert('#d98a4f', { transparent: true, opacity: 0.8 })); front.position.set(0, -0.06, 0.06);
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.02, 0.14), cloth); bottom.position.y = -0.31;
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.6, 0.14), cloth); sideL.position.x = -0.22;
    const sideR = sideL.clone(); sideR.position.x = 0.22;
    this.pouch.add(back, front, bottom, sideL, sideR);

    // the strings: two from the pouch's top corners to a knot, then one up to the pivot
    const strMat = new THREE.MeshBasicMaterial({ color: '#1e2a3a' });
    this.mainString = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 8), strMat);
    for (let i = 0; i < 2; i++) this.vStrings.push(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 8), strMat));
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), lambert('#f0f6fc'));
    knot.name = 'knot';
    this.swingArm.position.set(0, TOP, 0);
    this.swingArm.add(this.mainString, ...this.vStrings, knot, this.pouch, this.phone);
    this.model.add(this.swingArm);

    // the tape measure, beside the string
    this.ruler = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1), new THREE.MeshBasicMaterial({ map: rulerTexture(30), transparent: true }));
    this.model.add(this.ruler);

    // the rod across two chairs
    this.rod = new THREE.Group();
    const wood = lambert('#8b5a2b');
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 16), wood); stick.rotation.z = Math.PI / 2; stick.position.y = TOP;
    const chair = (x: number) => { const g = new THREE.Group(); const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.6, 0.4), lambert('#6e7681')); back.position.set(x, TOP - 0.75, 0); const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.5), lambert('#57606a')); seat.position.set(x + (x > 0 ? -0.22 : 0.22), 0.05, 0); g.add(back, seat); return g; };
    this.rod.add(stick, chair(-1.0), chair(1.0));
    this.model.add(this.rod);

    // the protractor: green up to 15°, red beyond, either side of straight down
    this.protractor = new THREE.Group(); this.protractor.position.set(0, TOP, -0.02);
    const seg = (from: number, to: number, color: string) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.12, 32, 1, -Math.PI / 2 + THREE.MathUtils.degToRad(from), THREE.MathUtils.degToRad(to - from)), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
      this.protractor.add(m);
    };
    seg(-15, 15, '#3fb950'); seg(15, 45, '#f85149'); seg(-45, -15, '#f85149');
    this.model.add(this.protractor);
  }

  setStep(step: GuideStep) { this.step = step; this.stepStart = performance.now(); this.userYaw = 0; }
  setLength(cm: number) {
    if (cm === this.lengthCm) return;
    this.lengthCm = cm;
    const m = this.ruler.material as THREE.MeshBasicMaterial;
    m.map?.dispose(); m.map = rulerTexture(cm); m.needsUpdate = true;
  }

  private label(id: string, text: string, p: THREE.Vector3, cls = '') {
    if (!this.el) return;
    let d = this.labels.get(id);
    if (!d) { d = document.createElement('div'); d.className = `ar-label guide ${cls}`; this.el.appendChild(d); this.labels.set(id, d); }
    d.textContent = text; d.style.display = '';
    const v = p.clone().project(this.cam);
    const w = this.el.clientWidth, half = (d.offsetWidth || 100) / 2 + 6;
    d.style.transform = `translate(-50%, -50%) translate(${Math.min(Math.max(((v.x + 1) / 2) * w, half), w - half)}px, ${((1 - v.y) / 2) * this.el.clientHeight}px)`;
  }
  private hideLabels(keep: string[]) { for (const [id, d] of this.labels) if (!keep.includes(id)) d.style.display = 'none'; }

  /** Lay the string, the V and the pouch out for a pendulum whose string is `len` units long (to the phone's middle). */
  private layout(len: number) {
    const knotY = -Math.max(0.15, len - 0.45); // the knot sits above the pouch
    const set = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => { const d = b.clone().sub(a); m.position.copy(a.clone().add(b).multiplyScalar(0.5)); m.scale.set(1, d.length(), 1); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };
    const knot = new THREE.Vector3(0, knotY, 0);
    set(this.mainString, new THREE.Vector3(0, 0, 0), knot);
    const pouchTop = -len + 0.3;
    set(this.vStrings[0]!, knot, new THREE.Vector3(-0.2, pouchTop, 0));
    set(this.vStrings[1]!, knot, new THREE.Vector3(0.2, pouchTop, 0));
    this.swingArm.getObjectByName('knot')!.position.copy(knot);
    this.pouch.position.set(0, -len, 0);
    return { knotY, middle: -len };
  }

  private resize() {
    if (!this.el || !this.renderer) return;
    const w = this.el.clientWidth || innerWidth, h = this.el.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.fov = w / h < 0.6 ? 50 : 38;
    // the step card covers the bottom of the screen: draw the model a little higher
    this.cam.setViewOffset(w, h, 0, h * 0.16, w, h);
    this.cam.updateProjectionMatrix();
  }

  private frame() {
    if (!this.renderer) return;
    const t = (performance.now() - this.t0) / 1000, st = (performance.now() - this.stepStart) / 1000;
    const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
    // a slow turntable, plus the student's drag
    this.model.rotation.y = this.userYaw + Math.sin(t * 0.5) * 0.28;
    const len = this.step === 1 ? this.lengthCm / 30 : 1; // the drawn string: 1 unit = 30 cm
    const { middle } = this.layout(len);
    const step = this.step;
    this.rod.visible = step >= 2;
    this.ruler.visible = step === 1;
    this.protractor.visible = step === 3;
    this.pouch.visible = true;
    // the phone: slides into the pouch in step 0, sits in it afterwards
    const slide = step === 0 ? ease((st % 3.2) / 1.6) : 1;
    this.phone.position.set(0, middle + (1 - slide) * 0.9, 0);
    // the swing: still while hanging, the student's tilt on the protractor, swinging when ready
    let angle = 0;
    if (step === 2) angle = Math.sin(t * 1.3) * 0.02;
    if (step === 3) angle = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(this.tiltDeg || 12 * Math.sin(t * 0.8), -45, 45));
    if (step === 4) angle = THREE.MathUtils.degToRad(12) * Math.cos((2 * Math.PI * t) / 1.1);
    this.swingArm.rotation.z = angle;
    this.swingArm.position.y = TOP;
    // the tape: from the knot... to the middle of the phone, in step 1
    if (step === 1) {
      const top = TOP, bottom = TOP + middle; // from the knot at the pivot to the middle of the phone
      const grow = ease(st / 1.2);
      const h = (top - bottom) * grow;
      this.ruler.scale.set(1, Math.max(0.001, h), 1);
      this.ruler.position.set(0.42, top - h / 2, 0.05);
    }
    // labels
    const keep: string[] = [];
    const world = (v: THREE.Vector3) => this.model.localToWorld(v.clone());
    if (step === 0) { this.label('pouch', 'pouch: two strings, so it cannot spin', world(new THREE.Vector3(0.62, TOP + middle - 0.1, 0))); keep.push('pouch'); }
    if (step === 1) { this.label('len', `L = ${this.lengthCm} cm`, world(new THREE.Vector3(0.82, TOP + middle / 2, 0)), 'big'); this.label('mid', 'to the MIDDLE of the phone', world(new THREE.Vector3(-0.55, TOP + middle, 0))); this.label('top', 'from the top knot', world(new THREE.Vector3(-0.5, TOP, 0))); keep.push('len', 'mid', 'top'); }
    if (step === 2) { this.label('rod', 'a broom across two chairs', world(new THREE.Vector3(0, TOP + 0.22, 0))); keep.push('rod'); }
    if (step === 3) { const deg = Math.round(Math.abs(THREE.MathUtils.radToDeg(angle))); this.label('ang', `${deg}°  ${deg <= 15 ? '✓ good' : 'too wide'}`, world(new THREE.Vector3(0, TOP - 1.28, 0)), deg <= 15 ? 'ok big' : 'bad big'); keep.push('ang'); }
    if (step === 4) { this.label('hf', 'I start measuring by myself', world(new THREE.Vector3(0, TOP + 0.25, 0))); keep.push('hf'); }
    this.hideLabels(keep);
    this.renderer.render(this.scene, this.cam);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('deviceorientation', this.onOrient);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.video?.remove();
    for (const d of this.labels.values()) d.remove();
    this.scene.traverse((o: any) => { o.geometry?.dispose?.(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: any) => { m.map?.dispose?.(); m.dispose?.(); }); } });
    this.renderer?.dispose(); this.renderer?.domElement.remove(); this.renderer = null;
  }
}
