// A small readout of what the scene costs: frames per second, ms per frame, JS heap, active sensors. Hidden by default
// (five taps on the title); on in development builds. Costs nothing when off.
import { useEffect, useState, type RefObject } from 'react';
import type { Stage } from '../ar/kit/scene';
import { sensors } from '../sensors/service';

export const hudOn = () => { try { return import.meta.env.DEV || new URLSearchParams(location.search).has('hud') || localStorage.getItem('vl.hud') === '1'; } catch { return false; } };
/** Five quick taps on the experiment's title turn the readout on or off (kept on the phone). */
export const toggleHud = () => { try { localStorage.setItem('vl.hud', localStorage.getItem('vl.hud') === '1' ? '0' : '1'); } catch { /* ok */ } };

export function PerfHud({ stage, tick }: { stage: RefObject<Stage | null>; tick?: number }) {
  const [text, setText] = useState('');
  useEffect(() => {
    if (!hudOn()) { setText(''); return; }
    const id = setInterval(() => {
      const s = stage.current?.stats; const mem = (performance as any).memory?.usedJSHeapSize as number | undefined;
      setText(`${s ? s.fps.toFixed(0) : '–'} fps · ${s ? s.frameMs.toFixed(1) : '–'} ms · ${mem ? (mem / 1048576).toFixed(0) + ' MB' : 'heap n/a'} · ${sensors.active().join('+') || 'no sensors'}${stage.current?.running_ ? '' : ' · idle'}`);
    }, 500);
    return () => clearInterval(id);
  }, [stage, tick]);
  return text ? <div className="perf-hud">{text}</div> : null;
}
