// The live graph while the phone swings: the main motion signal over the last few seconds, drawn on a canvas at screen
// refresh rate. After the recording, the detected swings are marked.
import { useEffect, useRef } from 'react';
import type { MotionSample } from '../physics/period';

export type GraphFeed = { push: (s: MotionSample) => void; marks: (ms: number[]) => void; reset: () => void };

/** A feed the recorder writes into and the graph reads from, without re-rendering React for every sample. */
export function createFeed(): GraphFeed & { points: { t: number; v: number }[]; crossings: number[] } {
  const points: { t: number; v: number }[] = [];
  const crossings: number[] = [];
  const varr = [0, 0, 0], mean = [0, 0, 0];
  let n = 0;
  return {
    points, crossings,
    push(s) {
      // show the gyroscope axis that moves most so far (deg/s); without a gyroscope, the acceleration's size
      const v3 = s.rot ? [s.rot.alpha, s.rot.beta, s.rot.gamma] : s.acc ? [Math.hypot(s.acc.x, s.acc.y, s.acc.z) - 9.81, 0, 0] : null;
      if (!v3) return;
      n++;
      for (let i = 0; i < 3; i++) { const d = v3[i]! - mean[i]!; mean[i]! += d / n; varr[i]! += d * (v3[i]! - mean[i]!); }
      const k = varr.indexOf(Math.max(...varr));
      points.push({ t: s.t, v: v3[k]! - mean[k]! });
      if (points.length > 2000) points.splice(0, points.length - 2000);
    },
    marks(ms) { crossings.splice(0, crossings.length, ...ms); },
    reset() { points.length = 0; crossings.length = 0; n = 0; varr.fill(0); mean.fill(0); },
  };
}

export function LiveGraph({ feed, windowS = 6, label = 'rotation rate' }: { feed: ReturnType<typeof createFeed>; windowS?: number; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const c = ref.current; if (!c) return;
      const dpr = Math.min(2, devicePixelRatio), w = c.clientWidth, h = c.clientHeight;
      if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
      const g = c.getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(30,42,58,0.15)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
      const pts = feed.points;
      if (pts.length > 1) {
        const tEnd = pts[pts.length - 1]!.t, tStart = tEnd - windowS * 1000;
        const vis = pts.filter((p) => p.t >= tStart);
        const peak = Math.max(10, ...vis.map((p) => Math.abs(p.v)));
        const X = (t: number) => ((t - tStart) / (windowS * 1000)) * w, Y = (v: number) => h / 2 - (v / peak) * (h / 2 - 8);
        for (const cr of feed.crossings) if (cr >= tStart) { g.strokeStyle = 'rgba(255,122,89,0.8)'; g.beginPath(); g.moveTo(X(cr), 6); g.lineTo(X(cr), h - 6); g.stroke(); }
        g.strokeStyle = '#3f9a00'; g.lineWidth = 3.5; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath(); vis.forEach((p, i) => (i ? g.lineTo(X(p.t), Y(p.v)) : g.moveTo(X(p.t), Y(p.v)))); g.stroke();
      }
      g.fillStyle = '#5b6b80'; g.font = '600 13px Fredoka, system-ui'; g.fillText(label, 8, 16);
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [feed, windowS, label]);
  return <canvas ref={ref} className="live-graph" aria-label="Live graph of the phone's motion" />;
}
