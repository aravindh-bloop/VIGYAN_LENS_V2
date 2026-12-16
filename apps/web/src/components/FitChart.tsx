// T against √L: the measured trials (with their uncertainty) and the fitted straight line through the origin.
import { useEffect, useRef } from 'react';
import type { Trial } from '@vigyan/shared';

export function FitChart({ trials, slope, light = false }: { trials: Trial[]; slope?: number; light?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = Math.min(2, devicePixelRatio), w = c.clientWidth, h = c.clientHeight;
    c.width = w * dpr; c.height = h * dpr;
    const g = c.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ink = light ? '#1e2a3a' : '#e6edf3', faint = light ? 'rgba(30,42,58,0.15)' : 'rgba(255,255,255,0.15)';
    const pad = { l: 58, r: 14, t: 14, b: 40 };
    const xmax = Math.max(0.9, ...trials.map((t) => Math.sqrt(t.length_cm / 100))) * 1.1;
    const ymax = Math.max(2, ...trials.map((t) => t.period_s)) * 1.1;
    const X = (x: number) => pad.l + (x / xmax) * (w - pad.l - pad.r), Y = (y: number) => h - pad.b - (y / ymax) * (h - pad.t - pad.b);
    g.clearRect(0, 0, w, h);
    g.strokeStyle = faint; g.fillStyle = ink; g.font = '12px system-ui'; g.lineWidth = 1;
    for (let x = 0; x <= xmax; x += 0.2) { g.beginPath(); g.moveTo(X(x), Y(0)); g.lineTo(X(x), Y(ymax)); g.stroke(); g.fillText(x.toFixed(1), X(x) - 8, h - pad.b + 16); }
    for (let y = 0; y <= ymax; y += 0.5) { g.beginPath(); g.moveTo(X(0), Y(y)); g.lineTo(X(xmax), Y(y)); g.stroke(); g.fillText(y.toFixed(1), 26, Y(y) + 4); }
    g.fillText('√L (√m)', w / 2 - 20, h - 6);
    g.save(); g.translate(14, h / 2 + 14); g.rotate(-Math.PI / 2); g.fillText('T (s)', 0, 0); g.restore();
    if (slope) { g.strokeStyle = '#1e88e5'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(xmax), Y(slope * xmax)); g.stroke(); }
    for (const t of trials) {
      const x = X(Math.sqrt(t.length_cm / 100)), y = Y(t.period_s), e = Math.abs(Y(t.period_s + t.uncertainty_s) - y);
      g.strokeStyle = '#f0883e'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - e); g.lineTo(x, y + e); g.stroke();
      g.fillStyle = '#ff7a59'; g.strokeStyle = '#1e2a3a'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); g.stroke();
    }
  }, [trials, slope, light]);
  return <canvas ref={ref} className="fit-chart" aria-label="Graph of period against the square root of length" />;
}
