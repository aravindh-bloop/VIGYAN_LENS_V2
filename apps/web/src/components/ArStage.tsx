// The AR view inside a screen: mounts the overlay (three.js on the camera), shows what it is told to show, and hands
// the screen the pendulum's controls (length, mass, release) and its live state.
import { useEffect, useRef, useState } from 'react';
import type { ArData, ArKind } from '../ar/types';
import type { OverlayAr, PlayState } from '../ar/overlay';

export function ArStage({ data, kinds, onReady, onState }: { data: ArData; kinds: ArKind[]; onReady?: (s: OverlayAr) => void; onState?: (s: PlayState) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const surface = useRef<OverlayAr | null>(null);
  const [camera, setCamera] = useState<boolean | null>(null);
  useEffect(() => {
    let off = false;
    void import('../ar/overlay').then(async ({ OverlayAr }) => {
      if (off || !el.current) return;
      const s = new OverlayAr();
      surface.current = s;
      s.onState = (st) => onState?.(st);
      const r = await s.mount(el.current);
      if (off) { s.dispose(); return; }
      setCamera(r.camera);
      onReady?.(s);
    });
    return () => { off = true; surface.current?.dispose(); surface.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const s = surface.current; if (!s || camera === null) return;
    for (const k of ['ghost', 'arrows', 'pendulum'] as ArKind[]) if (!kinds.includes(k)) s.hide(k);
    for (const k of kinds) s.show(k, data);
    if (!kinds.length) s.show('pendulum', data);
  }, [camera, data.measured_period_s, data.predicted_period_s, kinds.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={el} className="ar-stage">
      {camera === false && <p className="ar-note small">Camera not available: showing the drawing only.</p>}
    </div>
  );
}
