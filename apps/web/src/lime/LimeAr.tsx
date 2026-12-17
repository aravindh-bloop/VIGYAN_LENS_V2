// The AR part of the Lime Water Lab: prepare, set up, blow, zoom and the control test, on one live camera view. Builds the
// scene (from the cached AR pack, or the built-in basic recipes), starts hand tracking if this phone can run it (else touch
// and gyro), listens to the microphone for the breath, and shows the tutor's words and the controls.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { TutorBubble } from '../components/TutorBubble';
import { beep, speak, stopSpeaking } from '../lib/speech';
import { success, tap } from '../lib/haptics';
import { openPack } from '../lib/packs';
import { EQ_CLEAR, EQ_FORM, atoms, show } from './chem';
import { BLOW, CONTROL, PREPARE, SETUP, UI, ZOOM, type L } from './content';
import { makeDemo } from './demo';
import { LimeCurve } from './LimeCurve';
import { BreathMic } from './mic';
import { secondsTo, fresh, type LimeState } from './reaction';
import { LimeScene, type HandStatus, type InputMode } from './scene/LimeScene';
import { basicRecipes, recipeProblems, type Recipes } from './scene/recipes';
import { useLime } from './store';
import type { Phase, SceneEvent } from './world';

type Props = { phase: Phase; lang: 'en' | 'ta'; onBack: () => void; onNext: () => void; onLang: () => void };
const HAND_WORDS: Record<HandStatus, L> = {
  off: { en: 'Touch mode', ta: 'தொடு முறை' }, loading: { en: 'Getting hand tracking ready…', ta: 'கை கண்காணிப்பு தயாராகிறது…' },
  ready: { en: 'Show your hand to the camera and pinch to grab', ta: 'கையை கேமராவிடம் காட்டி, பிடிக்கச் சிட்டிகையிடுங்கள்' }, seen: { en: 'I see your hand! Pinch near a thing to grab it', ta: 'உங்கள் கை தெரிகிறது! எடுக்க அருகில் சிட்டிகையிடுங்கள்' },
  grip: { en: 'Holding! Turn your wrist to tip it. Open your fingers to let go', ta: 'பிடித்துள்ளீர்கள்! சாய்க்க மணிக்கட்டைத் திருப்புங்கள். விட விரல்களைத் திறங்கள்' },
  lost: { en: 'Hand lost: it waits upright. Bring your hand back', ta: 'கை தெரியவில்லை: அது நேராக காத்திருக்கிறது. கையைத் திரும்பக் கொண்டு வாருங்கள்' },
  unavailable: { en: 'Hand tracking is not available here: touch mode', ta: 'இங்கே கை கண்காணிப்பு இல்லை: தொடு முறை' }, slow: { en: 'Too slow on this phone: switched to touch mode', ta: 'இந்த தொலைபேசியில் மெதுவாக உள்ளது: தொடு முறைக்கு மாறியது' },
};

