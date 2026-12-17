// The look: dark scene, neon accents, glass with a Fresnel rim and a fake highlight, liquid that stays level in the world.
// Two small custom shaders (glass, liquid) and no post-processing. Textures are generated once on a canvas; no image files.
import * as THREE from 'three';

export const NEON = { cyan: '#22e0ff', lime: '#9dff4a', magenta: '#ff5fd2', amber: '#ffc94a', ink: '#06101c', white: '#f4fbff' };

// ---- glass: a transparent shell, clear in the middle, bright at the grazing edges, with a soft vertical highlight strip
const glassVert = /* glsl */`
  varying vec3 vN; varying vec3 vV;
  void main() {
    #ifdef USE_INSTANCING
      mat4 m = modelMatrix * instanceMatrix;
    #else
      mat4 m = modelMatrix;
    #endif
    vec4 wp = m * vec4(position, 1.0);
    vN = normalize(mat3(viewMatrix) * mat3(m) * normal);
    vec4 vp = viewMatrix * wp; vV = -vp.xyz;
    gl_Position = projectionMatrix * vp;
  }`;
const glassFrag = /* glsl */`
  uniform vec3 uTint; uniform float uStrength; uniform float uFade; uniform float uFresnel;
  varying vec3 vN; varying vec3 vV;
  void main() {
    vec3 n = normalize(vN), v = normalize(vV);
    float f = 1.0 - abs(dot(n, v));
    float rim = uFresnel > 0.5 ? pow(f, 2.6) : f * f * 0.8;
    float strip = smoothstep(0.82, 1.0, 1.0 - abs(n.x - 0.38) * 2.2) * 0.45;   // the highlight: a narrow bright band
    float a = (0.07 + 0.68 * rim + strip) * uStrength * uFade;
    gl_FragColor = vec4(uTint * (0.55 + 0.9 * rim) + vec3(strip), clamp(a, 0.0, 0.92));
  }`;
export function glassMaterial(o: { tint?: string; strength?: number; fresnel?: boolean } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: glassVert, fragmentShader: glassFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTint: { value: new THREE.Color(o.tint ?? '#bfefff') }, uStrength: { value: o.strength ?? 1 }, uFade: { value: 1 }, uFresnel: { value: o.fresnel === false ? 0 : 1 } },
  });
}

// ---- liquid: everything above the world-space level is cut away, so the surface stays level when the vessel tips.
// uCap = 0: the body (the inner lathe). uCap = 1: a flat disc at the level, cut to the vessel's inside (the surface).
export const PROFILE_N = 24;
const liqVert = /* glsl */`
  varying vec3 vW; varying vec3 vN;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const liqFrag = /* glsl */`
  uniform float uLevel, uTurb, uCap, uHeight, uTime, uLight, uOpacity;
  uniform vec3 uColor; uniform mat4 uInv; uniform float uProfR[${PROFILE_N}];
  varying vec3 vW; varying vec3 vN;
  void main() {
    if (vW.y > uLevel + (uCap > 0.5 ? 0.0002 : 0.0)) discard;
    vec3 n = normalize(vN);
    vec3 V = normalize(cameraPosition - vW);
    if (uCap > 0.5) {
      vec3 l = (uInv * vec4(vW, 1.0)).xyz;
      float t = clamp(l.y / uHeight, 0.0, 1.0);
      float r = uProfR[int(floor(t * ${PROFILE_N - 1}.0 + 0.5))];
      if (l.y < 0.0 || l.y > uHeight || length(l.xz) > r) discard;
      n = vec3(0.0, 1.0, 0.0);
    }
    float f = pow(1.0 - abs(dot(normalize(n), V)), 2.0);
    float milk = uTurb;
    vec3 base = mix(uColor, vec3(0.96, 0.95, 0.92), milk);
    float edge = 1.0 - smoothstep(0.0, 0.004, uLevel - vW.y);                    // a bright line where the surface meets the glass
    float shade = uCap > 0.5 ? 0.95 : (0.62 + 0.38 * smoothstep(-0.02, 0.06, vW.y - (uLevel - 0.09)));
    float ripple = uCap > 0.5 ? 0.04 * sin(vW.x * 220.0 + uTime * 3.0) * sin(vW.z * 180.0 - uTime * 2.3) : 0.0;
    vec3 c = base * shade * uLight + vec3(0.3, 0.6, 0.7) * f * 0.35 * (1.0 - milk * 0.6) + vec3(ripple) + vec3(0.5) * edge * 0.4;
    float a = (uCap > 0.5 ? 0.85 : 0.42) + milk * 0.52 + f * 0.15;
    gl_FragColor = vec4(c, clamp(a * uOpacity, 0.0, 0.98));
  }`;
export function liquidMaterial(cap: boolean) {
  return new THREE.ShaderMaterial({
    vertexShader: liqVert, fragmentShader: liqFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      uLevel: { value: -10 }, uTurb: { value: 0 }, uCap: { value: cap ? 1 : 0 }, uHeight: { value: 0.1 }, uTime: { value: 0 }, uLight: { value: 1 }, uOpacity: { value: 1 },
      uColor: { value: new THREE.Color('#7fd8f0') }, uInv: { value: new THREE.Matrix4() }, uProfR: { value: new Array(PROFILE_N).fill(0.02) },
    },
  });
}

// ---- generated textures
const cache = new Map<string, THREE.Texture>();
function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  let t = cache.get(key); if (t) return t;
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; cache.set(key, t); return t;
}
/** A soft round sprite (white centre fading to transparent): the milk's particles. */
export const softSprite = () => canvasTex('soft', 64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,0.95)'); r.addColorStop(0.45, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
/** A contact shadow: dark in the middle, clear at the edge. */
export const shadowSprite = () => canvasTex('shadow', 64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,0.62)'); r.addColorStop(0.6, 'rgba(0,0,0,0.25)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
export const ringSprite = () => canvasTex('ring', 64, 64, (g) => { g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.stroke(); });

/** A holographic label: a rounded dark panel with a neon outline and text, as a sprite. Redrawn only when the text changes. */
export class Label {
  readonly sprite: THREE.Sprite; private canvas = document.createElement('canvas'); private tex: THREE.CanvasTexture; private text = ''; private w: number;
  constructor(private color = NEON.cyan, w = 0.2) {
    this.w = w; this.canvas.width = 512; this.canvas.height = 128;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false, depthTest: false }));
    this.sprite.renderOrder = 20; this.sprite.scale.set(w, w / 4, 1);
  }
  set(text: string, color = this.color) {
    const key = text + '|' + color; if (key === this.text) return; this.text = key;
    const g = this.canvas.getContext('2d')!; g.clearRect(0, 0, 512, 128);
    g.fillStyle = 'rgba(4,12,24,0.78)'; g.strokeStyle = color; g.lineWidth = 5; g.beginPath(); g.roundRect(6, 6, 500, 116, 26); g.fill(); g.stroke();
    g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 10; g.font = '700 44px Fredoka, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = text.split('\n'); lines.forEach((l, i) => g.fillText(l, 256, 64 + (i - (lines.length - 1) / 2) * 48, 480));
    this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); (this.sprite.material as THREE.Material).dispose(); }
}
export const disposeTextures = () => { for (const t of cache.values()) t.dispose(); cache.clear(); };
