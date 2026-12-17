// The Lime Water Lab's AR view. The camera's live video is the background; a transparent three.js layer on top draws a
// virtual lab bench that the phone's orientation sensor keeps fixed in space (overlay AR with orientation tracking: NOT
// plane-tracked, no ARCore). The rules live in world.ts; this file draws them and feeds them hands, touches or the demo.
import * as THREE from 'three';
import { Bubbles, Cloud, Droplets, Molecules, Ribbon, Ripples, Shock } from './effects';
import { Anchor, Brightness, placeBench } from './anchor';
import { VesselNode, makeBench, makeFilter, makeRack, makeRod, makeSpatula, makeStand, makeStopper, makeTube, setFold } from './build';
import { Label, NEON, disposeTextures } from './materials';
import type { Recipes, VesselId } from './recipes';
import { QualityGovernor, budget } from '../governor';
import { HandPointers, BONE_PAIRS, type Skeleton } from '../handpointers';
import { LimeHandTracker } from '../handtracker';
import { fresh, step as reactStep, type LimeState } from '../reaction';
import { turn, World, type Phase, type Pointer, type Prop, type SceneEvent } from '../world';
import type { VesselKind } from '../liquids';
import { EQ_CLEAR, EQ_FORM, show as showEq } from '../chem';

export type InputMode = 'hand' | 'touch' | 'demo';
export type HandStatus = 'off' | 'loading' | 'ready' | 'seen' | 'grip' | 'lost' | 'unavailable' | 'slow';
export type SceneOpts = { recipes: Recipes; basic: boolean; onEvent: (e: SceneEvent) => void; onStatus?: (s: { hands: HandStatus; mode: InputMode; quality: number }) => void };
export type Stats = { fps: number; p95: number; quality: number; objects: number; geometries: number; textures: number; calls: number; triangles: number; hand: { ms: number; source: string; delegate: string } };

const FOV = 55, BENCH_DIST = 0.5;
/** the bench is drawn at this fraction of life size, so the whole of it fits on a portrait screen half a metre away */
const BENCH_SCALE = 0.4, LABEL_K = 0.55 / BENCH_SCALE;
const KIND: Record<VesselId, VesselKind> = { beaker: 'beaker', flask: 'flask', tube: 'tube', funnel: 'funnel', jar: 'bottle', bottle: 'bottle' };

export class LimeScene {
  readonly scene = new THREE.Scene(); readonly cam = new THREE.PerspectiveCamera(FOV, 1, 0.02, 6);
  readonly root = new THREE.Group(); readonly anchor = new Anchor(); readonly brightness = new Brightness();
  world!: World; phase: Phase = 'prepare'; mode: InputMode = 'touch';
  breath: LimeState = fresh(); gen: LimeState = fresh(); air: LimeState = fresh();
  tracker: LimeHandTracker | null = null; video: HTMLVideoElement | null = null;
  /** touch mode's tilt control, 0..1, and whether the phone's own tilt drives it */
  touchTilt = 0; gyroTilt = false;
  /** the breath (0..1) and where the gas comes from, set by the screen from the microphone or the demo */
  breathIntensity = 0;
  timelapse = false; benchPlaced = false;

  private renderer: THREE.WebGLRenderer | null = null; private el!: HTMLElement; private hud: HTMLCanvasElement | null = null; private stream: MediaStream | null = null;
  private nodes = new Map<string, VesselNode>(); private tools = new Map<string, THREE.Object3D>(); private labels = new Map<string, Label>(); private extras: THREE.Object3D[] = [];
  private droplets!: Droplets; private ribbon!: Ribbon; private ripples!: Ripples; private shock!: Shock;
  private bubblesA!: Bubbles; private bubblesB!: Bubbles; private cloudA!: Cloud; private cloudB!: Cloud; private cloudC!: Cloud; private cloudBeaker!: Cloud; private molecules!: Molecules;
  private paper: THREE.Object3D | null = null; private straw: { obj: THREE.Object3D; curve: THREE.CatmullRomCurve3 } | null = null; private delivery: { obj: THREE.Object3D; curve: THREE.CatmullRomCurve3 } | null = null;
  private equation = new Label(NEON.lime, 0.2 * LABEL_K);
  private raf = 0; private last = 0; private acc = 0; private time = 0; private frames: number[] = []; private governor = new QualityGovernor(); private level = 3; private stopped = false;
  private hands = new HandPointers(true); private skeletons: Skeleton[] = []; private handPointers: Pointer[] = []; private touch: Pointer = { id: 'touch', p: new THREE.Vector3(), grip: false, roll: 0, seen: false };
  private demoPointer: Pointer | null = null; private demoDriver: ((t: number, w: World, scene: LimeScene) => Pointer | null) | null = null; private demoT = 0;
  private handStatus: HandStatus = 'off'; private zoomT = 0; private zoomTarget = 0; private tapAt = 0; private tapXY = [0, 0];
  private raycaster = new THREE.Raycaster(); private tmp = new THREE.Vector3(); private events = new Set<string>(); private grabbedPhase = false;
  private lightH = new THREE.HemisphereLight('#cfe9ff', '#1a2030', 1.0); private lightD = new THREE.DirectionalLight('#ffffff', 1.4); private lightP = new THREE.PointLight('#22e0ff', 0.6, 1.2);

  constructor(private o: SceneOpts) {}

