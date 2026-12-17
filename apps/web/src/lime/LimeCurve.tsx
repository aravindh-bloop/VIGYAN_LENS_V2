// The live "milkiness against CO₂" curve: the model's two-stage curve (up as CaCO₃ forms, down as it dissolves), a dot for
// where this tube is now, and the two equations' regions. A virtual lab simulation, labelled as such.
import { useEffect, useRef } from 'react';
import { composition, milkiness } from './reaction';

export function LimeCurve({ dose, turbidity, lang = 'en', compact = false }: { dose: number; turbidity: number; lang?: 'en' | 'ta'; compact?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = Math.min(2, devicePixelRatio), w = c.clientWidth, h = c.clientHeight; if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
    const g = c.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const pad = { l: 8, r: 8, t: 8, b: compact ? 16 : 22 }, X = (d: number) => pad.l + (d / 2.2) * (w - pad.l - pad.r), Y = (v: number) => h - pad.b - v * (h - pad.t - pad.b);
    g.fillStyle = 'rgba(88,204,2,0.12)'; g.fillRect(X(0), pad.t, X(1) - X(0), h - pad.t - pad.b); g.fillStyle = 'rgba(79,195,247,0.16)'; g.fillRect(X(1), pad.t, X(2) - X(1), h - pad.t - pad.b);
    g.strokeStyle = '#1e2a3a'; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath();
    for (let i = 0; i <= 80; i++) { const d = (i / 80) * 2.2, v = milkiness(composition(d).caco3); i ? g.lineTo(X(d), Y(v)) : g.moveTo(X(d), Y(v)); } g.stroke();
    g.fillStyle = '#5b6b80'; g.font = '600 11px Fredoka, system-ui'; g.fillText(lang === 'en' ? 'stage 1: milky' : 'நிலை 1: பால்', X(0.05), h - 6); g.fillText(lang === 'en' ? 'stage 2: clears' : 'நிலை 2: தெளிவு', X(1.05), h - 6);
    const d = Math.min(2.2, dose); g.fillStyle = '#ff7a59'; g.strokeStyle = '#1e2a3a'; g.lineWidth = 2.5; g.beginPath(); g.arc(X(d), Y(Math.min(1, turbidity)), 7, 0, 6.3); g.fill(); g.stroke();
  }, [dose, turbidity, lang, compact]);
  return <canvas ref={ref} className="lime-curve" aria-label="Milkiness against carbon dioxide added" />;
}