export function LimeAr({ phase, lang, onBack, onNext, onLang }: Props) {
  const el = useRef<HTMLDivElement>(null), sceneRef = useRef<LimeScene | null>(null), micRef = useRef<BreathMic | null>(null);
  const lime = useLime();
  const [ready, setReady] = useState(false), [loadPct, setLoadPct] = useState<number | null>(null), [basic, setBasic] = useState(false), [camera, setCamera] = useState(true);
  const [status, setStatus] = useState<{ hands: HandStatus; mode: InputMode; quality: number }>({ hands: 'off', mode: 'touch', quality: 3 });
  const [evs, setEvs] = useState<Set<SceneEvent>>(new Set());
  const [micTick, setMicTick] = useState(0), [micState, setMicState] = useState('idle');
  const [sim, setSim] = useState<{ breath: LimeState; gen: LimeState; air: LimeState }>({ breath: fresh(), gen: fresh(), air: fresh() });
  const [tilt, setTilt] = useState(0), [gyro, setGyro] = useState(false), [lapse, setLapse] = useState(false), [zoom, setZoom] = useState(false), [zoomedFor, setZoomedFor] = useState(0);
  const t0 = useRef<{ first?: number; milky?: number; clear?: number; vin?: number }>({});

  // ---- build the scene once
  useEffect(() => {
    let off = false;
    (async () => {
      let recipes: Recipes = basicRecipes(), isBasic = true;
      const pack = await openPack('lime-lab', { onProgress: (p) => setLoadPct(Math.round((p.loaded / p.total) * 100)) });
      if (pack) { try { const r = await pack.json<Recipes>('recipes.json'); if (!recipeProblems(r).length) { recipes = r; isBasic = false; } } catch { /* use the basic one */ } }
      setLoadPct(null); if (off) return; setBasic(isBasic);
      const s = new LimeScene({ recipes, basic: isBasic, onEvent: (e) => onEvent(e), onStatus: setStatus });
      sceneRef.current = s; if (/[?&]probe\b/.test(location.search) || localStorage.getItem('vl.probe')) (window as unknown as { __lime?: LimeScene }).__lime = s;
      const r = await s.mount(el.current!); if (off) { s.dispose(); return; }
      setCamera(r.camera); s.setPhase(phase); setReady(true);
      void s.startHands((p) => setLoadPct(Math.round((p.loaded / p.total) * 100))).then(() => setLoadPct(null));
    })();
    return () => { off = true; micRef.current?.stop(); stopSpeaking(); sceneRef.current?.dispose(); sceneRef.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- a new phase
  useEffect(() => {
    const s = sceneRef.current; if (!s || !ready) return;
    s.setPhase(phase); setEvs(new Set()); setZoom(phase === 'zoom'); setZoomedFor(0); s.setZoom(phase === 'blow' ? 0.55 : phase === 'zoom' ? 1 : 0); t0.current = {};
    if (phase === 'blow' || phase === 'zoom') void startMic(); else { micRef.current?.stop(); micRef.current = null; s.setBreath(0); }
    if (phase === 'prepare') s.resetBreath();
    if (s.mode === 'demo') s.setDemo(makeDemo(phase));
  }, [phase, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  async function startMic() {
    const m = micRef.current ?? (micRef.current = new BreathMic()); m.onChange = () => { sceneRef.current?.setBreath(m.out.intensity); setMicTick((x) => (x + 1) % 1e6); };
    const st = await m.start(); setMicState(st);
  }
  function demoBreath() { const m = micRef.current ?? (micRef.current = new BreathMic()); m.onChange = () => { sceneRef.current?.setBreath(m.out.intensity); setMicTick((x) => (x + 1) % 1e6); }; m.startDemo(); setMicState('demo'); }

  // ---- events from the lab
  function onEvent(e: SceneEvent) {
    setEvs((p) => new Set(p).add(e));
    const L = useLime.getState();
    if (e === 'powder_added' || e === 'stirred' || e === 'funnel_on' || e === 'tube_placed' || e === 'straw_fixed' || e === 'cloud' || e === 'cleared' || e === 'filtered' || e === 'generated_cloud') { success(); beep(880, 100); }
    if (e === 'grab' || e === 'release') tap();
    if (e === 'filtered') L.mark('prepare');
    if (e === 'straw_fixed') L.mark('setup');
    if (e === 'cloud') { L.mark('blow'); L.mark('cloud'); }
    if (e === 'cleared') L.mark('clear');
    if (e === 'generated_cloud') L.mark('control');
    const now = performance.now() / 1000;
    if (e === 'cloud') t0.current.milky = now; if (e === 'cleared') t0.current.clear = now; if (e === 'vinegar') t0.current.vin = now;
  }
  // numbers for the screen, a few times a second
  useEffect(() => {
    const id = setInterval(() => { const s = sceneRef.current; if (!s) return; setSim({ breath: s.breath, gen: s.gen, air: s.air }); const m = micRef.current; if (m && m.out.breathing && t0.current.first === undefined) t0.current.first = performance.now() / 1000; }, 150);
    return () => clearInterval(id);
  }, []);
  // when the breath test is complete (milky, then clear), or the zoom has been watched for a while, keep a record of it
  useEffect(() => {
    const m = micRef.current, f = t0.current;
    if (phase === 'blow' && evs.has('cloud') && f.first !== undefined && f.milky !== undefined) lime.addTest({ kind: 'breath', secondsToMilky: Math.max(0, f.milky - f.first), secondsToClear: f.clear !== undefined ? Math.max(0, f.clear - f.first) : undefined, breaths: m?.out.count, blowSeconds: m?.out.totalSeconds, peak: sim.breath.peak, simulated: !!m?.demo, at: new Date().toISOString() });
    if (phase === 'control' && evs.has('generated_cloud') && f.vin !== undefined && f.milky === undefined) lime.addTest({ kind: 'generated', secondsToMilky: sim.gen.dose >= 1 ? undefined : undefined, peak: sim.gen.peak, simulated: true, at: new Date().toISOString() });
  }, [evs, phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (phase === 'zoom' && zoom) { const id = setInterval(() => setZoomedFor((x) => { if (x >= 6) lime.mark('zoom'); return x + 1; }), 1000); return () => clearInterval(id); } }, [phase, zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the tutor's words for where the student is
  const m = micRef.current?.out, b = sim.breath;
  const say: L = (() => {
    if (phase === 'prepare') return evs.has('filtered') ? PREPARE.done : evs.has('stirred') ? PREPARE.filter : evs.has('powder_added') ? PREPARE.stir : PREPARE.powder;
    if (phase === 'setup') return evs.has('straw_fixed') ? SETUP.ready : evs.has('tube_placed') ? SETUP.straw : SETUP.tube;
    if (phase === 'blow') { if (micState === 'denied' || micState === 'unavailable') return BLOW.nomic; if (m && m.calibrating) return BLOW.quiet; if (b.stage === 3 && b.turbidity < 0.05) return BLOW.cleared; if (b.stage >= 2 && b.turbidity < 0.85) return BLOW.clearing; if (b.stage >= 2 || b.turbidity > 0.9) return BLOW.peak; if (b.dose > 0.02) return BLOW.building; return BLOW.start; }
    if (phase === 'zoom') return b.caco3 > 0.5 ? ZOOM.lattice : ZOOM.intro;
    return sim.gen.turbidity > 0.2 ? CONTROL.gas : evs.has('vinegar') ? CONTROL.gas : CONTROL.pour;
  })();
  useEffect(() => { if (ready) void speak(say[lang], lang); return () => stopSpeaking(); }, [say.en, lang, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = sceneRef.current;
  const canNext = phase === 'prepare' ? evs.has('filtered') : phase === 'setup' ? evs.has('straw_fixed') : phase === 'blow' ? evs.has('cloud') : phase === 'zoom' ? zoomedFor >= 5 : evs.has('generated_cloud');
  const setMode = (mm: InputMode) => { if (!s) return; if (mm === 'hand') { if (s.tracker) s.setMode('hand'); else void s.startHands(); } else if (mm === 'demo') s.setDemo(makeDemo(phase)); else { s.setDemo(null); s.setMode('touch'); } tap(); };
  const skip = () => { tap(); s?.autofill(); };
  const phases: Phase[] = ['prepare', 'setup', 'blow', 'zoom', 'control'];
  const handText = status.mode === 'demo' ? { en: 'Demo hands are showing how', ta: 'டெமோ கைகள் எப்படி என்று காட்டுகின்றன' } : status.mode === 'touch' ? { en: 'Touch: drag a thing, tip it with the slider', ta: 'தொடு: ஒன்றை இழுக்கவும், சறுக்கியால் சாய்க்கவும்' } : HAND_WORDS[status.hands];

  return (
    <section className="lime-view">
      <div ref={el} className="ar-stage lime-stage" />
      <div className="lime-vignette" />
      <header className="guide-top">
        <button className="glass-icon" onClick={() => { stopSpeaking(); onBack(); }} aria-label="Back"><Icon name="back" /></button>
        <div className="guide-dots">{phases.map((p) => <span key={p} className={p === phase ? 'on' : phases.indexOf(p) < phases.indexOf(phase) ? 'done' : ''} />)}</div>
        <button className="lang-btn" onClick={onLang}>{lang === 'en' ? 'தமிழ்' : 'EN'}</button>
      </header>
      <div className="lime-top">
        {ready && <TutorBubble text={say[lang]} lang={lang} />}
        {!ready && <p className="lime-note">{UI.preparing[lang]} {loadPct !== null ? `${loadPct}%` : ''}</p>}
        {ready && loadPct !== null && <p className="lime-note">{HAND_WORDS.loading[lang]} {loadPct}%</p>}
        {!camera && <p className="lime-note">{lang === 'en' ? 'Camera not available: the lab floats on a dark background.' : 'கேமரா இல்லை: ஆய்வகம் இருண்ட பின்னணியில் மிதக்கிறது.'}</p>}
        {basic && ready && <p className="lime-note">{UI.basic[lang]}</p>}
        {phase !== 'blow' && phase !== 'zoom' && <div className="lime-chips"><span className={`hand-status ${status.hands}`}><Icon name="hand" size={16} /> {handText[lang]}</span></div>}
      </div>
      <div className="lime-bottom">
        {(phase === 'blow' || phase === 'zoom') && (
          <div className="lime-panel">
            <div className="breath-row">
              <div className={`meter ${m?.breathing ? 'on' : ''}`}><i style={{ width: `${Math.round((m?.intensity ?? 0) * 100)}%` }} /></div>
              <small>{m?.calibrating ? `${lang === 'en' ? 'listening' : 'கேட்கிறது'}…` : `${lang === 'en' ? 'breaths' : 'மூச்சுகள்'} ${m?.count ?? 0} · ${(m?.totalSeconds ?? 0).toFixed(1)} s`}</small>
            </div>
            <LimeCurve dose={b.dose} turbidity={b.turbidity} lang={lang} compact />
            {phase === 'zoom' && <EquationMorph progress={b.caco3} stage={b.stage} lang={lang} />}
            <p className="small muted">{lang === 'en' ? 'Virtual lab simulation: your breath is real, the chemistry is a scaled model.' : 'மெய்நிகர் ஆய்வக உருவகம்: உங்கள் மூச்சு உண்மை, வேதியியல் ஒரு அளவிடப்பட்ட மாதிரி.'}</p>
          </div>
        )}
        {phase === 'control' && (
          <div className="lime-panel">
            <div className="compare">
              <div><b>{lang === 'en' ? 'Your breath' : 'உங்கள் மூச்சு'}</b><span style={{ ['--v' as string]: sim.breath.turbidity }} className="swatch" /><small>{(secondsTo(fresh(), 'breath', 1)).toFixed(0)} s</small></div>
              <div><b>{lang === 'en' ? 'Vinegar + soda' : 'வினிகர் + சோடா'}</b><span style={{ ['--v' as string]: sim.gen.turbidity }} className="swatch" /><small>{sim.gen.dose > 0 ? `${(sim.gen.dose * 100).toFixed(0)}%` : '…'}</small></div>
              <div><b>{lang === 'en' ? 'Plain air' : 'சாதாரண காற்று'}</b><span style={{ ['--v' as string]: sim.air.turbidity }} className="swatch" /><small>{(secondsTo(fresh(), 'air', 1)).toFixed(0)} s ({lang === 'en' ? 'model' : 'மாதிரி'})</small></div>
            </div>
            <p className="small">{CONTROL.air[lang]}</p>
            <button className={`btn small-btn ${lapse ? 'primary' : ''}`} onClick={() => { tap(); const v = !lapse; setLapse(v); if (s) s.timelapse = v; }}><Icon name="clock" size={18} /> {lang === 'en' ? 'Time-lapse (1 s = 1 min)' : 'கால இடைவெளி (1 வி = 1 நிமி)'}</button>
          </div>
        )}
        {status.mode === 'touch' && phase !== 'blow' && phase !== 'zoom' && (
          <label className="lime-tilt">{lang === 'en' ? 'Tip the thing you are holding' : 'பிடித்துள்ளதைச் சாய்க்கவும்'}
            <input type="range" min={0} max={1} step={0.01} value={tilt} onChange={(e) => { const v = Number(e.target.value); setTilt(v); if (s) s.touchTilt = v; }} onPointerUp={() => { setTilt(0); if (s) s.touchTilt = 0; }} />
            <button className={`link ${gyro ? 'on' : ''}`} onClick={() => { const v = !gyro; setGyro(v); if (s) s.gyroTilt = v; }}><Icon name="motion" size={16} /> {gyro ? (lang === 'en' ? 'Phone tilt tips it' : 'தொலைபேசி சாய்வு சாய்க்கும்') : (lang === 'en' ? 'Use the phone tilt' : 'தொலைபேசி சாய்வைப் பயன்படுத்து')}</button>
          </label>
        )}
        <div className="lime-modes" role="group" aria-label="Input">
          {phase !== 'blow' && phase !== 'zoom' && (<>
            <button className={status.mode === 'hand' ? 'on' : ''} onClick={() => setMode('hand')}><Icon name="hand" size={16} /> {lang === 'en' ? 'Hands' : 'கைகள்'}</button>
            <button className={status.mode === 'touch' ? 'on' : ''} onClick={() => setMode('touch')}>{UI.touch[lang]}</button>
            <button className={status.mode === 'demo' ? 'on' : ''} onClick={() => setMode('demo')}>{UI.demo[lang]}</button>
          </>)}
          {(phase === 'blow' || phase === 'zoom') && (<>
            <button className={micState === 'running' && !micRef.current?.demo ? 'on' : ''} onClick={() => void startMic()}><Icon name="mic" size={16} /> {lang === 'en' ? 'My breath' : 'என் மூச்சு'}</button>
            <button className={micRef.current?.demo ? 'on' : ''} onClick={demoBreath}>{UI.demoBreath[lang]}</button>
            {phase === 'blow' && <button onClick={() => { tap(); setZoom(true); lime.mark('zoom'); onNext(); }}><Icon name="spark" size={16} /> {STAGE_ZOOM[lang]}</button>}
          </>)}
        </div>
        <div className="row lime-nav">
          <button className="btn" onClick={() => { stopSpeaking(); onBack(); }}><Icon name="back" /> {UI.back[lang]}</button>
          {(phase === 'prepare' || phase === 'setup' || phase === 'control') && !canNext && <button className="btn" onClick={skip}>{UI.skip[lang]}</button>}
          <button className="btn primary" disabled={!canNext} onClick={() => { stopSpeaking(); onNext(); }}>{UI.next[lang]} <Icon name="next" /></button>
        </div>
      </div>
    </section>
  );
}
const STAGE_ZOOM: L = { en: 'Zoom in', ta: 'உள்ளே பார்' };

/** The balanced equation, shown with its atom counts, crossing over from the first reaction to the second as the milk forms and clears. */
function EquationMorph({ progress, stage, lang }: { progress: number; stage: number; lang: 'en' | 'ta' }) {
  const eq = stage >= 2 ? EQ_CLEAR : EQ_FORM, count = (side: typeof eq.reactants) => { const t: Record<string, number> = {}; for (const x of side) for (const [k, v] of Object.entries(atoms(x.formula))) t[k] = (t[k] ?? 0) + v * x.coef; return Object.entries(t).map(([k, v]) => `${k}${v}`).join(' '); };
  return (
    <div className="eq-morph" key={eq.id}>
      <b>{show(eq)}</b>
      <small>{count(eq.reactants)} → {count(eq.products)} ✓</small>
      <div className="eq-bar"><i style={{ width: `${Math.round((stage >= 2 ? 1 - progress : progress) * 100)}%` }} /></div>
      <small lang={lang}>{eq.note[lang]}</small>
    </div>
  );
}
