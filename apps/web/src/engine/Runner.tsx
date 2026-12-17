// The nine-phase runner: ONE screen that walks any experiment (learn → predict → setup → measure → compare → analyse →
// explore → explain → quiz → lab record) from its spec. The tutor's words come from the spec (English and Tamil,
// pre-written), so a built-in experiment makes no network call at all.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Share } from '@capacitor/share';
import './runner.css';
import { PHASES, t, validateSpec, type ExperimentSpec, type Lang, type Phase, type SensorKind } from './spec';
import type { ExperimentModule, MeasureState, Measurer } from './module';
import { resolveExperiment } from './resolve';
import { loadProgress, saveProgress, clearProgress, type Progress } from './progress';
import { useOnline } from './useOnline';
import { holdScreen, freeScreen } from './wakelock';
import { sensors, type Channel, type Trouble } from '../sensors/service';
import { Stage } from '../ar/kit/scene';
import { getLanguage, setLanguage } from '../lib/prefs';
import { speak, stopSpeaking } from '../lib/speech';
import { navigate } from '../lib/nav';
import { tap, success } from '../lib/haptics';
import { Icon } from '../components/Icon';
import { PerfHud, toggleHud } from './PerfHud';
import { Boundary } from './Boundary';
import { askTutor } from './planner';
import { nextInReel, play, seedRandom } from './autoplay';
import { CameraPreview } from './CameraPreview';

const EMPTY: MeasureState = { status: 'idle', live: {}, trials: [] };
const channelFor = (s: SensorKind): Channel[] => (s === 'motion' || s === 'magnet' || s === 'mic' || s === 'camera' ? [s] : []);
const UI = {
  next: { en: 'Next', ta: 'அடுத்து' }, back: { en: 'Back', ta: 'பின்' }, start: { en: 'Start', ta: 'தொடங்கு' }, stop: { en: 'Stop', ta: 'நிறுத்து' },
  again: { en: 'Measure again', ta: 'மீண்டும் அளவிடு' }, demo: { en: 'Demo mode', ta: 'டெமோ முறை' }, offline: { en: 'Offline: works fine', ta: 'இணைப்பு இல்லை: இயங்கும்' },
  noSensor: { en: 'This phone did not send data from the sensor. You can try again, or use the demo mode.', ta: 'சென்சாரிடமிருந்து தரவு வரவில்லை. மீண்டும் முயலலாம், அல்லது டெமோ முறையைப் பயன்படுத்தலாம்.' },
  predicted: { en: 'You predicted', ta: 'உங்கள் ஊகம்' }, measured: { en: 'The phone measured', ta: 'போன் அளந்தது' }, noGuess: { en: 'You skipped the guess. Next time, guess first: it makes the result mean more.', ta: 'நீங்கள் ஊகிக்கவில்லை. அடுத்த முறை முதலில் ஊகியுங்கள்.' },
  record: { en: 'Lab record', ta: 'ஆய்வுப் பதிவு' }, share: { en: 'Share', ta: 'பகிர்' }, restart: { en: 'Do it again', ta: 'மீண்டும் செய்' }, score: { en: 'Quiz score', ta: 'வினாடி வினா மதிப்பெண்' },
  trials: { en: 'trials', ta: 'முயற்சிகள்' }, tryAgain: { en: 'Try again', ta: 'மீண்டும் முயல்' }, sceneOff: { en: 'The 3D view could not start on this phone. The measurements still work.', ta: 'இந்த போனில் 3D காட்சி தொடங்கவில்லை. அளவீடுகள் இன்னும் வேலை செய்கின்றன.' }, paused: { en: 'Paused while the app was in the background. Tap Start to measure again.', ta: 'ஆப் பின்னணியில் இருந்ததால் இடைநிறுத்தப்பட்டது. மீண்டும் அளவிட தொடங்கு தட்டுங்கள்.' }, note: { en: 'Your tutor says:', ta: 'உங்கள் ஆசிரியர்:' }, ask: { en: 'Ask', ta: 'கேள்' }, askPh: { en: 'Ask the tutor anything about this…', ta: 'இதைப் பற்றி எதையும் கேளுங்கள்…' }, needNet: { en: 'Questions need the internet. The experiment itself works offline.', ta: 'கேள்விகளுக்கு இணையம் தேவை. சோதனை இணையமின்றி இயங்கும்.' }, needMore: { en: 'Finish at least', ta: 'குறைந்தது இத்தனை முடிக்கவும்' }, home: { en: 'Done', ta: 'முடிந்தது' },
};
const u = (k: keyof typeof UI, lang: Lang) => UI[k][lang];
const NAMES: Record<Channel, { en: string; ta: string }> = { motion: { en: 'motion sensor', ta: 'இயக்க சென்சார்' }, magnet: { en: 'compass', ta: 'திசைகாட்டி' }, mic: { en: 'microphone', ta: 'மைக்' }, camera: { en: 'camera', ta: 'கேமரா' } };
/** What to tell the student when a sensor is refused, taken away, missing or silent. Always with a way forward. */
function troubleText(t: Trouble, lang: Lang): string {
  const n = NAMES[t.channel][lang], en = NAMES[t.channel].en;
  if (lang === 'ta') return t.kind === 'denied' ? `${n} அனுமதி வழங்கப்படவில்லை. அமைப்புகள் → ஆப்ஸ் → VIGYAN LENS → அனுமதிகளில் அனுமதியுங்கள், அல்லது டெமோ முறையைப் பயன்படுத்துங்கள்.` : t.kind === 'ended' ? `${n} நின்றுவிட்டது (அனுமதி நீக்கப்பட்டது, அல்லது வேறு ஆப் எடுத்துக்கொண்டது).` : t.kind === 'stalled' ? `${n} தரவு அனுப்புவதை நிறுத்தியது.` : `இந்த போன் ${n} தரவை ஆப்புக்குத் தரவில்லை.`;
  return t.kind === 'denied' ? `The ${en} permission was not given. Allow it in Settings → Apps → VIGYAN LENS → Permissions, or use the demo mode.` : t.kind === 'ended' ? `The ${en} stopped (the permission was taken away, or another app took it).` : t.kind === 'stalled' ? `The ${en} stopped sending data.` : `This phone does not give the app ${en} data.`;
}

