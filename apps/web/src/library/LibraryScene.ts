// The library: a round reading room the student stands in. Each subject is a bookcase around them; its books are the
// chapters (and the rest of the shelf). Physics is spotlighted, and its pendulum chapter glows, pulled out of the
// shelf, with a little pendulum swinging on top. Look around by moving the phone (deviceorientation), by dragging, or
// with the arrow buttons; tap a bookcase to open it, tap the glowing book to open the chapter.
//
// Built to be fast on a mid-range phone: every book is one instance of a single InstancedMesh, the materials are
// toon-shaded with ink outlines (back-face hulls, the books as one more InstancedMesh), there are no image files (labels and the floor are drawn on canvases), and the pixel ratio is
// capped. The loop stops when the page is hidden.
import * as THREE from 'three';
import type { Subject } from '../lib/catalog';

const R = 4.2; // the room's radius: the bookcases stand on it
const EYE = 1.6;
const BACK = 1.9; // the student stands this far behind the room's centre, so a bookcase sits inside the view
const CASE_W = 2.5, CASE_H = 2.45, CASE_D = 0.42;

export type LibraryEvents = {
  /** the bookcase in front of the student changed */
  onFocus?: (index: number) => void;
  /** a bookcase was tapped */
  onSelect?: (index: number) => void;
  /** the spotlighted chapter's glowing book was tapped */
  onChapter?: () => void;
};

