// Counters for the leak test and the scene self-check, reachable from a test browser as window.__vigyan when the address
// has ?probe. Nothing here runs unless asked for.
import { Stage } from '../ar/kit/scene';
import { sensors } from '../sensors/service';
if (typeof window !== 'undefined' && new URLSearchParams(location.search).has('probe')) {
  (window as unknown as { __vigyan: unknown }).__vigyan = {
    setDemo: (on: boolean) => sensors.setDemo(on),
    frames: () => ({ frameMs: Stage.current?.stats.frameSamples.slice() ?? [], updateMs: Stage.current?.stats.updateSamples.slice() ?? [] }),
    resetFrames: () => { if (Stage.current) { Stage.current.stats.frameSamples.length = 0; Stage.current.stats.updateSamples.length = 0; } },
    ctorMs: () => Stage.lastCtorMs,
    endCamera: () => sensors.cameraStream?.getTracks().forEach((t) => { t.stop(); t.dispatchEvent(new Event('ended')); }),
    crash: (on: boolean) => { (window as unknown as { __vigyanCrash?: boolean }).__vigyanCrash = on; },
    stages: () => Stage.live, loops: () => Stage.looping, sensors: () => sensors.active().length, demo: () => sensors.isDemo,
    lastDispose: () => Stage.lastDispose,
    selfCheck: (seconds?: number, only?: string[]) => import('./selfcheck').then((m) => m.selfCheck(seconds, only)),
    heap: () => { (window as unknown as { gc?: () => void }).gc?.(); return (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0; },
  };
}