export function Runner({ id }: { id: string }) {
  const [loaded, setLoaded] = useState<{ spec: ExperimentSpec; module: ExperimentModule } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let off = false; setLoaded(null); setError(null); // a different experiment: never show the old one while the new one loads
    resolveExperiment(id).then((l) => {
      const problems = validateSpec(l.spec);
      if (problems.length) throw new Error(`This experiment is not valid: ${problems[0]}`);
      if (!off) setLoaded(l);
    }).catch((e) => !off && setError(String(e?.message ?? e)));
    return () => { off = true; };
  }, [id]);
  if (error) return <main className="page"><div className="card error" style={{ marginTop: 16 }}><h2>Could not open</h2><p>{error}</p><button className="btn" onClick={() => navigate('/')}>Back</button></div></main>;
  if (!loaded) return <main className="page"><div className="card"><span className="skeleton-line" /><span className="skeleton-line w70" /></div></main>;
  return <Boundary id={id}><Lab key={id} spec={loaded.spec} module={loaded.module} /></Boundary>;
}

function Lab({ spec, module }: { spec: ExperimentSpec; module: ExperimentModule }) {
  if ((window as unknown as { __vigyanCrash?: boolean }).__vigyanCrash) throw new Error('self-test crash'); // lets the browser checks prove the error boundary works
  const [lang, setLang] = useState<Lang>(getLanguage());
  const [prog, setProg] = useState<Progress>(() => loadProgress(spec.id));
  const [phaseIdx, setPhaseIdx] = useState(() => Math.min(prog.phase, PHASES.length - 1));
  const [record, setRecord] = useState(false);
  const [m, setM] = useState<MeasureState>(EMPTY);
  const [params, setParams] = useState<Record<string, number>>(() => Object.fromEntries((module.params ?? []).map((p) => [p.key, p.start])));
  const [probe, setProbe] = useState<'idle' | 'checking' | 'ok' | 'missing'>('idle');
  const [demo, setDemo] = useState(sensors.isDemo);
  const [quizAt, setQuizAt] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(prog.quiz?.right ?? 0);
  const online = useOnline();
  const [hudTick, setHudTick] = useState(0);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [sceneError, setSceneError] = useState(false);
  const [paused, setPaused] = useState(false);
  const busy = useRef(false); const navAt = useRef(0); const since = useRef(0);
  const [pulse, setPulse] = useState(false);
  const seen = useRef(m.trials.length);
  const taps = useRef({ n: 0, at: 0 });
  const stageEl = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const measurer = useRef<Measurer | null>(null);
  // one stable object the measurer keeps reading: the steppers change its values in place
  const paramsRef = useRef(params); Object.assign(paramsRef.current, params);
  const phase: Phase = spec.phases[phaseIdx]!;
  const minTrials = module.minTrials ?? 1;

  // ---- lifetime: the measurer, the scene, the screen lock; everything is released on exit
  useEffect(() => {
    holdScreen();
    const me = module.createMeasurer({ sensors, spec, lang, params: paramsRef.current });
    measurer.current = me;
    let tick = 0, latest = me.state;
    const off = me.subscribe((s) => {
      latest = s;
      stage.current?.setInput({ measure: s });
      if (!tick) tick = window.setTimeout(() => { tick = 0; setM(latest); }, 100); // React sees ~10 updates a second; the scene sees all
    });
    let st: Stage | null = null;
    try { st = new Stage(stageEl.current!, module.createScene(spec), { measure: me.state, phase: spec.phases[phaseIdx]!.ar, prediction: prog.prediction, params: paramsRef.current, tilt: { pitch: 0, roll: 0, yaw: 0 } }); }
    catch (e) { console.warn('[stage] could not start', e); setSceneError(true); } // no WebGL (or a scene bug): the numbers still work
    stage.current = st;
    const offTrouble = sensors.onTrouble((t) => { me.stop(); setTrouble(t); });
    // sent to the background: the sensors stop (service), so end the trial cleanly instead of leaving it "running"
    const onHide = () => { if (document.hidden && (me.state.status === 'running' || me.state.status === 'calibrating')) { me.stop(); setPaused(true); } };
    document.addEventListener('visibilitychange', onHide);
    return () => { document.removeEventListener('visibilitychange', onHide); offTrouble(); off(); clearTimeout(tick); me.stop(); st?.dispose(); stage.current = null; sensors.release(); sensors.setDemo(false); freeScreen(); stopSpeaking(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Guided Demo Mode (?auto=1): the experiment plays itself with simulated sensors, at real speed, from a seeded random source
  const auto = useMemo(() => new URLSearchParams(location.search).get('auto') === '1', []);
  const reel = useMemo(() => new URLSearchParams(location.search).get('reel') === '1', []);
  const stateRef = useRef(m); stateRef.current = m;
  const phaseRef = useRef(phaseIdx); phaseRef.current = phaseIdx;
  useEffect(() => {
    if (!auto) return;
    let dead = false; const restore = seedRandom(0x5eed1e55);
    sensors.setDemo(true); setDemo(true); setProbe('ok');
    void play({
      spec, minTrials: module.minTrials ?? 1, highlight: reel, phaseIndex: () => phaseRef.current, go: (i) => setPhaseIdx(i), state: () => measurer.current?.state ?? stateRef.current,
      start: async () => { await measurer.current!.start(); }, stop: () => measurer.current?.stop(), poke: (id) => measurer.current?.poke?.(id),
      setParam: (k, v) => setParams((p) => ({ ...p, [k]: v })), click: (sel) => document.querySelector<HTMLElement>(sel)?.click(), cancelled: () => dead,
      finished: () => { const next = reel ? nextInReel(spec.id) : null; navigate(next ? `/lab/${next}?auto=1&reel=1` : '/', true); },
    });
    return () => { dead = true; restore(); sensors.setDemo(false); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- entering a phase: allow only its sensor, stop the previous one, set the scene, say the words
  useEffect(() => {
    measurer.current?.stop();
    sensors.claim(channelFor(phase.sensor));
    stage.current?.setInput({ phase: phase.ar, prediction: prog.prediction, params });
    void speak(t(phase.script, lang), lang);
    const next = { ...prog, phase: phaseIdx };
    setProg(next); saveProgress(spec.id, next);
    return () => stopSpeaking();
  }, [phaseIdx, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { stage.current?.setInput({ params, prediction: prog.prediction }); }, [params, prog.prediction]);

  // prefetch: while the student reads the analysis, the tutor's note for the NEXT phase (explain) is fetched in the background
  const fetched = useRef('');
  useEffect(() => {
    if (phase.id !== 'analyse' || !online || !(m.trials.length || prog.trials.length)) return;
    const results = module.record({ ...EMPTY, trials: m.trials.length ? m.trials : prog.trials }, 'en'), key = results.join('|') + lang;
    if (fetched.current === key) return; fetched.current = key;
    const ctl = new AbortController();
    askTutor({ mode: 'feedback', title: spec.title.en, results, language: lang, signal: ctl.signal }).then(setNote).catch(() => {});
    return () => ctl.abort();
  }, [phaseIdx, online, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  // keep the trials so the record and the note survive leaving the app
  useEffect(() => { if (m.trials.length && m.trials.length !== prog.trials.length) { const p = { ...prog, trials: m.trials }; setProg(p); saveProgress(spec.id, p); } }, [m.trials.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // a correct, accepted measurement: a ring pulses round the stage and the phone taps (the haptic plugin is already in the app)
  useEffect(() => {
    if (m.trials.length > seen.current) { setPulse(true); success(); const id = setTimeout(() => setPulse(false), 800); seen.current = m.trials.length; return () => clearTimeout(id); }
    seen.current = m.trials.length;
  }, [m.trials.length]);

  // a sensor that goes quiet while measuring (not in the demo mode) is reported after 4 seconds
  useEffect(() => {
    if (m.status === 'running' || m.status === 'calibrating') since.current ||= performance.now(); else since.current = 0;
    const id = setInterval(() => {
      const ch = channelFor(phase.sensor)[0], st = measurer.current?.state.status;
      if (!ch || sensors.isDemo || !(st === 'running' || st === 'calibrating') || !since.current) return;
      if (performance.now() - Math.max(since.current, sensors.lastSeen(ch) ?? 0) > 4000) { measurer.current?.stop(); setTrouble({ channel: ch, kind: 'stalled' }); since.current = 0; }
    }, 1000);
    return () => clearInterval(id);
  }, [m.status, phaseIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  // rapid taps cannot skip phases: one move per 280 ms
  const go = useCallback((i: number) => { const now = performance.now(); if (now - navAt.current < 280) return; navAt.current = now; tap(); setPhaseIdx(Math.max(0, Math.min(PHASES.length - 1, i))); setRecord(false); setTrouble(null); setPaused(false); }, []);
  const toggleLang = () => { const l: Lang = lang === 'en' ? 'ta' : 'en'; setLanguage(l); setLang(l); };
  const setDemoMode = (on: boolean) => { sensors.setDemo(on); setDemo(on); setProbe(on ? 'ok' : 'idle'); };

  async function check() {
    const ch = channelFor(phase.sensor)[0];
    if (!ch) { setProbe('ok'); return; }
    setProbe('checking');
    setProbe((await sensors.probe(ch)) ? 'ok' : 'missing');
    sensors.stopAll();
  }
  async function begin() { if (busy.current) return; const st = measurer.current!.state.status; if (st === 'running' || st === 'calibrating') return; busy.current = true; setTrouble(null); setPaused(false); tap(); try { await measurer.current!.start(); } finally { busy.current = false; } }
  const finishedTrials = m.trials.length;
  const canLeave = (phase.id !== 'measure' && phase.id !== 'explore') || finishedTrials >= minTrials || phase.id === 'explore';
  const q = spec.phases[8]!.quiz!;

  // ---- parts of the screen
  const ask = phase.ask;
  const truth = ask?.kind === 'number' ? (m.result?.[ask.truth] ?? m.trials[m.trials.length - 1]?.[ask.truth]) : undefined;

  function body() {
    switch (phase.id) {
      case 'predict': return ask ? (
        <div className="card">
          <b>{t(ask.prompt, lang)}</b>
          {ask.kind === 'choice' ? (
            <div className="opts">{ask.options.map((o, i) => <button key={i} className={`opt ${prog.prediction === i ? 'on' : ''}`} onClick={() => { tap(); const p = { ...prog, prediction: i }; setProg(p); saveProgress(spec.id, p); }}>{t(o, lang)}</button>)}</div>
          ) : (
            <div className="stepper">
              <button className="icon-btn" onClick={() => bump(-ask.step)} aria-label="Less">−</button>
              <output>{(prog.prediction ?? ask.start).toFixed(ask.step < 1 ? 1 : 0)} <small>{ask.unit}</small></output>
              <button className="icon-btn" onClick={() => bump(ask.step)} aria-label="More">+</button>
            </div>
          )}
        </div>
      ) : null;
      case 'setup': return (
        <>
          {(module.params ?? []).map((p) => (
            <div className="card" key={p.key}>
              <b>{t(p.label, lang)}</b>
              <div className="stepper">
                <button className="icon-btn" onClick={() => setParams({ ...params, [p.key]: Math.max(p.min, +(params[p.key]! - p.step).toFixed(3)) })}>−</button>
                <output>{params[p.key]} <small>{p.unit}</small></output>
                <button className="icon-btn" onClick={() => setParams({ ...params, [p.key]: Math.min(p.max, +(params[p.key]! + p.step).toFixed(3)) })}>+</button>
              </div>
            </div>
          ))}
          <div className="card">
            <div className="row-between">
              <b>{phase.sensor === 'none' || phase.sensor === 'touch' ? '✓' : probe === 'ok' ? '✓ Sensor ready' : probe === 'checking' ? 'Checking the sensor…' : probe === 'missing' ? '✗ No sensor data' : 'Check the sensor'}</b>
              {phase.sensor !== 'none' && phase.sensor !== 'touch' && probe !== 'ok' && <button className="btn small-btn" onClick={() => void check()} disabled={probe === 'checking'}>Check</button>}
            </div>
            {probe === 'missing' && <p className="warn">{u('noSensor', lang)}</p>}
            <label className="switch"><input type="checkbox" checked={demo} onChange={(e) => setDemoMode(e.target.checked)} /> {u('demo', lang)}</label>
          </div>
        </>
      );
      case 'measure': case 'explore': return (
        <div className="card">
          <Readout m={m} lang={lang} />
          {module.liveParams && module.params?.map((p) => (
            <label key={p.key} className="slider"><span>{t(p.label, lang)}: <b>{params[p.key]} {p.unit}</b></span>
              <input type="range" min={p.min} max={p.max} step={p.step} value={params[p.key]} onChange={(e) => setParams({ ...params, [p.key]: Number(e.target.value) })} /></label>
          ))}
          <div className="row">
            {m.status === 'running' || m.status === 'calibrating' ? <button className="btn big" onClick={() => measurer.current!.stop()}><Icon name="close" /> {u('stop', lang)}</button>
              : <button className="btn primary big" onClick={() => void begin()}><Icon name="play" /> {finishedTrials ? u('again', lang) : u('start', lang)}</button>}
          </div>
          {(m.status === 'running') && module.actions?.map((a) => <button key={a.id} className="btn wide" onClick={() => { tap(); measurer.current!.poke?.(a.id); }}>{t(a.label, lang)}</button>)}
          {m.hint && <p className={m.status === 'failed' ? 'warn' : 'muted'}>{t(m.hint, lang)}</p>}
          {finishedTrials > 0 && <small className="muted">{finishedTrials} {u('trials', lang)}</small>}
        </div>
      );
      case 'compare': return (
        <div className="card">
          {prog.prediction === undefined || !ask && !spec.phases[1]!.ask ? <p>{u('noGuess', lang)}</p> : compare()}
        </div>
      );
      case 'analyse': return <div className="card"><ul className="lines">{module.record(m.trials.length ? m : { ...m, trials: prog.trials }, lang).map((l, i) => <li key={i}>{l}</li>)}</ul></div>;
      case 'explain': return tutorCard();
      case 'quiz': return record ? recordCard() : quizCard();
      default: return null;
    }
  }
  /** The tutor's personal note on the student's results (fetched in the background while they were analysing) and the
   *  follow-up question box. Offline or failing, the scripted explanation above stays and this says so. */
  function tutorCard() {
    const results = module.record({ ...EMPTY, trials: m.trials.length ? m.trials : prog.trials, result: m.result }, 'en');
    const ask = async () => {
      const text = question.trim(); if (text.length < 2) return;
      setAsking(true); setAnswer(null);
      try { setAnswer(await askTutor({ mode: 'question', title: spec.title.en, results, question: text, language: lang })); }
      catch (e) { setAnswer(online ? String((e as Error).message) : u('needNet', lang)); }
      setAsking(false);
    };
    return (
      <div className="card">
        {note && <p className="note" lang={lang}><b>{u('note', lang)}</b> {note}</p>}
        <form className="ask-row" onSubmit={(e) => { e.preventDefault(); void ask(); }}>
          <input className="field" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={u('askPh', lang)} maxLength={200} />
          <button className="btn primary" disabled={asking || question.trim().length < 2 || !online}>{asking ? '…' : u('ask', lang)}</button>
        </form>
        {!online && <small className="muted">{u('needNet', lang)}</small>}
        {answer && <p lang={lang}>{answer}</p>}
      </div>
    );
  }
  function bump(d: number) {
    const a = spec.phases[1]!.ask; if (a?.kind !== 'number') return;
    const v = Math.min(a.max, Math.max(a.min, +((prog.prediction ?? a.start) + d).toFixed(3)));
    const p = { ...prog, prediction: v }; setProg(p); saveProgress(spec.id, p);
  }
  function compare() {
    const a = spec.phases[1]!.ask!;
    const last = m.trials[m.trials.length - 1] ?? prog.trials[prog.trials.length - 1];
    if (a.kind === 'choice') return <p>{u('predicted', lang)}: <b>{t(a.options[prog.prediction!]!, lang)}</b>{a.right !== undefined && (prog.prediction === a.right ? ' ✓' : ` ✗ → ${t(a.options[a.right]!, lang)}`)}</p>;
    const meas = last?.[a.truth];
    if (meas === undefined) return <p className="muted">{u('measured', lang)}: –</p>;
    const off = Math.abs(prog.prediction! - meas) / Math.max(Math.abs(meas), 1e-9) * 100;
    return <p>{u('predicted', lang)}: <b>{prog.prediction!.toFixed(2)} {a.unit}</b><br />{u('measured', lang)}: <b>{meas.toFixed(2)} {a.unit}</b><br /><span className={off < 15 ? 'good' : 'warn'}>{off.toFixed(0)}%</span></p>;
  }
  function quizCard() {
    const item = q[quizAt];
    if (!item) return (
      <div className="card"><b>{u('score', lang)}: {right} / {q.length}</b><div className="row"><button className="btn primary big" onClick={() => { const p = { ...prog, quiz: { right, of: q.length } }; setProg(p); saveProgress(spec.id, p); success(); setRecord(true); }}><Icon name="doc" /> {u('record', lang)}</button></div></div>
    );
    return (
      <div className="card">
        <b>{quizAt + 1}/{q.length}. {t(item.q, lang)}</b>
        <div className="opts">{item.options.map((o, i) => <button key={i} disabled={picked !== null} className={`opt ${picked === null ? '' : i === item.answer ? 'right' : i === picked ? 'wrong' : ''}`} onClick={() => { setPicked(i); if (i === item.answer) setRight((r) => r + 1); (i === item.answer ? success : tap)(); }}>{t(o, lang)}</button>)}</div>
        {picked !== null && <><p className="muted">{t(item.why, lang)}</p><button className="btn primary" onClick={() => { setPicked(null); setQuizAt(quizAt + 1); }}>{u('next', lang)}</button></>}
      </div>
    );
  }
  function recordText() {
    const lines = [`${t(spec.title, lang)} · ${u('record', lang)}`, spec.formula ?? '', ...module.record({ ...EMPTY, trials: m.trials.length ? m.trials : prog.trials, result: m.result }, lang)];
    if (prog.quiz) lines.push(`${u('score', lang)}: ${prog.quiz.right}/${prog.quiz.of}`);
    return lines.filter(Boolean).join('\n');
  }
  function recordCard() {
    return (
      <div className="card record">
        <h3>{t(spec.title, lang)}</h3>
        <pre>{recordText()}</pre>
        <div className="row">
          <button className="btn" onClick={() => void Share.share({ title: t(spec.title, lang), text: recordText() }).catch(() => {})}>{u('share', lang)}</button>
          <button className="btn" onClick={() => { clearProgress(spec.id); navigate('/'); }}>{u('home', lang)}</button>
        </div>
      </div>
    );
  }

  const title = useMemo(() => t(spec.title, lang), [spec, lang]);
  return (
    <main className="lab-run">
      <header className="topbar dark">
        <button className="icon-btn" onClick={() => navigate('/')} aria-label="Back"><Icon name="back" /></button>
        <span className="topbar-title" onClick={() => { const k = taps.current, now = Date.now(); k.n = now - k.at < 600 ? k.n + 1 : 1; k.at = now; if (k.n >= 5) { k.n = 0; toggleHud(); setHudTick((x) => x + 1); } }}>{title}</span>
        <span className={`net ${online ? 'on' : 'off'}`}>{online ? '' : u('offline', lang)}</span>
        <button className="icon-btn" onClick={toggleLang} aria-label="Language">{lang === 'en' ? 'த' : 'En'}</button>
      </header>
      <div className={`stage-wrap ${pulse ? 'pulse' : ''}`}><div ref={stageEl} className="ar-stage dark" />{module.preview === 'camera' && <CameraPreview frame={module.frameParam ? params[module.frameParam] : undefined} />}<PerfHud stage={stage} tick={hudTick} /></div>
      {sceneError && <p className="trouble soft">{u('sceneOff', lang)}</p>}
      {paused && !trouble && <p className="trouble soft">{u('paused', lang)}</p>}
      {trouble && (
        <div className="trouble" role="alert">
          <p>{troubleText(trouble, lang)}</p>
          <div className="row"><button className="btn small-btn" onClick={() => { sensors.setDemo(true); setDemo(true); setProbe('ok'); setTrouble(null); }}>{u('demo', lang)}</button><button className="btn small-btn primary" onClick={() => { setTrouble(null); void begin(); }}>{u('tryAgain', lang)}</button></div>
        </div>
      )}
      <ol className="dots">{PHASES.map((p, i) => <li key={p} className={i === phaseIdx ? 'now' : i < phaseIdx ? 'past' : ''} onClick={() => i <= phaseIdx && go(i)} />)}</ol>
      <section className="lab-body" key={phaseIdx}>
        <div className="tutor">
          <small className="goal">{phaseIdx + 1}/9 · {t(phase.goal, lang)}</small>
          <StreamText text={t(phase.script, lang)} lang={lang} />
          <button className="icon-btn small" onClick={() => void speak(t(phase.script, lang), lang)} aria-label="Read aloud"><Icon name="sound" size={20} /></button>
        </div>
        {body()}
      </section>
      <footer className="lab-nav">
        <button className="btn" disabled={phaseIdx === 0} onClick={() => go(phaseIdx - 1)}><Icon name="back" /> {u('back', lang)}</button>
        {phase.id !== 'quiz' && <button className="btn primary" disabled={!canLeave && phase.id === 'measure'} onClick={() => go(phaseIdx + 1)}>{!canLeave && phase.id === 'measure' ? `${finishedTrials}/${minTrials} ${u('trials', lang)}` : u('next', lang)} <Icon name="next" /></button>}
      </footer>
    </main>
  );
}

/** The tutor's words appear as if being said (about 100 characters a second); a tap shows them all. Reduced-motion settings skip it. */
function StreamText({ text, lang }: { text: string; lang: Lang }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setN(text.length); return; }
    const id = setInterval(() => setN((k) => { if (k >= text.length) { clearInterval(id); return k; } return k + 2; }), 20);
    return () => clearInterval(id);
  }, [text]);
  return <p lang={lang} onClick={() => setN(text.length)} aria-label={text}>{text.slice(0, n)}<span className="caret" hidden={n >= text.length} /></p>;
}

function Readout({ m, lang }: { m: MeasureState; lang: Lang }) {
  const keys = Object.keys(m.live);
  if (!keys.length) return <div className="readout muted">{m.status === 'calibrating' ? '…' : '–'}</div>;
  void lang;
  return <div className="readout">{keys.slice(0, 4).map((k) => <span key={k}><small>{k}</small><b>{Number.isInteger(m.live[k]) ? m.live[k] : m.live[k]!.toFixed(2)}</b></span>)}</div>;
}