/** A canvas-drawn label, as a texture. */
function labelTexture(lines: { text: string; size: number; color: string; weight?: number; stroke?: boolean }[], w = 1024, h = 300, bg?: string) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  if (bg) { g.fillStyle = INK; g.beginPath(); g.roundRect(8, 16, w - 16, h - 22, 60); g.fill(); g.fillStyle = bg; g.beginPath(); g.roundRect(8, 8, w - 16, h - 28, 60); g.fill(); g.strokeStyle = INK; g.lineWidth = 12; g.stroke(); }
  let y = 0;
  const total = lines.reduce((s, l) => s + l.size * 1.25, 0);
  y = (h - total) / 2;
  for (const l of lines) {
    g.font = `${l.weight ?? 700} ${l.size}px Fredoka, system-ui, Roboto, "Noto Sans Tamil", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'top'; g.lineJoin = 'round';
    if (l.stroke) { g.strokeStyle = INK; g.lineWidth = l.size * 0.16; g.strokeText(l.text, w / 2, y); }
    g.fillStyle = l.color; g.fillText(l.text, w / 2, y); y += l.size * 1.25;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const INK = '#1e2a3a';
/** Three flat bands of light: the cartoon look. */
function toonRamp() {
  const t = new THREE.DataTexture(new Uint8Array([110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}
const RAMP = toonRamp();
const toon = (color: string | THREE.Color, extra: Partial<THREE.MeshToonMaterialParameters> = {}) => new THREE.MeshToonMaterial({ color, gradientMap: RAMP, ...extra });
const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
/** An ink outline for a box: the same box, a little bigger, drawn from the inside in ink. */
function boxWithOutline(w: number, h: number, d: number, mat: THREE.Material, t = 0.018) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w + 2 * t, h + 2 * t, d + 2 * t), inkMat));
  return g;
}

/** A small seeded random generator: the shelves look the same every time. */
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }

export class LibraryScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(62, 1, 0.05, 40);
  private cases: THREE.Group[] = [];
  private hitBoxes: THREE.Mesh[] = [];
  private glowBook: THREE.Mesh | null = null;
  private tag: THREE.Mesh | null = null;
  private glowHalo: THREE.Mesh | null = null;
  private bob: THREE.Group | null = null;
  private motes: THREE.Points | null = null;
  private raf = 0;
  private yaw = 0; // where the student looks, radians (0 = the first bookcase)
  private targetYaw = 0;
  private pitch = 0;
  private targetPitch = 0;
  private gyro = false;
  private gyroRef: { alpha: number; yaw: number } | null = null;
  private dragging: { x: number; y: number; yaw: number; moved: boolean } | null = null;
  private focused = -1;
  private t0 = performance.now();
  private step: number;

  constructor(private canvas: HTMLCanvasElement, private subjects: Subject[], private ev: LibraryEvents = {}) {
    this.step = (2 * Math.PI) / subjects.length;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(1.75, devicePixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.background = new THREE.Color('#bfe9ff');
    this.scene.fog = new THREE.Fog('#fff2d6', 9, 18);
    this.camera.position.set(0, EYE, 0);
    this.build();
    this.resize();
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibility);
    canvas.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    this.loop();
  }

  // ---- the room
  private build() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight('#ffffff', '#ffd8a8', 1.3));
    const key = new THREE.DirectionalLight('#fff3d6', 1.6); key.position.set(2, 6, 3); s.add(key);

    // the floor: warm wooden planks, and a round rug where the student stands
    const fc = document.createElement('canvas'); fc.width = fc.height = 512;
    const fg = fc.getContext('2d')!;
    fg.fillStyle = '#e8a765'; fg.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 64) { fg.fillStyle = y % 128 ? '#df9b58' : '#eeb070'; fg.fillRect(0, y, 512, 60); fg.fillStyle = '#b8743a'; fg.fillRect(0, y + 60, 512, 4); for (let x = (y % 128) * 2; x < 512; x += 256) fg.fillRect(x, y, 4, 64); }
    const floorTex = new THREE.CanvasTexture(fc); floorTex.colorSpace = THREE.SRGBColorSpace; floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(4, 4);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R + 2, 64), new THREE.MeshBasicMaterial({ map: floorTex }));
    floor.rotation.x = -Math.PI / 2; s.add(floor);
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), toon('#ff7a59')); rug.rotation.x = -Math.PI / 2; rug.position.y = 0.01; s.add(rug);
    const rugIn = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.2, 48), new THREE.MeshBasicMaterial({ color: '#ffcc33' })); rugIn.rotation.x = -Math.PI / 2; rugIn.position.y = 0.012; s.add(rugIn);
    const rugEdge = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.56, 48), new THREE.MeshBasicMaterial({ color: INK })); rugEdge.rotation.x = -Math.PI / 2; rugEdge.position.y = 0.012; s.add(rugEdge);

    // the walls: cream, with a painted band, and a big window of sky and clouds between every two bookcases
    const wc = document.createElement('canvas'); wc.width = 1024; wc.height = 512;
    const wg = wc.getContext('2d')!;
    wg.fillStyle = '#fff2d6'; wg.fillRect(0, 0, 1024, 512);
    wg.fillStyle = '#ffd48a'; wg.fillRect(0, 400, 1024, 112); wg.fillStyle = INK; wg.fillRect(0, 396, 1024, 6);
    // a window in the half of the tile that falls between two bookcases
    const wx = 640, wy = 70, ww = 300, wh = 250;
    const sky = wg.createLinearGradient(0, wy, 0, wy + wh); sky.addColorStop(0, '#5fc8ff'); sky.addColorStop(1, '#c9efff');
    wg.fillStyle = sky; wg.beginPath(); wg.roundRect(wx, wy, ww, wh, 40); wg.fill();
    wg.fillStyle = '#ffffff'; for (const [cx, cy, r] of [[720, 160, 28], [752, 150, 34], [790, 162, 26], [840, 240, 20], [866, 232, 26]] as const) { wg.beginPath(); wg.arc(cx, cy, r, 0, Math.PI * 2); wg.fill(); }
    wg.fillStyle = '#ffcc33'; wg.beginPath(); wg.arc(880, 120, 26, 0, Math.PI * 2); wg.fill();
    wg.strokeStyle = INK; wg.lineWidth = 12; wg.beginPath(); wg.roundRect(wx, wy, ww, wh, 40); wg.stroke();
    wg.lineWidth = 8; wg.beginPath(); wg.moveTo(wx + ww / 2, wy); wg.lineTo(wx + ww / 2, wy + wh); wg.moveTo(wx, wy + wh / 2); wg.lineTo(wx + ww, wy + wh / 2); wg.stroke();
    const wallTex = new THREE.CanvasTexture(wc); wallTex.colorSpace = THREE.SRGBColorSpace; wallTex.wrapS = THREE.RepeatWrapping; wallTex.repeat.set(this.subjects.length, 1);
    // turn the texture so its window sits between the cases
    wallTex.offset.x = 0.5 / this.subjects.length - 0.04;
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.8, R + 0.8, 4.6, 72, 1, true), new THREE.MeshBasicMaterial({ map: wallTex, side: THREE.BackSide }));
    wall.position.y = 2.3; s.add(wall);

    const wood = toon('#e08e45');
    const woodEdge = toon('#c8743a');
    const bookGeo = new THREE.BoxGeometry(1, 1, 1);
    const bookMat = toon('#ffffff');

    // count the books first, so one InstancedMesh holds them all
    type Book = { m: THREE.Matrix4; c: THREE.Color };
    const books: Book[] = [];

    this.subjects.forEach((sub, i) => {
      const a = i * this.step;
      const g = new THREE.Group();
      // stand on the circle, facing the centre
      g.position.set(Math.sin(a) * R, 0, -Math.cos(a) * R);
      g.rotation.y = -a;
      const add = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material = wood) => { const b = boxWithOutline(w, h, d, m); b.position.set(x, y, z); g.add(b); return b; };
      add(0.08, CASE_H, CASE_D, -CASE_W / 2, CASE_H / 2, 0, woodEdge);
      add(0.08, CASE_H, CASE_D, CASE_W / 2, CASE_H / 2, 0, woodEdge);
      add(CASE_W, 0.08, CASE_D, 0, CASE_H, 0, woodEdge);
      add(CASE_W, 0.06, CASE_D, 0, 0.05, 0);
      add(CASE_W, CASE_H, 0.04, 0, CASE_H / 2, -CASE_D / 2, toon(new THREE.Color(sub.color).lerp(new THREE.Color('#fff2d6'), 0.65))); // back, tinted with the subject
      const boards = [0.35, 1.05, 1.75];
      for (const y of boards) add(CASE_W - 0.08, 0.05, CASE_D, 0, y, 0);

      // the books on each board, in the subject's colours
      const r = rng(17 + i * 101);
      const palette = sub.books.map((c) => new THREE.Color(c));
      const dim = 1;
      boards.forEach((y, bi) => {
        let x = -CASE_W / 2 + 0.1;
        while (x < CASE_W / 2 - 0.16) {
          const w = 0.07 + r() * 0.07, h = 0.42 + r() * 0.2, d = 0.26 + r() * 0.08;
          // leave a gap on the middle board of the spotlighted shelf, where the chapter's book is pulled out
          if (sub.spotlight && bi === 1 && x > -0.12 && x < 0.16) { x += 0.08; continue; }
          const tilt = r() < 0.06 ? (r() - 0.5) * 0.35 : 0;
          const m = new THREE.Matrix4().compose(new THREE.Vector3(x + w / 2, y + 0.025 + h / 2, 0.02), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, tilt)), new THREE.Vector3(w * 0.94, h, d));
          const col = palette[Math.floor(r() * palette.length)]!.clone().multiplyScalar(dim * (0.9 + r() * 0.2));
          books.push({ m: g.matrix.clone().multiply(m), c: col });
          (books[books.length - 1] as any).local = m; (books[books.length - 1] as any).group = g;
          x += w + 0.004;
        }
      });

      // the subject's sign above the case
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.66), new THREE.MeshBasicMaterial({
        map: labelTexture([
          { text: sub.name, size: 104, color: '#ffffff', stroke: true },
          { text: sub.spotlight ? '★ 1 lab ready ★' : 'coming soon', size: 50, color: INK, weight: 600 },
        ], 1024, 310, sub.color), transparent: true,
      }));
      sign.position.set(0, CASE_H + 0.52, 0.1); g.add(sign);

      // what a tap on the case hits
      const hit = new THREE.Mesh(new THREE.BoxGeometry(CASE_W, CASE_H + 0.9, CASE_D + 0.2), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.set(0, (CASE_H + 0.9) / 2, 0); hit.userData.index = i; g.add(hit); this.hitBoxes.push(hit);

      if (sub.spotlight) this.spotlight(g, sub.color);
      s.add(g);
      this.cases.push(g);
    });

    // every book of every case, as one InstancedMesh
    const inst = new THREE.InstancedMesh(bookGeo, bookMat, books.length);
    books.forEach((b: any, k) => {
      b.group.updateMatrix();
      inst.setMatrixAt(k, b.group.matrix.clone().multiply(b.local));
      inst.setColorAt(k, b.c);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    s.add(inst);
    // the books' ink outlines: one more InstancedMesh, each book a little bigger, drawn from the inside
    const hull = new THREE.InstancedMesh(bookGeo, inkMat, books.length);
    const tmp = new THREE.Matrix4(), bp = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    books.forEach((b: any, k) => { b.local.decompose(bp, q, sc); tmp.compose(bp, q, sc.clone().addScalar(0.028)); hull.setMatrixAt(k, b.group.matrix.clone().multiply(tmp)); });
    hull.instanceMatrix.needsUpdate = true; s.add(hull);

    // dust in the light: a few hundred slow points
    const n = 260, pos = new Float32Array(n * 3);
    const rr = rng(5);
    for (let k = 0; k < n; k++) { const a = rr() * Math.PI * 2, d = 0.8 + rr() * (R - 1); pos[k * 3] = Math.sin(a) * d; pos[k * 3 + 1] = rr() * 3.6; pos[k * 3 + 2] = -Math.cos(a) * d; }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.motes = new THREE.Points(pg, new THREE.PointsMaterial({ color: '#ffffff', size: 0.03, transparent: true, opacity: 0.7, depthWrite: false }));
    s.add(this.motes);
  }

  /** The spotlight on the Physics case: a cone of light, a pool on the floor, the chapter's glowing book pulled out
   *  of the shelf, and a little pendulum swinging on top of the case. */
  private spotlight(g: THREE.Group, color: string) {
    const spot = new THREE.SpotLight('#fff3c4', 10, 7, 0.5, 0.7, 1.2);
    spot.position.set(0, 4.4, 1.6); spot.target.position.set(0, 1.0, 0);
    g.add(spot, spot.target);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.55, 4.0, 48, 1, true), new THREE.MeshBasicMaterial({ color: '#fff7c2', transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
    cone.position.set(0, 2.4, 0.7); cone.rotation.x = -0.22; g.add(cone);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), new THREE.MeshBasicMaterial({ color: '#fff7c2', transparent: true, opacity: 0.45, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.012, 0.9); g.add(pool);

    // the chapter's book: bigger, pulled out, glowing
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.6, 0.34), toon('#ffcc33', { emissive: new THREE.Color('#ffcc33'), emissiveIntensity: 0.3 }));
    book.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.64, 0.38), inkMat));
    book.position.set(0.02, 1.05 + 0.025 + 0.29, 0.14); book.rotation.y = 0.18; book.userData.chapter = true;
    g.add(book); this.glowBook = book; this.hitBoxes.push(book);
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.3), new THREE.MeshBasicMaterial({ map: labelTexture([{ text: '▶ Simple Pendulum', size: 84, color: '#ffffff', stroke: true }], 1024, 280, '#58cc02'), transparent: true, depthTest: false }));
    tag.position.set(0.02, 1.83, 0.3); tag.renderOrder = 10; tag.userData.chapter = true;
    g.add(tag); this.tag = tag; this.hitBoxes.push(tag);
    const spine = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.2), new THREE.MeshBasicMaterial({ map: labelTexture([{ text: 'PENDULUM', size: 96, color: '#1e2a3a', weight: 700 }], 512, 200), transparent: true }));
    spine.rotation.z = Math.PI / 2; spine.position.set(0, 0, 0.172); book.add(spine);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.95), new THREE.MeshBasicMaterial({ map: this.haloTexture(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.set(0.02, 1.37, 0.05); g.add(halo); this.glowHalo = halo;

    // a small brass pendulum on top of the case
    const stand = new THREE.Group(); stand.position.set(0.85, CASE_H + 0.04, 0.05);
    const brass = toon('#ffcc33');
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.46, 0.02), brass); post.position.set(-0.14, 0.23, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.02), brass); arm.position.set(-0.07, 0.46, 0);
    stand.add(post, arm);
    const bob = new THREE.Group(); bob.position.set(0, 0.46, 0);
    const str = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.34, 0.012), new THREE.MeshBasicMaterial({ color: INK })); str.position.y = -0.17;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), toon('#ff7a59')); ball.position.y = -0.35;
    ball.add(new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 12), inkMat));
    bob.add(str, ball); stand.add(bob); g.add(stand); this.bob = bob;
  }

  private haloTexture(color: string) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(128, 128, 4, 128, 128, 128);
    grad.addColorStop(0, color + 'cc'); grad.addColorStop(0.45, color + '33'); grad.addColorStop(1, color + '00');
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  // ---- looking around
  /** Turn to a bookcase. */
  focus(index: number) {
    const n = this.subjects.length;
    const i = ((index % n) + n) % n;
    // the nearest way round
    let target = i * this.step;
    while (target - this.yaw > Math.PI) target -= 2 * Math.PI;
    while (target - this.yaw < -Math.PI) target += 2 * Math.PI;
    this.targetYaw = target;
    if (this.gyro) this.gyroRef = null; // re-centre the phone's heading on the new case
  }
  turn(dir: 1 | -1) { this.focus(this.nearest(this.targetYaw) + dir); }
  private nearest(yaw: number) { const n = this.subjects.length; return ((Math.round(yaw / this.step) % n) + n) % n; }

  /** Look around by moving the phone. */
  setGyro(on: boolean) {
    this.gyro = on; this.gyroRef = null;
    if (on) window.addEventListener('deviceorientation', this.onOrient); else { window.removeEventListener('deviceorientation', this.onOrient); this.targetPitch = 0; this.focus(this.nearest(this.targetYaw)); }
  }
  private onOrient = (e: DeviceOrientationEvent) => {
    if (e.alpha == null || e.beta == null) return;
    // alpha is the compass heading (degrees, counter-clockwise); turning the phone right lowers it
    this.gyroRef ??= { alpha: e.alpha, yaw: this.targetYaw };
    let d = e.alpha - this.gyroRef.alpha; if (d > 180) d -= 360; if (d < -180) d += 360;
    this.targetYaw = this.gyroRef.yaw - THREE.MathUtils.degToRad(d);
    // pitch: a phone held upright reads beta ≈ 90°
    this.targetPitch = THREE.MathUtils.clamp(THREE.MathUtils.degToRad(e.beta - 85), -0.45, 0.5);
  };

  private onDown = (e: PointerEvent) => { this.dragging = { x: e.clientX, y: e.clientY, yaw: this.targetYaw, moved: false }; };
  private onMove = (e: PointerEvent) => {
    const d = this.dragging; if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 6 || Math.abs(e.clientY - d.y) > 6) d.moved = true;
    if (d.moved) { this.targetYaw = d.yaw - dx * 0.006; if (this.gyro) this.gyroRef = null; }
  };
  private onUp = (e: PointerEvent) => {
    const d = this.dragging; this.dragging = null; if (!d) return;
    if (!d.moved) { this.tap(e.clientX, e.clientY); return; }
    if (!this.gyro) this.focus(this.nearest(this.targetYaw)); // settle on a case
  };
  private tap(x: number, y: number) {
    const r = this.canvas.getBoundingClientRect();
    const v = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(v, this.camera);
    const hits = ray.intersectObjects(this.hitBoxes, false);
    const h = hits.find((x) => x.object.userData.chapter) ?? hits[0];
    if (!h) return;
    if (h.object.userData.chapter) this.ev.onChapter?.();
    else { const i = h.object.userData.index as number; this.focus(i); this.ev.onSelect?.(i); }
  }

  // ---- drawing
  private onResize = () => this.resize();
  private onVisibility = () => { if (document.hidden) cancelAnimationFrame(this.raf); else this.loop(); };
  private resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // a narrow portrait screen sees a little more
    this.camera.fov = w / h < 0.6 ? 64 : 54;
    this.camera.updateProjectionMatrix();
  }
  private loop = () => {
    cancelAnimationFrame(this.raf);
    const tick = () => {
      const t = (performance.now() - this.t0) / 1000;
      this.yaw += (this.targetYaw - this.yaw) * 0.12;
      this.pitch += (this.targetPitch - this.pitch) * 0.12;
      this.camera.position.set(-Math.sin(this.yaw) * BACK, EYE, Math.cos(this.yaw) * BACK);
      this.camera.rotation.set(this.pitch, -this.yaw, 0, 'YXZ');
      const f = this.nearest(this.yaw);
      if (f !== this.focused) { this.focused = f; this.ev.onFocus?.(f); }
      if (this.glowBook) { const p = 0.35 + 0.25 * Math.sin(t * 2.4); (this.glowBook.material as THREE.MeshToonMaterial).emissiveIntensity = p * 0.6; }
      if (this.glowHalo) (this.glowHalo.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.35 * Math.sin(t * 2.4);
      if (this.tag) this.tag.position.y = 1.83 + 0.03 * Math.sin(t * 2);
      if (this.bob) this.bob.rotation.z = 0.35 * Math.cos(t * 2 * Math.PI / 1.17); // T = 2π√(0.34/9.8)
      if (this.motes) this.motes.rotation.y = t * 0.01;
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(tick);
    };
    tick();
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('deviceorientation', this.onOrient);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    this.scene.traverse((o: any) => { o.geometry?.dispose?.(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: any) => { m.map?.dispose?.(); m.dispose?.(); }); } });
    this.renderer.dispose();
  }
}