  // ================================================================ mounting
  async mount(el: HTMLElement): Promise<{ camera: boolean }> {
    this.el = el; let camera = false;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      const v = document.createElement('video'); v.autoplay = v.muted = v.playsInline = true; v.setAttribute('playsinline', ''); v.className = 'ar-video'; v.srcObject = this.stream;
      el.appendChild(v); await v.play().catch(() => {}); this.video = v; camera = true;
    } catch { el.classList.add('no-camera'); }
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(2, devicePixelRatio)); r.domElement.className = 'ar-canvas'; el.appendChild(r.domElement); this.renderer = r;
    this.hud = document.createElement('canvas'); this.hud.className = 'ar-hud'; el.appendChild(this.hud);
    this.scene.add(this.lightH, this.lightD, this.lightP, this.root); this.lightD.position.set(0.5, 1.2, 0.8); this.scene.add(this.cam);
    const b = budget(this.level);
    this.droplets = new Droplets(300); this.ribbon = new Ribbon(); this.ripples = new Ripples(); this.shock = new Shock();
    this.bubblesA = new Bubbles(b.bubbles + 30, b.fresnel); this.bubblesB = new Bubbles(60, b.fresnel);
    this.cloudA = new Cloud(1100); this.cloudB = new Cloud(400); this.cloudC = new Cloud(300); this.cloudBeaker = new Cloud(300);
    this.molecules = new Molecules(12, this.o.recipes.lattice);
    this.root.add(this.droplets.mesh, this.ribbon.line, this.ripples.group, this.shock.mesh, this.bubblesA.mesh, this.bubblesB.mesh, this.cloudA.mesh, this.cloudB.mesh, this.cloudC.mesh, this.cloudBeaker.mesh, this.molecules.group, this.equation.sprite);
    this.anchor.start(); this.resize();
    window.addEventListener('resize', this.onResize); window.addEventListener('visibilitychange', this.onVis);
    const c = r.domElement; c.addEventListener('pointerdown', this.onDown); c.addEventListener('pointermove', this.onMove); c.addEventListener('pointerup', this.onUp); c.addEventListener('pointercancel', this.onUp);
    if (!this.anchor.tracking) this.anchor.setFixed(-38, 0);
    this.placeNow();
    this.last = performance.now(); this.loop();
    return { camera };
  }
  private onResize = () => this.resize();
  private onVis = () => { if (document.hidden) { cancelAnimationFrame(this.raf); this.raf = 0; } else if (!this.raf && !this.stopped) { this.last = performance.now(); this.loop(); } };
  private resize() {
    if (!this.renderer) return; const w = this.el.clientWidth || innerWidth, h = this.el.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.baseFov = w / h < 0.8 ? 62 : FOV; this.cam.fov = this.baseFov; this.cam.updateProjectionMatrix();
    if (this.hud) { this.hud.width = w; this.hud.height = h; }
  }

  // ================================================================ placing the bench
  /** Put the bench where the phone points (about half a metre away, a table's height below the eye). */
  placeNow() {
    this.cam.quaternion.copy(this.anchor.quat); const f = this.tmp.set(0, 0, -1).applyQuaternion(this.anchor.quat), p = placeBench(f, BENCH_DIST);
    this.root.position.set(p.x, p.y, p.z); this.root.rotation.y = p.yaw; this.root.scale.setScalar(BENCH_SCALE); this.benchY = 0; this.benchPlaced = true;
    if (this.world) this.setPhase(this.phase, true);
  }
  /** the bench top in the bench's own frame (the frame itself sits at the table's height) */
  benchY = 0; private baseFov = FOV;

  // ================================================================ phases: what is on the bench
  setPhase(phase: Phase, force = false) {
    if (phase === this.phase && this.world && !force) return;
    this.phase = phase; this.clearProps(); this.events.clear();
    this.world = new World(this.o.recipes, this.benchY, (e) => { this.events.add(e); this.fireEvent(e); });
    const w = this.world, rack = this.o.recipes.rack, V = (x: number, z: number) => new THREE.Vector3(x, this.benchY, z);
    const bench = makeBench(this.o.recipes); bench.position.y = this.benchY; this.extras.push(bench); this.root.add(bench);
    const stand = makeStand(this.o.recipes); stand.position.copy(V(-0.24, -0.15)); this.extras.push(stand); this.root.add(stand);
    this.label('stand', 'retort stand', stand.position.clone().add(new THREE.Vector3(0, 0.36, 0)), NEON.cyan, 0.13);
    w.rackPos.copy(V(0.1, -0.08)); w.rackVisible = phase === 'setup' || phase === 'blow' || phase === 'zoom' || phase === 'control';
    if (w.rackVisible) { const r = makeRack(this.o.recipes); r.position.copy(w.rackPos); this.extras.push(r); this.root.add(r); }
    if (phase === 'prepare') {
      const jar = this.addVessel('jar', 'jar', V(0.17, 0.02)); jar.vessel!.fill(40, {}, 0); this.jarPowder();
      this.addVessel('beaker', 'beaker', V(0.05, 0.04)).vessel!.fill(150);
      this.addVessel('flask', 'flask', V(-0.1, 0.02));
      this.addVessel('funnel', 'funnel', V(-0.2, 0.1));
      this.addTool('rod', makeRod(this.o.recipes), V(0.1, 0.14)); this.addTool('spatula', makeSpatula(this.o.recipes), V(0.2, 0.11));
      this.paper = makeFilter(this.o.recipes); this.paper.visible = false; this.root.add(this.paper);
    } else {
      const flask = this.addVessel('flask', 'flask', V(-0.16, 0.05)); flask.vessel!.fill(100, { lime: 1 });
      const tube = this.addVessel('tube', 'tube', phase === 'setup' ? V(0.12, 0.08) : w.rackHole(1).setY(w.tubeSeatY()));
      this.world.bench.transfer(flask.vessel!, tube.vessel!, 15);
      if (phase !== 'setup') { tube.placed = 'rack:1'; }
      const strawObj = this.makeStraw(); this.tools.set('straw', strawObj.obj); this.root.add(strawObj.obj); this.straw = strawObj;
      const sp = w.tool('straw', 'straw', phase === 'setup' ? V(-0.04, 0.12) : tube.pos.clone().add(new THREE.Vector3(0, 0.004, 0)), 0.05);
      if (phase !== 'setup') sp.placed = 'tube';
      if (phase === 'control') this.controlSetup();
      if (phase === 'setup') { w.vessel('tube2', 'tube', 'tube', V(0, 0)).visible = false; w.props.delete('tube2'); w.bench.vessels.delete('tube2'); }
    }
    this.syncAll(0);
  }
  private addVessel(id: string, rid: VesselId, pos: THREE.Vector3): Prop {
    const p = this.world.vessel(id, rid, KIND[rid], pos), node = new VesselNode(id, this.o.recipes.vessels[rid], p.shape!, p.vessel!, budget(this.level).fresnel);
    node.setShadowY(this.benchY); this.nodes.set(id, node); this.root.add(node.group, ...node.worldParts());
    const l = this.label(id, id, pos.clone(), NEON.cyan, 0.11); l.set(NAMES[id] ?? id); return p;
  }
  private addTool(id: string, obj: THREE.Object3D, pos: THREE.Vector3) { const kind = id as 'rod' | 'spatula'; this.world.tool(id, kind, pos, id === 'rod' ? 0.06 : 0.05); this.tools.set(id, obj); this.root.add(obj); }
  private makeStraw() { const { mesh, curve } = makeTube(this.o.recipes.straw, this.o.recipes.tubeR, '#ffd2e6'); const g = new THREE.Group(); g.add(mesh); return { obj: g as THREE.Object3D, curve }; }
  private jarPowder() { const n = this.nodes.get('jar'); if (!n) return; this.world.get('jar')!.vessel!.fill(0); }
  private label(id: string, text: string, at: THREE.Vector3, color: string, w: number) { let l = this.labels.get(id); if (!l) { l = new Label(color, w * LABEL_K); l.sprite.position.copy(at); this.labels.set(id, l); this.root.add(l.sprite); } l.set(text, color); return l; }
  private controlSetup() {
    const w = this.world, V = (x: number, z: number) => new THREE.Vector3(x, this.benchY, z), r = this.o.recipes;
    const t1 = w.get('tube')!; t1.vessel!.contents = { ml: 15, solidG: 0, props: { cloud: this.breath.turbidity, lime: Math.max(0, 1 - this.breath.dose), acid: 0 } };
    t1.pos.copy(w.rackHole(0)).setY(w.tubeSeatY()); t1.placed = 'rack:0'; this.nodes.get('tube')!.group.position.copy(t1.pos);
    for (const [id, k] of [['tube2', 1], ['tube3', 2]] as const) { const p = this.addVessel(id, 'tube', w.rackHole(k).setY(w.tubeSeatY())); p.vessel!.fill(15, { lime: 1 }); p.placed = `rack:${k}`; p.interactive = false; }
    this.world.get('tube')!.interactive = false; this.world.get('flask')!.visible = false; this.nodes.get('flask')!.group.visible = false; this.hideNodeParts('flask');
    this.world.get('straw')!.visible = false; this.tools.get('straw')!.visible = false;
    const gen = this.addVessel('genflask', 'flask', V(-0.14, -0.01)); gen.vessel!.contents = { ml: 0, solidG: 5, props: { cloud: 0, lime: 0, acid: 0 } }; gen.interactive = false;
    this.addVessel('bottle', 'bottle', V(-0.02, 0.1)).vessel!.fill(40, { acid: 1 });
    const stop = makeStopper(r); stop.position.set(-0.14, this.benchY + r.vessels.flask.lip.y - 0.004, -0.01); this.extras.push(stop); this.root.add(stop);
    const gm = this.world.mouthWorld(gen), t2 = this.world.mouthWorld(this.world.get('tube2')!);
    const top = Math.max(gm.y, t2.y) + 0.05, pts: [number, number, number][] = [[gm.x, gm.y, gm.z], [gm.x, top - 0.02, gm.z], [gm.x + 0.02, top, gm.z], [t2.x - 0.02, top, t2.z], [t2.x, top - 0.02, t2.z], [t2.x, t2.y - 0.05, t2.z]];
    const tb = makeTube(pts, r.tubeR, '#cfeaf5'); this.delivery = { obj: tb.mesh, curve: tb.curve }; this.extras.push(tb.mesh); this.root.add(tb.mesh);
    this.label('rackA', 'your breath', w.rackHole(0).add(new THREE.Vector3(0, 0.2, 0)), NEON.magenta, 0.12); this.label('rackB', 'vinegar + soda', w.rackHole(1).add(new THREE.Vector3(0, 0.2, 0)), NEON.amber, 0.12); this.label('rackC', 'plain air', w.rackHole(2).add(new THREE.Vector3(0, 0.2, 0)), NEON.cyan, 0.12);
  }
  private hideNodeParts(id: string) { const n = this.nodes.get(id); if (!n) return; n.group.visible = false; for (const p of n.worldParts()) p.visible = false; this.labels.get(id)?.sprite.removeFromParent(); }
  private clearProps() {
    for (const n of this.nodes.values()) { this.root.remove(n.group, ...n.worldParts()); disposeTree(n.group); for (const p of n.worldParts()) disposeTree(p); }
    this.nodes.clear();
    for (const t of this.tools.values()) { this.root.remove(t); disposeTree(t); } this.tools.clear();
    for (const e of this.extras) { this.root.remove(e); disposeTree(e); } this.extras.length = 0;
    for (const l of this.labels.values()) { this.root.remove(l.sprite); l.dispose(); } this.labels.clear();
    if (this.paper) { this.root.remove(this.paper); disposeTree(this.paper); this.paper = null; }
    this.straw = null; this.delivery = null; this.bubblesA.clear(); this.bubblesB.clear();
  }

  // ================================================================ events from the world
  private fireEvent(e: SceneEvent) { this.o.onEvent(e); if (e === 'stirred' || e === 'filtered' || e === 'funnel_on') this.shock.fire(this.focusPoint(), NEON.lime); }
  private focusPoint() { const p = this.world.get('beaker')?.pos ?? new THREE.Vector3(0, this.benchY, 0); return new THREE.Vector3(p.x, this.benchY + 0.002, p.z); }
  emitSceneEvent(e: SceneEvent) { this.o.onEvent(e); }

  // ================================================================ input
  private onDown = (ev: PointerEvent) => {
    (ev.target as Element).setPointerCapture?.(ev.pointerId); this.tapAt = performance.now(); this.tapXY = [ev.clientX, ev.clientY];
    this.touchTo(ev); this.touch.seen = true; this.touch.grip = this.mode !== 'demo' && this.nearProp(this.touch.p);
  };
  private onMove = (ev: PointerEvent) => { if (this.touch.seen) this.touchTo(ev); };
  private onUp = (ev: PointerEvent) => {
    const tap = performance.now() - this.tapAt < 260 && Math.hypot(ev.clientX - this.tapXY[0]!, ev.clientY - this.tapXY[1]!) < 12 && !this.touch.grip;
    this.touch.grip = false; this.touch.seen = false; if (tap && this.zoomT < 0.1) this.placeNow();
  };
  private touchTo(ev: PointerEvent) { const r = this.renderer!.domElement.getBoundingClientRect(); this.touch.p.copy(this.benchPoint(ev.clientX - r.left, ev.clientY - r.top, 1)); }
  private nearProp(p: THREE.Vector3) { for (const o of this.world.props.values()) if (o.visible && o.interactive && !o.heldBy && new THREE.Vector3(o.pos.x, o.pos.y + o.centreY, o.pos.z).distanceTo(p) < o.grabR + 0.03) return true; return false; }
  /** A pixel of the screen → a point on the bench frame, on the plane `BENCH_DIST / depth` in front of the camera. */
  benchPoint(px: number, py: number, depth: number, out = new THREE.Vector3()) {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.raycaster.setFromCamera(new THREE.Vector2((px / w) * 2 - 1, -(py / h) * 2 + 1), this.cam);
    const fwd = this.tmp.set(0, 0, -1).applyQuaternion(this.cam.quaternion), dist = Math.min(0.9, Math.max(0.25, BENCH_DIST / depth)), dir = this.raycaster.ray.direction;
    out.copy(this.cam.position).addScaledVector(dir, dist / Math.max(0.2, dir.dot(fwd))); return this.root.worldToLocal(out);
  }
  /** The video fills the element like object-fit: cover; image fractions → element pixels. */
  private toScreen = (x: number, y: number) => {
    const v = this.video, w = this.el.clientWidth, h = this.el.clientHeight; if (!v || !v.videoWidth) return { x: x * w, y: y * h };
    const s = Math.max(w / v.videoWidth, h / v.videoHeight), ox = (w - v.videoWidth * s) / 2, oy = (h - v.videoHeight * s) / 2; return { x: ox + x * v.videoWidth * s, y: oy + y * v.videoHeight * s };
  };

  setMode(m: InputMode) { this.mode = m; if (m !== 'hand') { this.handPointers = []; this.skeletons = []; } this.status(); }
  /** Start hand tracking (loads the model; resolves false if this phone cannot run it). */
  async startHands(onProgress?: (p: { loaded: number; total: number }) => void): Promise<boolean> {
    this.handStatus = 'loading'; this.status();
    try {
      const t = this.tracker ?? (this.tracker = new LimeHandTracker()); await t.load(onProgress);
      t.onHands = (hands) => { this.handsIn(hands); };
      if (this.video) t.start(this.video); this.handStatus = 'ready'; this.mode = 'hand'; this.status(); return true;
    } catch (e) { console.warn('[lime] hands unavailable', e); this.handStatus = 'unavailable'; this.mode = 'touch'; this.status(); return false; }
  }
  private handsIn(hands: import('../handtracker').RawHand[]) {
    if (this.mode !== 'hand') return;
    const t = performance.now() / 1000;
    const r = this.hands.update(hands, t, this.toScreen, (px, py, d) => this.benchPoint(px, py, d, new THREE.Vector3()));
    this.handPointers = r.pointers; this.skeletons = r.skeletons;
    const any = r.pointers.some((p) => p.seen), grip = r.pointers.some((p) => p.seen && p.grip);
    this.handStatus = grip ? 'grip' : any ? 'seen' : this.handStatus === 'grip' || this.handStatus === 'seen' ? 'lost' : this.handStatus; this.status();
    if (this.tracker?.governor.tooSlow) { this.handStatus = 'slow'; this.tracker.dispose(); this.tracker = null; this.setMode('touch'); }
  }
  /** A scripted hand: the same pointer interface, driven by a function of time. */
  setDemo(driver: ((t: number, w: World, scene: LimeScene) => Pointer | null) | null) { this.demoDriver = driver; this.demoT = 0; if (driver) this.setMode('demo'); else if (this.mode === 'demo') this.setMode('touch'); }
  private status() { this.o.onStatus?.({ hands: this.handStatus, mode: this.mode, quality: this.level }); }
  /** 0 = follow the phone, up to 1 = the full zoom into the tube */
  setZoom(k: boolean | number) { this.zoomTarget = typeof k === 'boolean' ? (k ? 1 : 0) : k; }
  get zooming() { return this.zoomT > 0.5; }

  // ================================================================ the frame
  private loop = () => {
    if (this.stopped) return; this.raf = requestAnimationFrame(this.loop);
    const now = performance.now(); let dt = (now - this.last) / 1000; this.last = now; this.acc += dt; if (this.acc < 1 / 31) return; dt = Math.min(0.1, this.acc); this.acc = 0;
    const t0 = performance.now(); this.frame(dt, now); const ms = performance.now() - t0; this.frames.push(dt * 1000); if (this.frames.length > 180) this.frames.shift();
    if (this.governor.frame(dt * 1000)) this.degrade();
    void ms;
  };
  private degrade() {
    this.level = this.governor.level; const b = budget(this.level); this.bubblesA.setFresnel(b.fresnel); for (const n of this.nodes.values()) n.setFresnel(b.fresnel); this.status();
  }
  private pointers(): Pointer[] {
    const list: Pointer[] = [];
    if (this.touch.seen) { this.touch.roll = this.gyroTilt ? Math.max(0, (this.anchor.roll * Math.PI) / 180) * 1.0 : this.touchTilt * 2.0; list.push(this.touch); }
    if (this.mode === 'hand') list.push(...this.handPointers);
    if (this.mode === 'demo' && this.demoDriver) { const p = this.demoDriver(this.demoT, this.world, this); this.demoPointer = p; if (p) list.push(p); }
    return list;
  }
  private frame(dt: number, nowMs: number) {
    this.time += dt; this.demoT += dt;
    this.anchor.update(dt); this.brightness.update(dt, this.video);
    const light = this.brightness.light; this.lightH.intensity = 0.9 * light; this.lightD.intensity = 1.3 * light; this.lightP.intensity = 0.5;
    // the zoom: the camera dollies to the tube and looks at it; otherwise it follows the phone
    this.zoomT += (this.zoomTarget - this.zoomT) * (1 - Math.exp(-dt * 2.6)); const z = this.zoomT;
    const tube = this.world.get('tube'), tubeWorld = tube ? this.root.localToWorld(this.world.mouthWorld(tube).clone().add(new THREE.Vector3(0, -0.075, 0))) : new THREE.Vector3(0, this.benchY, -0.5);
    this.cam.quaternion.copy(this.anchor.quat);
    if (z > 0.001) {
      // lens-style dolly: the camera slides toward the tube and turns to look at it; the further it goes the closer the view
      const dist = tubeWorld.length(), dmin = 0.17, aim = tubeWorld.clone().add(new THREE.Vector3(0, -0.035 * z, 0)), look = new THREE.Matrix4().lookAt(this.cam.position.set(0, 0, 0), aim, new THREE.Vector3(0, 1, 0));
      this.cam.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(look), Math.min(1, z * 1.4));
      this.cam.position.copy(tubeWorld).multiplyScalar(z * (1 - dmin / dist)); this.cam.fov = this.baseFov - 20 * z; this.cam.updateProjectionMatrix();
    } else { this.cam.position.set(0, 0, 0); if (this.cam.fov !== this.baseFov) { this.cam.fov = this.baseFov; this.cam.updateProjectionMatrix(); } }
    this.cam.updateMatrixWorld(true);
    // rules
    const ptrs = this.pointers(); this.world.step(dt, nowMs, ptrs);
    this.react(dt);
    this.syncAll(dt);
    this.effects(dt, light);
    this.drawHud(); this.renderer!.render(this.scene, this.cam);
  }

  // ---- the reactions (phase by phase)
  private react(dt: number) {
    const w = this.world;
    if (this.phase === 'blow' || this.phase === 'zoom') {
      const tube = w.get('tube')!, I = this.breathIntensity; const before = this.breath;
      this.breath = reactStep(this.breath, 'breath', I, dt);
      tube.vessel!.contents.props.cloud = this.breath.turbidity; tube.vessel!.contents.props.lime = this.breath.lime;
      if (!this.events.has('cloud') && this.breath.turbidity > 0.9) { this.events.add('cloud'); this.o.onEvent('cloud'); this.shock.fire(this.tubeTop(tube), NEON.lime); }
      if (!this.events.has('cleared') && this.breath.stage === 3 && this.breath.turbidity < 0.04 && before.peak > 0.5) { this.events.add('cleared'); this.o.onEvent('cleared'); this.shock.fire(this.tubeTop(tube), NEON.cyan); }
    }
    if (this.phase === 'control') {
      const gen = w.get('genflask'), t2 = w.get('tube2'), t3 = w.get('tube3'), t1 = w.get('tube');
      if (gen && t2 && t3 && t1) {
        // vinegar on baking soda makes CO2 while both are there; the gas goes by the tube into tube 2
        const c = gen.vessel!.contents; let intensity = 0;
        if (c.ml > 0.01 && c.solidG > 0) { const used = w.bench.consume(gen.vessel!, Math.min(5 * dt, c.ml)); gen.vessel!.contents = { ...gen.vessel!.contents, solidG: Math.max(0, gen.vessel!.contents.solidG - used * 0.06) }; intensity = Math.min(1, used / (5 * dt)); }
        this.genIntensity = intensity; this.gen = reactStep(this.gen, 'generated', intensity, dt);
        t2.vessel!.contents.props.cloud = this.gen.turbidity; t2.vessel!.contents.props.lime = this.gen.lime;
        this.air = reactStep(this.air, 'air', 1, dt * (this.timelapse ? 60 : 1)); t3.vessel!.contents.props.cloud = this.air.turbidity; t3.vessel!.contents.props.lime = this.air.lime;
        t1.vessel!.contents.props.cloud = this.breath.turbidity;
        if (!this.events.has('generated_cloud') && this.gen.turbidity > 0.9) { this.events.add('generated_cloud'); this.o.onEvent('generated_cloud'); this.shock.fire(this.tubeTop(t2), NEON.amber); }
      }
    }
  }
  genIntensity = 0;
  private tubeTop(p: Prop) { return this.world.mouthWorld(p).clone().setY(this.benchY + 0.002 + 0); }

  // ---- placing every node from the world
  private syncAll(dt: number) {
    const w = this.world, light = this.brightness.light;
    for (const [id, node] of this.nodes) {
      const p = w.get(id); if (!p || !p.visible) { node.group.visible = false; continue; }
      node.group.position.copy(p.pos); node.tilt = p.tilt; node.group.visible = true;
      node.update(this.time, light, p.vessel!.contents.props, w.surfaceY(p), BENCH_SCALE, this.root.position.y);
      const l = this.labels.get(id); if (l) { const top = this.world.mouthWorld(p); l.sprite.position.set(p.pos.x, top.y + 0.045, p.pos.z); l.set(`${NAMES[id] ?? id}${p.vessel!.ml > 0.5 ? `\n${p.vessel!.ml.toFixed(0)} mL` : ''}`, p.heldBy ? NEON.amber : NEON.cyan); l.sprite.visible = this.zoomT < 0.3; }
    }
    // tools: lying on the bench until held; then vertical (rod), tip down (spatula), upright (straw)
    for (const [id, obj] of this.tools) {
      const p = w.get(id); if (!p) continue; obj.visible = p.visible; const held = !!p.heldBy || !!p.placed, k = 1 - Math.exp(-dt * 12);
      if (id === 'rod') { const len = this.o.recipes.rod.len; const tgt = held ? new THREE.Vector3(p.pos.x, p.pos.y + len / 2, p.pos.z) : new THREE.Vector3(p.pos.x, this.benchY + this.o.recipes.rod.r, p.pos.z); obj.position.lerp(tgt, dt === 0 ? 1 : k); obj.rotation.z += ((held ? 0 : Math.PI / 2) - obj.rotation.z) * (dt === 0 ? 1 : k); }
      if (id === 'spatula') { const tgt = held ? new THREE.Vector3(p.pos.x, p.pos.y + 0.036, p.pos.z) : new THREE.Vector3(p.pos.x, this.benchY + 0.002, p.pos.z); obj.position.lerp(tgt, dt === 0 ? 1 : k); obj.rotation.z += ((held ? Math.PI - p.tilt * 0.9 : Math.PI / 2) - obj.rotation.z) * (dt === 0 ? 1 : k); obj.getObjectByName('pile')!.visible = !!p.loaded; }
      if (id === 'straw') { const tgt = held ? new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z) : new THREE.Vector3(p.pos.x, this.benchY + 0.004, p.pos.z); obj.position.lerp(tgt, dt === 0 ? 1 : k); obj.rotation.z += ((held ? 0 : Math.PI / 2) - obj.rotation.z) * (dt === 0 ? 1 : k); }
    }
    if (this.paper) { const f = w.get('funnel'); this.paper.visible = w.paperOn && !!f; if (f && this.paper.visible) { this.paper.position.set(f.pos.x, f.pos.y + 0.082, f.pos.z); setFold(this.paper, w.paperFold); const res = this.paper.getObjectByName('residue'); if (res) res.visible = f.vessel!.contents.solidG > 0.01; } }
    // the equation panel
    const eq = this.world && this.phase !== 'prepare' && this.phase !== 'setup' ? (this.breath.stage >= 2 ? EQ_CLEAR : EQ_FORM) : null;
    this.equation.sprite.visible = !!eq && this.zoomT < 0.3; if (eq) { this.equation.set(showEq(eq)); this.equation.sprite.position.set(0.1, this.benchY + 0.27, -0.14); }
  }

  // ---- the effects
  private effects(dt: number, light: number) {
    const w = this.world, b = budget(this.level);
    // pour streams and drips
    const s = w.streams[0];
    for (const st of w.streams) { if (st.kind === 'pour') this.droplets.emit(st.origin, st.vel, Math.min(260, 40 + st.flow * 5), dt, 0.04); else this.droplets.emit(st.origin, st.vel, Math.min(30, st.flow * 3), dt, 0.01); }
    if (s && s.kind === 'pour') this.ribbon.set(s.origin, s.vel, Math.max(0.05, Math.sqrt(2 * Math.max(0.01, s.origin.y - s.landing.y) / 9.8)), s.flow); else this.ribbon.off();
    this.droplets.update(dt, (x, y, z) => {
      const hit = w.streams.find((q) => Math.hypot(q.landing.x - x, q.landing.z - z) < 0.045 && y <= q.landing.y + 0.004); if (!hit && y > this.benchY) return false;
      const at = hit ? hit.landing : this.tmp.set(x, this.benchY, z); this.ripples.at(this.tmp.set(at.x, at.y + 0.001, at.z), 0.012); if (Math.random() < 0.25) this.droplets.splash(this.tmp.clone(), 2); return true;
    });
    this.ripples.update(dt); this.shock.update(dt);
    // bubbles in the blowing tube (down the straw, then up) and in the generated-gas tube
    const tube = w.get('tube'), t2 = w.get('tube2');
    const showBlow = (this.phase === 'blow' || this.phase === 'zoom') && !!tube;
    if (showBlow && tube) { const tip = new THREE.Vector3(tube.pos.x, tube.pos.y + 0.02, tube.pos.z), straw = this.strawWorld(tube); this.bubblesA.update(dt, this.time, { rate: this.breathIntensity * (b.bubbles * 0.6), curve: straw, tip, surfaceY: w.surfaceY(tube), floorY: tube.pos.y, radius: 0.007, pop: (p) => this.ripples.at(p, 0.008) }); } else this.bubblesA.clear();
    if (this.phase === 'control' && t2 && this.delivery) { const tip = new THREE.Vector3(t2.pos.x, t2.pos.y + 0.02, t2.pos.z); this.bubblesB.update(dt, this.time, { rate: this.genIntensity * 36, curve: this.delivery.curve, tip, surfaceY: w.surfaceY(t2), floorY: t2.pos.y, radius: 0.007, pop: (p) => this.ripples.at(p, 0.008) }); } else this.bubblesB.clear();
    // the milk
    this.cloudFor(this.cloudA, this.phase === 'control' ? w.get('tube') : tube, this.breath, this.breathIntensity, dt, b.cloud * (this.phase === 'control' ? 0.3 : 1));
    this.cloudFor(this.cloudB, w.get('tube2') ?? null, this.gen, this.genIntensity, dt, 400); this.cloudFor(this.cloudC, w.get('tube3') ?? null, this.air, 0, dt, 300);
    const be = w.get('beaker'); if (be && be.vessel!.contents.props.cloud > 0.02) { const s2 = be.shape!; this.cloudBeaker.update(dt, this.time, { fraction: Math.min(1, be.vessel!.contents.props.cloud), origin: be.pos, y0: s2.y0, level: w.surfaceY(be) - be.pos.y, r: s2.radiusAt(0.04), tip: new THREE.Vector3(be.pos.x, be.pos.y + 0.02, be.pos.z), activity: w.swirl, cam: this.cam.quaternion, maxN: 300 }); } else this.cloudBeaker.update(dt, this.time, { fraction: 0, origin: this.tmp, y0: 0, level: 0, r: 0.01, tip: this.tmp, activity: 0, cam: this.cam.quaternion, maxN: 300 });
    // molecules: in the zoom
    const showMol = this.phase === 'zoom' && this.zoomT > 0.55 && !!tube; this.molecules.group.visible = showMol;
    if (showMol && tube) { const m = this.world.mouthWorld(tube); this.molecules.group.position.set(tube.pos.x, m.y - 0.07, tube.pos.z); const units = b.molecules; this.molecules.mesh.count = this.molecules.sphereCount; this.molecules.update(dt, this.time, this.breath.caco3 * 12, this.breath.stage >= 2 ? this.breath.bicarbonate * 12 : 0); void units; }
    for (const n of this.nodes.values()) n.setGlassFade(this.nodes.get('tube') === n ? 1 - 0.7 * this.zoomT : 1 - 0.95 * this.zoomT);
    this.root.children.forEach((c) => { if (c !== this.molecules.group && c.userData.hideInZoom) c.visible = this.zoomT < 0.4; });
    void light;
  }
  private strawWorld(tube: Prop): THREE.Curve<THREE.Vector3> | null {
    if (!this.straw) return null; const s = this.world.get('straw'); if (!s || s.placed !== 'tube') return null;
    const pts = this.o.recipes.straw.map(([x, y, z]) => new THREE.Vector3(x + s.pos.x, y + s.pos.y, z + s.pos.z)); void tube; return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.4);
  }
  private cloudFor(c: Cloud, p: Prop | null | undefined, st: LimeState, activity: number, dt: number, maxN: number) {
    if (!p || !p.visible) { c.update(dt, this.time, { fraction: 0, origin: this.tmp, y0: 0, level: 0, r: 0.01, tip: this.tmp, activity: 0, cam: this.cam.quaternion, maxN: 1 }); return; }
    const s = p.shape!, tip = new THREE.Vector3(p.pos.x, p.pos.y + 0.02, p.pos.z);
    c.update(dt, this.time, { fraction: st.caco3, origin: p.pos, y0: s.y0, level: this.world.surfaceY(p) - p.pos.y, r: s.radiusAt(0.05), tip, activity, cam: this.cam.quaternion, maxN });
  }

  // ---- the neon hand skeleton, drawn over everything
  private drawHud() {
    const c = this.hud; if (!c) return; const g = c.getContext('2d')!; g.clearRect(0, 0, c.width, c.height);
    if (this.mode !== 'hand') return; g.lineCap = 'round';
    for (const sk of this.skeletons) {
      const col = sk.grip ? NEON.lime : NEON.cyan; g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 14; g.lineWidth = 3;
      g.beginPath(); for (const [a, b] of BONE_PAIRS) { g.moveTo(sk.pts[a]!.x, sk.pts[a]!.y); g.lineTo(sk.pts[b]!.x, sk.pts[b]!.y); } g.stroke();
      g.fillStyle = '#fff'; for (const p of sk.pts) { g.beginPath(); g.arc(p.x, p.y, 3, 0, 6.3); g.fill(); }
    }
  }

  // ================================================================ helpers for the screens
  /** "Do it for me": bring the bench to the state a student would have reached, so the lesson never stalls. */
  autofill() {
    const w = this.world;
    if (this.phase === 'prepare') {
      const be = w.get('beaker')!, fl = w.get('flask')!, fu = w.get('funnel')!, sp = w.get('spatula')!;
      if (!this.events.has('powder_added')) { be.vessel!.contents = { ...be.vessel!.contents, solidG: 0.5, props: { cloud: 1, lime: 1, acid: 0 } }; this.events.add('powder_loaded'); this.events.add('powder_added'); this.o.onEvent('powder_loaded'); this.o.onEvent('powder_added'); sp.loaded = false; }
      if (!this.events.has('stirred')) { w.stirT = 3; this.events.add('stirred'); this.o.onEvent('stirred'); }
      fu.pos.set(fl.pos.x, fl.pos.y + fl.lip!.y - 0.034, fl.pos.z); fu.placed = 'flask'; fu.vessel!.filter = true; w.paperOn = true; if (!this.events.has('funnel_on')) { this.events.add('funnel_on'); this.o.onEvent('funnel_on'); }
      w.bench.transfer(be.vessel!, fu.vessel!, 100);
    }
    if (this.phase === 'setup') {
      const tube = w.get('tube')!, st = w.get('straw')!, h = w.rackHole(1);
      tube.pos.set(h.x, w.tubeSeatY(), h.z); tube.placed = 'rack:1'; this.events.add('tube_placed'); this.o.onEvent('tube_placed');
      st.pos.set(tube.pos.x, tube.pos.y + 0.004, tube.pos.z); st.placed = 'tube'; this.events.add('straw_fixed'); this.o.onEvent('straw_fixed');
    }
    if (this.phase === 'control') { const gen = w.get('genflask'), b = w.get('bottle'); if (gen && b) w.bench.transfer(b.vessel!, gen.vessel!, 40); }
  }
  setBreath(x: number) { this.breathIntensity = Math.max(0, Math.min(1, x)); }
  resetBreath() { this.breath = fresh(); }
  get handState(): HandStatus { return this.handStatus; }

  stats(): Stats {
    const r = this.renderer, info = r?.info, f = [...this.frames].sort((a, b) => a - b); let objects = 0; this.scene.traverse(() => { objects++; });
    const mean = f.length ? f.reduce((a, b) => a + b, 0) / f.length : 33;
    return { fps: 1000 / mean, p95: f.length ? f[Math.floor(f.length * 0.95)]! : 0, quality: this.level, objects, geometries: info?.memory.geometries ?? 0, textures: info?.memory.textures ?? 0, calls: info?.render.calls ?? 0, triangles: info?.render.triangles ?? 0, hand: { ms: this.tracker?.governor.average ?? 0, source: this.tracker?.source ?? '', delegate: this.tracker?.delegate ?? '' } };
  }

  dispose() {
    this.stopped = true; cancelAnimationFrame(this.raf); this.raf = 0;
    window.removeEventListener('resize', this.onResize); window.removeEventListener('visibilitychange', this.onVis); this.anchor.stop();
    const c = this.renderer?.domElement; if (c) { c.removeEventListener('pointerdown', this.onDown); c.removeEventListener('pointermove', this.onMove); c.removeEventListener('pointerup', this.onUp); c.removeEventListener('pointercancel', this.onUp); }
    this.tracker?.dispose(); this.tracker = null; this.clearProps();
    for (const e of [this.droplets, this.ribbon, this.ripples, this.shock, this.bubblesA, this.bubblesB, this.cloudA, this.cloudB, this.cloudC, this.cloudBeaker, this.molecules]) e.dispose();
    this.equation.dispose(); disposeTextures();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose()); });
    this.stream?.getTracks().forEach((t) => t.stop()); this.video?.remove(); this.hud?.remove();
    this.renderer?.dispose(); this.renderer?.forceContextLoss(); this.renderer?.domElement.remove(); this.renderer = null;
  }
}

const NAMES: Record<string, string> = { jar: 'Ca(OH)₂ powder', beaker: 'beaker', flask: 'flask', funnel: 'funnel', tube: 'test tube', tube2: 'vinegar + soda gas', tube3: 'plain air', genflask: 'soda + stopper', bottle: 'vinegar' };
function disposeTree(o: THREE.Object3D) { o.traverse((c) => { const m = c as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose()); }); }
void turn;
