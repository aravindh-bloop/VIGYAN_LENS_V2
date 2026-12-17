// A small readout of what the scene costs: frames per second, ms per frame, JS heap, active sensors. Hidden by default
// (tap the title area... see below); on in development builds. Costs nothing when off.
import { useEffect, useState, type RefObject } from 'react';
import type { Stage } from '../ar/kit/scene';
import { sensors } from '../sensors/service';

const on = () => { try { return import.meta.env.DEV || new URLSearchParams(location.search).has('hud') || localStorage.getItem('vl.hud') === '1'; } catch { return false; } };

export function PerfHud({ stage }: { stage: RefObject<Stage | null> }) {
  const [text, setText] = useState('');
  useEffect(() => {
    if (!on()) return;
    const id = setInterval(() => {
      const s = stage.current?.stats; const mem = (performance as any).memory?.usedJSHeapSize as number | undefined;
      setText(`${s ? s.fps.toFixed(0) : '–'} fps · ${s ? s.frameMs.toFixed(1) : '–'} ms · ${mem ? (mem / 1048576).toFixed(0) + ' MB' : 'heap n/a'} · ${sensors.active().join('+') || 'no sensors'}${stage.current?.running_ ? '' : ' · idle'}`);
    }, 500);
    return () => clearInterval(id);
  }, [stage]);
  return text ? <div className="perf-hud">{text}</div> : null;
}
