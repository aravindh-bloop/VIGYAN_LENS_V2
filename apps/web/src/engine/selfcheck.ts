// The AR scene self-check (a developer command): mounts every experiment's scene with its own simulated (demo) data for N
// seconds, cycling through every state its phases use, and reports the cost of its update, the objects it holds and what the
// GPU keeps for it. Then it disposes the scene and checks that everything went back: no geometry or texture left on the GPU,
// no stage or render loop left alive. Reach it from a test browser: window.__vigyan.selfCheck(3) with ?probe in the address.
import { LISTINGS, openExperiment } from './registry';
import { Stage } from '../ar/kit/scene';
import { sensors, type Channel } from '../sensors/service';
import { seedRandom } from './autoplay';

export type SceneReport = { id: string; states: string[]; frames: number; updateMsMean: number; updateMsP95: number; updateMsMax: number; objects: number; geometries: number; textures: number; drawCalls: number; triangles: number; disposedClean: boolean; leftOnGpu: { geometries: number; textures: number } | null; error?: string };
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]! : 0; };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function selfCheck(seconds = 3, only?: string[]): Promise<SceneReport[]> {
  const restore = seedRandom(0x5e1fc4ec), out: SceneReport[] = [];
  const baseStages = Stage.live, baseLoops = Stage.looping;
  sensors.setDemo(true);
  for (const l of LISTINGS.filter((x) => !only || only.includes(x.id))) {
    const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:330px;opacity:0.01;pointer-events:none'; document.body.appendChild(host);
    const rep: SceneReport = { id: l.id, states: [], frames: 0, updateMsMean: 0, updateMsP95: 0, updateMsMax: 0, objects: 0, geometries: 0, textures: 0, drawCalls: 0, triangles: 0, disposedClean: false, leftOnGpu: null };
    try {
      const { spec, module } = await openExperiment(l.id);
      const states = [...new Set(spec.phases.map((p) => p.ar))]; rep.states = states;
      const channels = [...new Set(spec.phases.map((p) => p.sensor))].filter((c): c is Channel => ['motion', 'magnet', 'mic', 'camera'].includes(c));
      sensors.claim(channels);
      const params = Object.fromEntries((module.params ?? []).map((p) => [p.key, p.start]));
      const me = module.createMeasurer({ sensors, spec, lang: 'en', params });
      const stage = new Stage(host, module.createScene(spec), { measure: me.state, phase: states[0]!, params, tilt: { pitch: 0, roll: 0, yaw: 0 } });
      const off = me.subscribe((s) => stage.setInput({ measure: s }));
      await me.start().catch(() => {});
      const per = (seconds * 1000) / states.length;
      for (const [i, st] of states.entries()) {
        stage.setInput({ phase: st, params });
        if (i === 0 && module.actions?.[0]) setTimeout(() => me.poke?.(module.actions![0]!.id), per * 0.5); // exercise the first action once
        await sleep(per);
        const info = stage.info(); rep.objects = Math.max(rep.objects, info.objects); rep.geometries = Math.max(rep.geometries, info.geometries); rep.textures = Math.max(rep.textures, info.textures); rep.drawCalls = Math.max(rep.drawCalls, info.calls); rep.triangles = Math.max(rep.triangles, info.triangles);
      }
      const s = stage.stats.updateSamples; rep.frames = s.length; rep.updateMsMean = s.reduce((a, b) => a + b, 0) / Math.max(1, s.length); rep.updateMsP95 = pct(s, 95); rep.updateMsMax = Math.max(0, ...s);
      off(); me.stop(); stage.dispose(); sensors.release(); sensors.setDemo(true);
      rep.leftOnGpu = Stage.lastDispose; rep.disposedClean = !!Stage.lastDispose && Stage.lastDispose.geometries === 0 && Stage.lastDispose.textures === 0 && Stage.live === baseStages && Stage.looping === baseLoops;
    } catch (e) { rep.error = String((e as Error)?.message ?? e); sensors.release(); sensors.setDemo(true); }
    host.remove(); out.push(rep);
  }
  sensors.setDemo(false); restore();
  return out;
}
