// Home: the 3D library. Stand in the reading room, look around by moving the phone (or drag, or the arrows), and open
// a subject's bookcase. Above it: bring any textbook (scan, PDF, or type a concept). Below: the subject in front of you
// and, once started, where you left off.
import { useEffect, useRef, useState } from 'react';
import { SUBJECTS, PENDULUM_CHAPTER, chapterPath, type Subject } from '../lib/catalog';
import { Icon } from '../components/Icon';
import { SubjectSheet } from './SubjectSheet';
import { AddSheet } from './AddSheet';
import { navigate } from '../lib/nav';
import { isNative } from '../lib/native';
import { apiBase } from '../lib/config';
import { journeyProgress } from '../lib/journey';
import { tap } from '../lib/haptics';
import type { CaptureResult } from '../lib/capture';

type Props = { onScan: () => void; onCapture: (r: CaptureResult, source: 'photo' | 'pdf') => void; onConcept: (text: string) => void };

export function LibraryView({ onScan, onCapture, onConcept }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<import('./LibraryScene').LibraryScene | null>(null);
  const [focus, setFocus] = useState(0);
  const [open, setOpen] = useState<Subject | null>(null);
  const [add, setAdd] = useState(false);
  const [gyro, setGyro] = useState(isNative);
  const [ready, setReady] = useState(false);
  const [noGl, setNoGl] = useState(false);
  const progress = journeyProgress();

  useEffect(() => {
    let off = false;
    import('./LibraryScene').then(({ LibraryScene }) => {
      if (off || !canvas.current) return;
      try {
        const s = new LibraryScene(canvas.current, SUBJECTS, {
          onFocus: (i) => setFocus(i),
          onSelect: (i) => { tap(); setOpen(SUBJECTS[i]!); },
          onChapter: () => { tap(); navigate(`/chapter/${PENDULUM_CHAPTER}`); },
        });
        scene.current = s;
        s.setGyro(gyro);
        setReady(true);
      } catch (e) { console.warn('[library] no WebGL', e); setNoGl(true); }
    });
    return () => { off = true; scene.current?.dispose(); scene.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { scene.current?.setGyro(gyro); }, [gyro]);

  const sub = SUBJECTS[focus]!;
  return (
    <main className="library">
      <canvas ref={canvas} className={`library-canvas ${ready ? 'ready' : ''}`} aria-label="The library: one bookcase per subject" />
      {!ready && !noGl && <div className="library-loading"><span className="skeleton-line w50" /></div>}

      <header className="lib-top">
        <div className="lib-brand"><span className="logo-dot" /> VIGYAN <b>LENS</b></div>
        <button className="glass-icon" onClick={() => navigate('/settings')} aria-label="Settings"><Icon name="sliders" size={20} /></button>
      </header>
      <div className="lib-cards">
      <button className="any-book" onClick={() => { tap(); setAdd(true); }}>
        <Icon name="camera" size={20} />
        <span><b>Bring any textbook</b><small>Scan a page, a PDF or any concept</small></span>
        <Icon name="next" size={18} />
      </button>
      <button className="world-btn" onClick={() => { tap(); navigate('/world'); }}>
        <span className="world-btn-icon"><Icon name="eye" size={26} /></span>
        <span><b>Show &amp; Learn</b><small>Point your camera at anything</small></span>
        <span className="world-btn-new">NEW</span>
      </button>
      </div>

      {noGl ? (
        <section className="lib-list">
          {SUBJECTS.map((s) => <button key={s.id} className={`lib-list-item ${s.spotlight ? 'spot' : ''}`} onClick={() => setOpen(s)} style={{ borderColor: s.color }}><b>{s.name}</b><small>{s.spotlight ? '1 practical lab ready' : 'Coming soon'}</small></button>)}
        </section>
      ) : (
        <section className="lib-bottom">
          {progress && (
            <button className="continue" onClick={() => { tap(); navigate(`/chapter/${PENDULUM_CHAPTER}`); }}>
              <span className="continue-ring" style={{ ['--p' as any]: `${progress.pct}%` }}><span>{progress.pct}%</span></span>
              <span><small>Continue your journey</small><b>The Simple Pendulum</b><small>{progress.next}</small></span>
              <Icon name="play" size={18} />
            </button>
          )}
          <div className="shelf-picker">
            <button className="glass-icon big" onClick={() => { tap(); scene.current?.turn(-1); }} aria-label="Previous subject"><Icon name="back" /></button>
            <button className="shelf-name" onClick={() => { tap(); setOpen(sub); }} style={{ ['--c' as any]: sub.color }}>
              <small>{sub.tamil}</small>
              <b>{sub.name}</b>
              <span className={`pill ${sub.chapters.some((c) => c.active) ? 'live' : ''}`}>{sub.chapters.some((c) => c.active) ? '★ Lab ready · tap to open' : `${sub.chapters.length} chapters · coming soon`}</span>
            </button>
            <button className="glass-icon big" onClick={() => { tap(); scene.current?.turn(1); }} aria-label="Next subject"><Icon name="next" /></button>
          </div>
          <div className="lib-hints">
            <button className={`chip-toggle ${gyro ? 'on' : ''}`} onClick={() => setGyro(!gyro)}><Icon name="motion" size={16} /> {gyro ? 'Move your phone to look around' : 'Look around with the phone'}</button>
          </div>
        </section>
      )}

      {open && <SubjectSheet subject={open} onClose={() => setOpen(null)} onChapter={(id) => { setOpen(null); navigate(chapterPath(id)); }} />}
      {add && <AddSheet onClose={() => setAdd(false)} onScan={() => { setAdd(false); onScan(); }} onCapture={(r, s) => { setAdd(false); onCapture(r, s); }} onConcept={(t) => { setAdd(false); onConcept(t); }} />}
    </main>
  );
}
