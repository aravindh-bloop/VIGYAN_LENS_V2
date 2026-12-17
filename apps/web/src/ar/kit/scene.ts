// The AR stage and the contract every experiment's scene follows: mount(), update(state, dt), dispose().
//
// Rules the stage enforces for every scene:
//  - at most 30 frames per second;
//  - render on demand: when `update` says nothing is moving and no new state has come in, the loop stops (idle = no GPU);
//  - the loop stops while the page is hidden;
//  - everything is disposed on exit (geometries, materials, textures, the WebGL context).
// Scenes must not allocate in `update`: they reuse their vectors and matrices.
import * as THREE from 'three';
import type { MeasureState } from '../../engine/module';
import { BG, disposeTree, releaseShared } from './theme';
import { Labels } from './labels';

export type SceneInput = {
  /** the measurement's numbers */
  measure: MeasureState;
  /** the phase's `ar` word from the spec (what to show) */
  phase: string;
  /** the student's prediction, if they made one (a number, or the chosen option's index) */
  prediction?: number;
  /** extra inputs set by the screen: distance entered, trial number... */
  params: Record<string, number>;
  /** the phone's orientation, for scenes that follow it (radians; zeros when unknown) */
  tilt: { pitch: number; roll: number; yaw: number };
};

export type Kit = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  labels: Labels;
  /** the visible world height at z = 0 and the aspect, so scenes can lay out for any screen */
  view: { h: number; w: number; aspect: number };
  /** ask for a frame (the state changed outside `update`) */
  invalidate(): void;
  /** the pointer, in world units at z = 0 (null when up) */
  onPointer(fn: (p: { x: number; y: number; down: boolean } | null, kind: 'down' | 'move' | 'up') => void): void;
};

export interface ArScene {
  mount(kit: Kit): void;
  /** the stage changed size (rotation, split screen): recompute the layout */
  resize?(): void;
  /** called once per frame while running; returns true while something is still animating */
  update(input: SceneInput, dt: number): boolean;
  dispose(): void;
}

const FPS_CAP = 30;
/** What a stage costs, for the self-check and the leak test. */
export type StageInfo = { objects: number; geometries: number; textures: number; programs: number; calls: number; triangles: number };

export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  private renderer: THREE.WebGLRenderer;
  private labels: Labels;
  private raf = 0;
  private running = false;
  private dirty = true;
  private last = 0;
  private frames = 0;
  private input: SceneInput;
  private ro: ResizeObserver; private mounted = false;
  private ptr: ((p: { x: number; y: number; down: boolean } | null, k: 'down' | 'move' | 'up') => void) | null = null;
  readonly view = { h: 4, w: 4, aspect: 1 };
  /** for the dev HUD and the self-check: fps, ms per frame, and the time the scene's own update took */
  stats = { fps: 0, frameMs: 0, updateMs: 0, updateSamples: [] as number[], frameSamples: [] as number[] };
  /** live stages and running render loops in the whole page (the leak test checks these return to zero) */
  static live = 0; static looping = 0; static current: Stage | null = null; static lastCtorMs = 0; static lastDispose: { geometries: number; textures: number } | null = null;
  private fpsAt = 0;

  constructor(private el: HTMLElement, private sceneImpl: ArScene, input: SceneInput) {
    const c0 = performance.now(); this.input = input; Stage.live++; Stage.current = this;
    this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setClearColor(BG, 1);
    this.renderer.domElement.className = 'ar-canvas';
    el.appendChild(this.renderer.domElement);
    this.labels = new Labels(el);
    this.camera.position.set(0, 0, 8);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);
    this.resize();
    const canvas = this.renderer.domElement;
    const at = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width - 0.5) * this.view.w, y: (0.5 - (e.clientY - r.top) / r.height) * this.view.h }; };
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); this.ptr?.({ ...at(e), down: true }, 'down'); this.invalidate(); });
    canvas.addEventListener('pointermove', (e) => { if (e.buttons) { this.ptr?.({ ...at(e), down: true }, 'move'); this.invalidate(); } });
    canvas.addEventListener('pointerup', () => { this.ptr?.(null, 'up'); this.invalidate(); });
    this.onVisible = this.onVisible.bind(this);
    document.addEventListener('visibilitychange', this.onVisible);
    sceneImpl.mount({
      scene: this.scene, camera: this.camera, labels: this.labels, view: this.view,
      invalidate: () => this.invalidate(),
      onPointer: (fn) => { this.ptr = fn; },
    });
    this.mounted = true;
    this.invalidate();
    Stage.lastCtorMs = performance.now() - c0;
  }

  private resize() {
    const w = Math.max(1, this.el.clientWidth), h = Math.max(1, this.el.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // the camera sits at z = 8; the visible height at z = 0 follows from the field of view
    const vh = 2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.position.z;
    this.view.h = vh; this.view.w = vh * this.camera.aspect; this.view.aspect = this.camera.aspect;
    this.camera.updateProjectionMatrix();
    this.labels.resize(w, h);
    if (this.mounted) this.sceneImpl.resize?.();
    this.invalidate();
  }
  private onVisible() { if (document.hidden) this.halt(); else this.invalidate(); }
  private halt() { cancelAnimationFrame(this.raf); if (this.running) Stage.looping--; this.running = false; }

  /** New numbers or a new phase: draw again. */
  setInput(input: Partial<SceneInput>) {
    if (input.phase !== undefined && input.phase !== this.input.phase) this.renderer.domElement.animate?.([{ opacity: 0.15 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' }); // soft fade between scenes
    this.input = { ...this.input, ...input }; this.invalidate();
  }
  invalidate() {
    this.dirty = true;
    if (!this.running && !document.hidden) { this.running = true; Stage.looping++; this.last = performance.now() - 1000 / FPS_CAP; this.raf = requestAnimationFrame((t) => this.frame(t)); }
  }

  private frame(now: number) {
    if (!this.running) return;
    if (now - this.last < 1000 / FPS_CAP - 1) { this.raf = requestAnimationFrame((t) => this.frame(t)); return; }
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const t0 = performance.now();
    const u0 = performance.now();
    const moving = this.sceneImpl.update(this.input, dt);
    this.stats.updateMs = performance.now() - u0;
    if (this.stats.updateSamples.length < 4000) this.stats.updateSamples.push(this.stats.updateMs);
    this.renderer.render(this.scene, this.camera);
    this.labels.flush(this.camera);
    this.dirty = false;
    this.stats.frameMs = performance.now() - t0;
    if (this.stats.frameSamples.length < 4000) this.stats.frameSamples.push(this.stats.frameMs);
    this.frames++;
    if (now - this.fpsAt > 1000) { this.stats.fps = (this.frames * 1000) / (now - this.fpsAt); this.frames = 0; this.fpsAt = now; }
    if (moving || this.dirty) this.raf = requestAnimationFrame((t) => this.frame(t));
    else { this.running = false; Stage.looping--; this.stats.fps = 0; }
  }

  get running_() { return this.running; }
  /** Objects in the scene and what the GPU is holding for it. */
  info(): StageInfo { let objects = 0; this.scene.traverse(() => { objects++; }); const i = this.renderer.info; return { objects, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length ?? 0, calls: i.render.calls, triangles: i.render.triangles }; }
  dispose() {
    this.halt();
    document.removeEventListener('visibilitychange', this.onVisible);
    this.ro.disconnect();
    this.sceneImpl.dispose();
    disposeTree(this.scene);
    this.scene.clear();
    this.labels.dispose();
    releaseShared();
    Stage.lastDispose = { geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures }; // must be 0: nothing left on the GPU
    Stage.live--;
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
