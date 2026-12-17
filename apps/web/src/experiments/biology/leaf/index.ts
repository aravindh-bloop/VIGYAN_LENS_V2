import type { ExperimentModule, MeasureContext } from '../../../engine/module';
import { BaseMeasurer } from '../../../engine/measurer';
import { failedGate } from '../../../engine/gates';
import type { Lang } from '../../../engine/spec';
import { REF_CM, measureLeaf, type Picture } from './measure';
import { LeafScene } from './scene';

const T = (en: string, ta: string) => ({ en, ta });
const W = 320, H = 240;

class LeafMeasurer extends BaseMeasurer {
  constructor(private ctx: MeasureContext) { super(); }
  async start() {
    this.ctx.sensors.configureCamera({ torch: false, fps: 30, facing: 'environment' });
    this.state = { ...this.state, live: {}, extra: undefined };
    this.set({ status: 'running', hint: T('Slide the frame onto your 5 cm square, then tap Capture.', 'சட்டத்தை உங்கள் 5 செ.மீ சதுரத்தின் மேல் நகர்த்தி, படம் எடு தட்டுங்கள்.') });
    // the camera stays open only to show the picture; no frames are analysed until Capture
    this.hold(this.ctx.sensors.on('camera', () => {}));
  }
  poke(kind: string) {
    if (kind !== 'capture' || this.state.status !== 'running') return;
    const pct = this.ctx.params.frame ?? 25;
    const pic: Picture | null = this.ctx.sensors.isDemo ? demoPicture(pct) : this.ctx.sensors.snapshot(W);
    if (!pic) { this.set({ status: 'failed', hint: T('The camera gave no picture. Try again, or use the demo mode.', 'கேமரா படம் தரவில்லை. மீண்டும் முயலுங்கள், அல்லது டெமோ முறை.') }); this.releaseSensors(); return; }
    const framePx = (pct / 100) * pic.h, r = measureLeaf(pic, framePx);
    this.releaseSensors(); // the camera is not needed any more
    if ('error' in r) {
      const m = { paper: r.paperFraction, leaf: r.error === 'leaf' ? 0 : r.leafFraction };
      const g = r.error === 'frame' ? { message: T('Size the green frame to your 5 cm square first (it should not be tiny or huge).', 'முதலில் பச்சைச் சட்டத்தை 5 செ.மீ சதுரத்துக்கு ஏற்ப அமையுங்கள் (மிகச் சிறியதாகவோ பெரியதாகவோ அல்ல).') } : failedGate(this.ctx.spec, m)!;
      this.set({ status: 'failed', hint: g.message, result: m }); return;
    }
    const m = { area: r.areaCm2, uncertainty: r.uncertaintyPct, ppcm: r.ppcm, leaf: r.leafFraction, paper: r.paperFraction, leafPixels: r.leafPixels, refCm: REF_CM };
    this.set({ status: 'done', hint: undefined, result: m, trials: [...this.state.trials, m], extra: { mask: r.mask, w: pic.w, h: pic.h } });
  }
  protected finish() { if (this.state.status === 'running') this.set({ status: 'idle' }); }
}

/** Demo picture: white paper, a 5 cm square (sized to the frame) and an elliptical leaf of about 24 cm². */
export function demoPicture(pct: number): Picture {
  const side = (pct / 100) * H, ppcm = side / REF_CM, px = 24 * ppcm * ppcm, b = Math.min(45, Math.sqrt(px / Math.PI / 1.7)), a = Math.min(60, px / (Math.PI * b)), data = new Uint8ClampedArray(W * H * 4), x0 = (W - side) / 2, y0 = (H - side) / 2, cx = Math.max(a + 6, x0 / 2), cy = H / 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c = [238, 236, 232]; const o = ((x + y) % 5) - 2;
    if (((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 <= 1) c = [60 + o * 2, 140 + o * 3, 50];
    if (x >= x0 - 1 && x <= x0 + side && y >= y0 - 1 && y <= y0 + side && (x < x0 + 1 || x > x0 + side - 2 || y < y0 + 1 || y > y0 + side - 2)) c = [20, 20, 20];
    const i = (y * W + x) * 4; data[i] = c[0]! + o; data[i + 1] = c[1]!; data[i + 2] = c[2]!; data[i + 3] = 255;
  }
  return { w: W, h: H, data };
}

const mod: ExperimentModule = {
  createMeasurer: (ctx) => new LeafMeasurer(ctx),
  createScene: () => new LeafScene(),
  minTrials: 1,
  preview: 'camera',
  frameParam: 'frame',
  liveParams: true,
  actions: [{ id: 'capture', label: { en: 'Capture', ta: 'படம் எடு' } }],
  params: [{ key: 'frame', label: { en: 'Frame size (match your 5 cm square)', ta: 'சட்ட அளவு (உங்கள் 5 செ.மீ சதுரத்துடன் பொருத்துங்கள்)' }, unit: '%', min: 8, max: 60, step: 1, start: 25 }],
  record(state, lang: Lang) {
    const ta = lang === 'ta', out = state.trials.map((t, i) => (ta ? `${i + 1}. இலைப் பரப்பு ≈ ${t.area!.toFixed(1)} செ.மீ² (± ${t.uncertainty!.toFixed(0)}%, தோராயம்)` : `${i + 1}. leaf area ≈ ${t.area!.toFixed(1)} cm² (± ${t.uncertainty!.toFixed(0)}%, approximate)`));
    out.push(ta ? 'குறிப்பு: போன் சாய்வு, நிழல், வளைந்த இலை பிழையைக் கூட்டும்.' : 'Note: a tilted phone, shadows and a curled leaf add error beyond the figure shown.');
    return state.trials.length ? out : [ta ? 'இன்னும் அளவீடு இல்லை.' : 'No measurement yet.'];
  },
};
export default mod;
