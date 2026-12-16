// The pendulum experiment, step by step: predict → set up → measure (live graph) → result → the Prediction Ghost in AR
// → two more trials → the law (T against √L, g) → the explanation → the quiz → the lab record.
// At each step the tutor agent (Groq, via the server) words what the tutor says and calls that step's tool; the phone
// runs the tool: it asks, measures, draws and computes. Every number shown comes from the phone's own sensors and maths.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { LessonPlan } from '@vigyan/shared';
import { useLesson } from '../lib/lesson';
import { getLesson, getQuiz, planById, keepPlanById } from '../lib/api';
import { useLab, nextLength, labFit, TRIAL_LENGTHS, PREDICTION_LENGTH, type TrialRecord } from '../lib/lab';
import { agentTurn, prefetchTurn, type AgentState, type AgentStep, type AgentTurn } from '../lib/agent';
import { recordMotion, simulating, type MotionMeasurement } from '../sensors/motion';
import { armMotion, type ArmState } from '../sensors/arm';
import { success, warn, tap } from '../lib/haptics';
import { SetupGuide } from '../components/SetupGuide';
import { CHAPTER_PLAN, chapterLessonId } from '../lib/chapter';
import { labExplanation } from '../lib/offline';
import { PENDULUM_CHAPTER } from '../lib/catalog';
import { formulaPeriod, gFromTrial, G_REF } from '../physics/fit';
import { speak, stopSpeaking, beep, voiceOn, setVoiceOn } from '../lib/speech';
import { setLanguage } from '../lib/prefs';
import { navigate } from '../lib/nav';
import { mark } from '../lib/timing';
import { Icon } from '../components/Icon';
import { TutorBubble } from '../components/TutorBubble';
import { LiveGraph, createFeed } from '../components/LiveGraph';
import { FitChart } from '../components/FitChart';
import { ExplainCard } from '../components/ExplainCard';
import { QuizSheet } from '../components/QuizSheet';
import { ArStage } from '../components/ArStage';

const RECORD_S = 12;
const COUNTDOWN_S = 5;

const f2 = (x: number) => x.toFixed(2);
const f3 = (x: number) => x.toFixed(3);

export function LabView({ lessonId }: { lessonId: string }) {
  const lesson = useLesson();
  const lab = useLab();
  // the plan: from the lesson just read, else kept on the phone, else (the chapter) built in; the server is only asked
  // when none of these has it, so the lab opens at once and works with no connection
  const [plan, setPlan] = useState<LessonPlan | undefined>(() => (lesson.id === lessonId ? lesson.plan : undefined) ?? planById(lessonId) ?? (lessonId === chapterLessonId() ? CHAPTER_PLAN : undefined));
  const [planError, setPlanError] = useState<string | null>(null);
  const [planTry, setPlanTry] = useState(0);
  const [turn, setTurn] = useState<AgentTurn | null>(null);
  const [turnLoading, setTurnLoading] = useState(false);
  const [quiz, setQuiz] = useState(false);
  const [voice, setVoice] = useState(voiceOn());

  useEffect(() => {
    lab.open(lessonId);
    // opened from a chapter stage: go to that stage's screen when it can be shown
    const at = new URLSearchParams(location.search).get('at');
    if (!at) return;
    history.replaceState(history.state, '', location.pathname);
    const { trials: tr, prediction } = useLab.getState();
    const step = at === 'ghost' && tr.length && prediction.period_s ? 'ghost'
      : at === 'law' && tr.length >= 2 ? 'fit'
      : at === 'explain' && tr.length >= 3 ? 'explain'
      : at === 'setup' ? 'guide'
      : at === 'measure' && prediction.period_s ? 'setup' : null;
    if (step) useLab.getState().set({ step });
  }, [lessonId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (lesson.id === lessonId && lesson.plan) keepPlanById(lessonId, lesson.plan);
    if (plan) return;
    setPlanError(null);
    getLesson(lessonId).then((r) => setPlan(r.plan)).catch((e) => setPlanError(e?.message || 'No connection to the server.'));
  }, [lessonId, plan, planTry]); // eslint-disable-line react-hooks/exhaustive-deps
  // the quiz is written on the server in the background; asking now means it is ready at the end
  useEffect(() => { void getQuiz(lessonId).catch(() => {}); }, [lessonId]);

  const trials = lab.trials;
  const firstTrial = trials.find((t) => t.length_cm === TRIAL_LENGTHS[0]) ?? trials[0];
  const fit = useMemo(() => labFit(trials), [trials]);
  const state = (step: AgentStep, extra: Partial<AgentState> = {}): AgentState => ({
    step, language: lab.language, length_cm: lab.lengthCm, prediction: lab.prediction,
    trials: trials.map(({ length_cm, period_s, uncertainty_s }) => ({ length_cm, period_s, uncertainty_s })),
    fit: fit.ok ? { relation: fit.relation, slope: fit.slope, g_estimate: fit.g_estimate, error_pct: fit.error_pct, r2: fit.r2 } : undefined,
    ...extra,
  });

  /** Ask the agent for this step's words and tool call, show and speak them. */
  async function ask(step: AgentStep, extra: Partial<AgentState> = {}) {
    setTurnLoading(true); setTurn(null);
    const t = await agentTurn(lessonId, state(step, extra));
    mark(`agent ${step}`, t.model);
    setTurn(t); setTurnLoading(false);
    void speak(t.say, lab.language);
    return t;
  }

  // each step that talks asks the agent once when it opens
  const agentStep: AgentStep | null = lab.step === 'predict_direction' ? 'predict_direction' : lab.step === 'predict_period' ? 'predict_period'
    : lab.step === 'setup' ? (trials.length ? 'next_trial' : 'setup') : lab.step === 'ghost' ? 'show_ghost' : lab.step === 'fit' ? 'fit' : null;
  useEffect(() => {
    if (!plan || !agentStep) return;
    void ask(agentStep);
    return () => stopSpeaking();
  }, [plan, lab.step, lab.lengthCm, lab.language]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (patch: Parameters<typeof lab.set>[0]) => { stopSpeaking(); lab.set(patch); window.scrollTo({ top: 0 }); };
  const toggleLang = () => { const l = lab.language === 'en' ? 'ta' : 'en'; setLanguage(l); lab.set({ language: l }); };

  if (!plan && planError) return (
    <main className="page"><div className="card error" style={{ marginTop: 16 }}>
      <h2>This lesson could not be opened</h2>
      <p>{planError} It needs the server once; after that it opens without one.</p>
      <div className="row"><button className="btn" onClick={() => navigate('/')}>Back</button><button className="btn primary" onClick={() => setPlanTry((n) => n + 1)}>Try again</button></div>
    </div></main>
  );
  if (!plan) return <main className="page"><div className="card"><span className="skeleton-line" /><span className="skeleton-line w70" /></div></main>;

  return (
    <main className={`page lab step-${lab.step}`}>
      <header className="topbar">
        <button className="icon-btn" onClick={() => { stopSpeaking(); navigate(lessonId === chapterLessonId() ? `/chapter/${PENDULUM_CHAPTER}` : `/x/${lessonId}`); }} aria-label="Back"><Icon name="back" /></button>
        <span className="topbar-title">Pendulum lab</span>
        <span className="trial-dots" aria-label={`${trials.length} of 3 trials`}>{TRIAL_LENGTHS.map((l) => <span key={l} className={trials.some((t) => t.length_cm === l) ? 'done' : ''} />)}</span>
        <button className="icon-btn" onClick={() => { setVoiceOn(!voice); setVoice(!voice); }} aria-label={voice ? 'Voice off' : 'Voice on'}><Icon name={voice ? 'sound' : 'soundOff'} /></button>
        <button className="lang-btn" onClick={toggleLang} aria-label="Switch language">{lab.language === 'en' ? 'தமிழ்' : 'EN'}</button>
      </header>
      {import.meta.env.DEV && simulating() && <div className="sim-banner">SIMULATED SENSOR (dev build only)</div>}

      {agentStep && lab.step !== 'ghost' && <TutorBubble text={turn?.say ?? ''} loading={turnLoading} lang={lab.language} offline={turn?.fallback} />}

      {lab.step === 'predict_direction' && <PredictChoice turn={turn} onAnswer={(direction) => go({ prediction: { ...lab.prediction, direction }, step: 'predict_period' })} />}
      {lab.step === 'predict_period' && <PredictNumber turn={turn} onAnswer={(period_s) => go({ prediction: { ...lab.prediction, period_s }, step: lab.done.guide ? 'setup' : 'guide', lengthCm: TRIAL_LENGTHS[0] })} />}
      {lab.step === 'guide' && <SetupGuide language={lab.language} lengthCm={lab.lengthCm} onLength={(l) => lab.set({ lengthCm: l })} onClose={() => go({ step: 'setup' })} onDone={() => { lab.mark('guide'); go({ step: 'setup' }); }} />}
      {lab.step === 'setup' && <Setup lengthCm={lab.lengthCm} trialNo={trials.length + 1} onLength={(l) => lab.set({ lengthCm: l })} onStart={() => go({ step: 'measuring' })} onGuide={() => go({ step: 'guide' })} />}
      {lab.step === 'measuring' && (
        <Measure lengthCm={lab.lengthCm} language={lab.language}
          onPrefetch={() => { const n = nextLength([...trials, { length_cm: lab.lengthCm, period_s: 1, uncertainty_s: 0 }]); if (n) prefetchTurn(lessonId, state('next_trial', { length_cm: n })); }}
          onDone={(m) => {
            if (m.ok) {
              const t: TrialRecord = { length_cm: lab.lengthCm, period_s: m.period_s, uncertainty_s: m.uncertainty_s, swings: m.swings, amplitude_deg: m.amplitude_deg, source: m.source, warning: m.warning, simulated: m.simulated, at: new Date().toISOString() };
              lab.addTrial(t);
              go({ step: 'result' });
            }
          }}
          onCancel={() => go({ step: 'setup' })} />
      )}
      {lab.step === 'result' && <Result trials={trials} last={trials.find((t) => t.length_cm === lab.lengthCm)} prediction={lab.prediction} onGhost={() => go({ step: 'ghost' })}
        onNext={(l) => go({ step: 'setup', lengthCm: l })} onFit={() => go({ step: 'fit' })} onAgain={() => go({ step: 'setup' })} />}
      {lab.step === 'ghost' && firstTrial && (
        <Ghost trial={firstTrial} predicted={lab.prediction.period_s} turn={turn}
          onNext={() => { lab.mark('ghost'); const n = nextLength(trials); go(n ? { step: 'setup', lengthCm: n } : { step: 'fit' }); }} />
      )}
      {lab.step === 'fit' && (
        <section className="card">
          <span className="eyebrow">The law, from your own measurements</span>
          <FitChart trials={trials} slope={fit.ok ? fit.slope : undefined} light />
          {fit.ok ? (
            <div className="fit-numbers">
              <div><b>{fit.relation}</b><span className="small muted">a straight line through the origin, r² = {fit.r2.toFixed(3)}</span></div>
              <div className="big-number">g = {f2(fit.g_estimate)} m/s²</div>
              <p className="small">From the slope k: g = 4π² / k² = 4π² / {f3(fit.slope)}² · {fit.error_pct.toFixed(1)}% from {G_REF} m/s²</p>
              <p className="small muted">T doubles when L is four times longer: T ∝ √L, so T = 2π√(L/g).</p>
            </div>
          ) : <p className="warn">{fit.reason}</p>}
          <div className="sticky-actions">
            {nextLength(trials) && <button className="btn" onClick={() => go({ step: 'setup', lengthCm: nextLength(trials)! })}>Add a trial</button>}
            <button className="btn primary big" disabled={!fit.ok} onClick={() => { lab.mark('explain'); go({ step: 'explain' }); }}>Why? Explain it</button>
          </div>
        </section>
      )}
      {(lab.step === 'explain' || lab.step === 'done') && (
        <>
          <ExplainCard lessonId={lessonId} title="What your experiment shows" verdict={verdict(lab.prediction, trials)}
            fallback={(l) => labExplanation(l, { direction: lab.prediction.direction, guess: lab.prediction.period_s, trials, fit: fit.ok ? { ok: true, g_estimate: fit.g_estimate } : { ok: false } })}
            prediction={`A longer string swings: ${lab.prediction.direction ?? 'no guess'}; guessed period of a ${PREDICTION_LENGTH} cm pendulum: ${lab.prediction.period_s ?? 'no guess'} s`}
            result={`${trials.map((t) => `L = ${t.length_cm} cm: T = ${f3(t.period_s)} ± ${f3(t.uncertainty_s)} s`).join('; ')}${fit.ok ? `; fit ${fit.relation}, g = ${f2(fit.g_estimate)} m/s² (${fit.error_pct.toFixed(1)}% from 9.8)` : ''}`} />
          <div className="sticky-actions">
            <button className="btn big" onClick={() => setQuiz(true)}><Icon name="question" /> Quiz</button>
            <button className="btn primary big" onClick={() => { lab.set({ step: 'done' }); navigate(`/x/${lessonId}/record`); }}><Icon name="doc" /> Lab record</button>
          </div>
          {quiz && <QuizSheet lessonId={lessonId} onClose={() => setQuiz(false)} onDone={() => lab.mark('quiz')} />}
        </>
      )}
      {lab.step !== 'predict_direction' && lab.step !== 'measuring' && (
        <button className="link restart" onClick={() => { if (confirm('Start the experiment again? Your trials will be cleared.')) lab.restart(); }}>Start again</button>
      )}
    </main>
  );
}

/** Whether the predictions were right, decided here from the numbers (the model explains it, it does not judge it). */
function verdict(prediction: { direction?: string; period_s?: number }, trials: TrialRecord[]): string {
  const parts: string[] = [];
  if (prediction.direction) {
    const said = /slow|மெது/i.test(prediction.direction) ? 'slower' : /fast|வேக/i.test(prediction.direction) ? 'faster' : 'the same';
    parts.push(said === 'slower' ? 'The direction prediction was RIGHT: a longer string swings slower.' : `The direction prediction was WRONG: the student said ${said}, but a longer string swings slower.`);
  }
  const t30 = trials.find((t) => t.length_cm === PREDICTION_LENGTH);
  if (prediction.period_s && t30) {
    const off = ((prediction.period_s - t30.period_s) / t30.period_s) * 100;
    parts.push(Math.abs(off) <= 10 ? `The period guess (${prediction.period_s} s) was CLOSE: within ${Math.abs(off).toFixed(0)}% of the measured ${f2(t30.period_s)} s.`
      : `The period guess (${prediction.period_s} s) was ${off > 0 ? 'TOO HIGH' : 'TOO LOW'} by ${Math.abs(off).toFixed(0)}% (measured ${f2(t30.period_s)} s).`);
  }
  return parts.join(' ');
}

function PredictChoice({ turn, onAnswer }: { turn: AgentTurn | null; onAnswer: (a: string) => void }) {
  const opts: string[] = Array.isArray(turn?.args.options) && turn!.args.options.length >= 2 ? turn!.args.options.slice(0, 4) : [];
  return (
    <section className="card predict">
      <h2>{turn?.args.question ?? <span className="skeleton-line" />}</h2>
      <div className="choices">
        {opts.length ? opts.map((o) => <button key={o} className="btn choice" onClick={() => onAnswer(o)}>{o}</button>) : [0, 1, 2].map((i) => <span key={i} className="skeleton-block choice-skel" />)}
      </div>
    </section>
  );
}

function PredictNumber({ turn, onAnswer }: { turn: AgentTurn | null; onAnswer: (v: number) => void }) {
  const [v, setV] = useState('');
  const n = Number(v.replace(',', '.'));
  const valid = Number.isFinite(n) && n > 0.05 && n < 20;
  const bump = (d: number) => setV((x) => String(Math.max(0.1, Math.round(((Number(x) || 1) + d) * 10) / 10)));
  return (
    <section className="card predict">
      <h2>{turn?.args.question ?? <span className="skeleton-line" />}</h2>
      <div className="number-row">
        <button className="btn" onClick={() => bump(-0.1)} aria-label="Less">−</button>
        <input className="field big-input" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="1.0" aria-label="Your guess in seconds" />
        <span className="unit">{turn?.args.unit || 's'}</span>
        <button className="btn" onClick={() => bump(0.1)} aria-label="More">+</button>
      </div>
      <button className="btn primary big" disabled={!valid} onClick={() => onAnswer(Math.round(n * 100) / 100)}>Lock in my guess</button>
    </section>
  );
}

function Setup({ lengthCm, trialNo, onLength, onStart, onGuide }: { lengthCm: number; trialNo: number; onLength: (l: number) => void; onStart: () => void; onGuide: () => void }) {
  const [v, setV] = useState(String(lengthCm));
  useEffect(() => setV(String(lengthCm)), [lengthCm]);
  const n = Number(v);
  const valid = Number.isFinite(n) && n >= 5 && n <= 300;
  return (
    <section className="card">
      <span className="eyebrow">Trial {trialNo} of 3</span>
      <h2>String length L</h2>
      <p className="small muted">From the knot at the top to the middle of the phone.</p>
      <div className="number-row">
        <button className="btn" onClick={() => { const x = Math.max(5, (Number(v) || 30) - 5); setV(String(x)); onLength(x); }} aria-label="Shorter">−5</button>
        <input className="field big-input" inputMode="numeric" value={v} onChange={(e) => { setV(e.target.value); const x = Number(e.target.value); if (x >= 5 && x <= 300) onLength(x); }} aria-label="Length in centimetres" />
        <span className="unit">cm</span>
        <button className="btn" onClick={() => { const x = Math.min(300, (Number(v) || 30) + 5); setV(String(x)); onLength(x); }} aria-label="Longer">+5</button>
      </div>
      <p className="small">The formula predicts T = 2π√(L/g) = <b>{valid ? f2(formulaPeriod(n)) : '…'} s</b> for this length. Let us see what your phone measures.</p>
      <button className="link" onClick={onGuide}><Icon name="eye" size={18} /> Show me the set-up in AR</button>
      <div className="sticky-actions">
        <button className="btn primary big" disabled={!valid} onClick={onStart}><Icon name="play" /> Start: hang me up</button>
      </div>
    </section>
  );
}

const ARM_WORDS: Record<ArmState, { en: string; ta: string; title: string }> = {
  hang: { title: 'Hang me up', en: 'Hang me up, and let go of the string. I am listening.', ta: 'என்னைத் தொங்கவிட்டு, நூலை விடுங்கள். நான் கவனிக்கிறேன்.' },
  still: { title: 'Now pull and let go', en: 'I am still. Now pull me a hand width to the side, and let go.', ta: 'நான் அசையாமல் இருக்கிறேன். இப்போது ஒரு கை அகலம் இழுத்து விடுங்கள்.' },
  swinging: { title: 'Swinging!', en: 'Swinging! Measuring now. Keep your hands away.', ta: 'ஆடுகிறது! அளவிடுகிறேன். கைகளை விலக்கி வையுங்கள்.' },
  slow: { title: 'Still waiting', en: 'I cannot feel myself hanging still yet. Steady the string, or tap Start now.', ta: 'நான் இன்னும் அசையாமல் இல்லை. நூலை நிலைப்படுத்துங்கள், அல்லது இப்போது தொடங்கு என்பதைத் தட்டுங்கள்.' },
};

function Measure({ lengthCm, language, onDone, onCancel, onPrefetch }: { lengthCm: number; language: 'en' | 'ta'; onDone: (m: MotionMeasurement) => void; onCancel: () => void; onPrefetch: () => void }) {
  const feed = useMemo(() => createFeed(), []);
  const [phase, setPhase] = useState<'arming' | 'countdown' | 'recording' | 'failed'>('arming');
  const [arm, setArm] = useState<ArmState>('hang');
  const [left, setLeft] = useState(RECORD_S);
  const [failure, setFailure] = useState<MotionMeasurement | null>(null);
  const [run, setRun] = useState(0);
  const abort = useRef<AbortController | null>(null);
  const skipArm = useRef<(() => void) | null>(null);
  useEffect(() => {
    const ac = new AbortController(); abort.current = ac;
    let cancelled = false;
    feed.reset(); setFailure(null); setPhase('arming'); setArm('hang');
    (async () => {
      // hands-free: wait until the phone hangs still and is let go (or the student taps Start now)
      // "Start now" must win over the listener it stops: the flag is set before the listener is aborted (aborting it
      // resolves armMotion with 'cancelled' at once, which used to be read as a cancel and did nothing)
      const armAc = new AbortController();
      ac.signal.addEventListener('abort', () => armAc.abort());
      let skippedNow = false;
      const mine = () => { skippedNow = true; resolveSkip('skip'); armAc.abort(); };
      let resolveSkip: (v: 'skip') => void = () => {};
      const skipped = new Promise<'skip'>((r) => { resolveSkip = r; });
      skipArm.current = mine;
      const raced = await Promise.race([armMotion({
        signal: armAc.signal,
        onState: (st) => { setArm(st); const w = ARM_WORDS[st]; void speak(language === 'ta' ? w.ta : w.en, language); if (st === 'still') { beep(660, 120); warn(); } if (st === 'swinging') beep(990, 200); },
        onSample: (e) => { const r = e.rotationRate; if (r && r.alpha != null) feed.push({ t: performance.now(), rot: { alpha: r.alpha ?? 0, beta: r.beta ?? 0, gamma: r.gamma ?? 0 }, acc: null }); },
      }), skipped]);
      const armed = skippedNow ? 'skip' : raced;
      // only clear the button's handler if it is still this run's (React may have started a newer run meanwhile)
      if (skipArm.current === mine) skipArm.current = null;
      if (cancelled || ac.signal.aborted) return;
      if (armed === 'cancelled') return;
      if (armed === 'no-sensor') { setFailure({ ok: false, reason: 'no-sensor', message: 'No motion data arrived. Check that motion sensors are allowed for this app, then try again.', samples: 0 }); setPhase('failed'); return; }
      if (armed === 'skip') {
        // started by hand: the phone is probably still in the student's hand, so give them time to hang it and let go
        setPhase('countdown');
        void speak(language === 'ta' ? 'என்னைத் தொங்கவிட்டு, ஒரு கை அகலம் இழுத்து விடுங்கள்.' : 'Hang me up, pull me a hand width, and let go.', language);
        for (let k = COUNTDOWN_S; k > 0; k--) { if (cancelled || ac.signal.aborted) return; setLeft(k); beep(660, 90); await new Promise((r) => setTimeout(r, 1000)); }
        if (cancelled || ac.signal.aborted) return;
        beep(990, 200);
      }
      setPhase('recording'); setLeft(RECORD_S);
      onPrefetch();
      const t0 = performance.now();
      const tick = setInterval(() => setLeft(Math.max(0, Math.ceil(RECORD_S - (performance.now() - t0) / 1000))), 250);
      mark('measure start');
      const m = await recordMotion({ durationMs: RECORD_S * 1000, lengthCm, signal: ac.signal, onSample: (x) => feed.push(x) });
      clearInterval(tick);
      mark('measure done', m.ok ? `${m.period_s.toFixed(3)} s` : m.reason);
      if (cancelled || (!m.ok && m.reason === 'cancelled')) return;
      beep(990, 120); setTimeout(() => beep(1320, 180), 150);
      if (m.ok) { success(); feed.marks(m.trace.crossings_ms); void speak(language === 'ta' ? `அளவிட்டு விட்டேன். ஒரு ஆட்டத்திற்கு ${m.period_s.toFixed(2)} வினாடிகள்.` : `Done. One swing takes ${m.period_s.toFixed(2)} seconds.`, language); setTimeout(() => onDone(m), 900); }
      else { warn(); setFailure(m); setPhase('failed'); void speak(m.message, 'en'); }
    })();
    return () => { cancelled = true; ac.abort(); };
  }, [run]); // eslint-disable-line react-hooks/exhaustive-deps
  const w = ARM_WORDS[arm];
  return (
    <section className="card measure">
      {phase === 'arming' && (
        <div className={`arm arm-${arm}`}>
          <div className="arm-orb"><span /></div>
          <h2>{w.title}</h2>
          <p lang={language}>{language === 'ta' ? w.ta : w.en}</p>
          <p className="small muted">String: {lengthCm} cm · the phone talks to you while it hangs</p>
        </div>
      )}
      {phase === 'countdown' && <div className="arm"><div className="big-number countdown-num">{left}</div><h2>Hang it and let go</h2><p>Pull it a hand width to the side. Recording starts after the beeps.</p></div>}
      {phase === 'recording' && <div className="recording"><span className="rec-dot" /> Measuring… {left} s <span className="small muted">keep your hands away</span></div>}
      <LiveGraph feed={feed} />
      {phase === 'failed' && failure && !failure.ok && (
        <div className="measure-fail" role="alert">
          <h2>{failure.reason === 'permission-denied' ? 'Motion sensor not allowed' : failure.reason === 'no-sensor' ? 'No motion sensor data' : 'Let us try that again'}</h2>
          <p>{failure.message}</p>
          <div className="row"><button className="btn" onClick={onCancel}>Change length</button><button className="btn primary" onClick={() => setRun((r) => r + 1)}><Icon name="replay" /> Try again</button></div>
        </div>
      )}
      {phase === 'arming' && <div className="row"><button className="btn" onClick={() => { abort.current?.abort(); onCancel(); }}>Cancel</button><button className="btn primary" onClick={() => skipArm.current?.()}><Icon name="play" /> Start now</button></div>}
      {(phase === 'recording' || phase === 'countdown') && <button className="btn wide" onClick={() => { abort.current?.abort(); onCancel(); }}>Stop</button>}
    </section>
  );
}

function Result({ trials, last, prediction, onGhost, onNext, onFit, onAgain }: { trials: TrialRecord[]; last?: TrialRecord; prediction: { period_s?: number }; onGhost: () => void; onNext: (l: number) => void; onFit: () => void; onAgain: () => void }) {
  if (!last) return null;
  const formula = formulaPeriod(last.length_cm);
  const first = trials.length === 1;
  const next = nextLength(trials);
  const guess = prediction.period_s ? prediction.period_s * Math.sqrt(last.length_cm / PREDICTION_LENGTH) : undefined;
  return (
    <section className="card result">
      <span className="eyebrow">Trial {trials.length} · L = {last.length_cm} cm</span>
      <div className="big-number">T = {f2(last.period_s)} s <span className="pm">± {f3(last.uncertainty_s)}</span></div>
      <table className="mini">
        <tbody>
          <tr><td>Measured (your phone)</td><td>{f3(last.period_s)} s</td></tr>
          <tr><td>Formula 2π√(L/g)</td><td>{f3(formula)} s</td></tr>
          {first && guess !== undefined && <tr><td>Your guess</td><td>{f2(guess)} s</td></tr>}
          <tr><td>g from this trial</td><td>{f2(gFromTrial(last))} m/s²</td></tr>
          <tr><td>Swings counted</td><td>{last.swings} ({last.source})</td></tr>
        </tbody>
      </table>
      {last.warning === 'too-wide' && <p className="warn small">That swing was wide (about {Math.round(last.amplitude_deg)}°). Wide swings are a little slower; for the best result, swing less than 15°.</p>}
      {last.simulated && <p className="warn small">This was the dev build's simulated sensor, not a real measurement.</p>}
      <div className="sticky-actions">
        <button className="btn" onClick={onAgain}><Icon name="replay" /> Again</button>
        {first ? <button className="btn primary big" onClick={onGhost}><Icon name="eye" /> See the Prediction Ghost</button>
          : next ? <button className="btn primary big" onClick={() => onNext(next)}>Next trial: {next} cm</button>
          : <button className="btn primary big" onClick={onFit}><Icon name="graph" /> Find the law</button>}
      </div>
    </section>
  );
}

const MASSES = [{ kg: 0.05, label: 'Light', sub: '50 g' }, { kg: 0.2, label: 'Phone', sub: '200 g' }, { kg: 1, label: 'Heavy', sub: '1 kg' }];

function Ghost({ trial, predicted, turn, onNext }: { trial: TrialRecord; predicted?: number; turn: AgentTurn | null; onNext: () => void }) {
  const [arrows, setArrows] = useState(true);
  const [ar, setAr] = useState<import('../ar/overlay').OverlayAr | null>(null);
  const [st, setSt] = useState<import('../ar/overlay').PlayState | null>(null);
  const [len, setLen] = useState(trial.length_cm);
  const [mass, setMass] = useState(0.2);
  const [touched, setTouched] = useState(false);
  const [locked, setLocked] = useState(false);
  const [hand, setHand] = useState<'loading' | 'ready' | 'seen' | 'pinch' | 'off' | 'unavailable'>('loading');
  // hand control starts as soon as the camera is on
  useEffect(() => {
    if (!ar) return;
    let off = false;
    ar.onHand = (h) => { if (!off) setHand(!h.present ? 'ready' : h.pinch ? 'pinch' : 'seen'); };
    void ar.enableHands(true).then((ok) => { if (!off) setHand(ok ? 'ready' : 'unavailable'); });
    return () => { off = true; };
  }, [ar]);
  useEffect(() => { if (hand === 'pinch') setTouched(true); }, [hand]);
  const HAND_WORDS: Record<typeof hand, string> = {
    loading: 'Getting hand control ready…', ready: 'Reach in with your hand: pinch a ball to grab it', seen: 'I see your hand! Pinch a ball (thumb + finger)',
    pinch: 'Holding! Move, then open your fingers to let go', off: 'Hand control off', unavailable: 'Hand control is not available on this phone: drag with your finger',
  };
  // the guess was for a 30 cm pendulum: scaled by √L to the measured length (the same when the trial is 30 cm)
  const ghostT = predicted ? predicted * Math.sqrt(trial.length_cm / PREDICTION_LENGTH) : undefined;
  const data = useMemo(() => ({ length_cm: trial.length_cm, measured_period_s: trial.period_s, predicted_period_s: ghostT, amplitude_deg: 15 }), [trial.length_cm, trial.period_s, ghostT]);
  useEffect(() => { if (st?.dragging) setTouched(true); }, [st?.dragging]);
  const apart = st && st.ghostPeriod ? (st.apart > 0.35 ? 'Out of step!' : st.apart > 0.12 ? 'Drifting apart…' : 'Together') : null;
  return (
    <section className="ghost-view">
      <ArStage data={data} kinds={arrows ? ['ghost', 'arrows'] : ['ghost']} onReady={setAr} onState={setSt} />
      <div className="ghost-top">
        {!touched && <TutorBubble text={turn?.say ?? ''} loading={!turn} />}
        <div className="ghost-legend">
          <span className="real-dot" /> Measured {f2(st?.realPeriod ?? trial.period_s)} s
          {ghostT && <><span className="ghost-dot" /> Your guess {f2(st?.ghostPeriod ?? ghostT)} s</>}
        </div>
        {apart && <p className="small ghost-note">{apart} · {st!.swings} {st!.swings === 1 ? 'swing' : 'swings'}</p>}
        <div className={`hand-status ${hand}`}><Icon name="hand" size={18} /> {HAND_WORDS[hand]}</div>
      </div>
      {!touched && hand !== 'seen' && hand !== 'pinch' && <div className="play-hint"><span>☝ Or drag the orange ball with your finger</span></div>}
      <div className="play-panel">
        <div className="play-readout"><span>{Math.round(Math.abs(st?.angleDeg ?? 0))}°</span><span>T {f2(st?.realPeriod ?? trial.period_s)} s</span>
        <button className={`ar-tool mini-tool ${locked ? 'on' : ''}`} onClick={() => { tap(); const v = !locked; setLocked(v); ar?.setLocked(v); }} aria-label={locked ? 'Unlock the handle' : 'Lock the handle'}><Icon name={locked ? 'lock' : 'unlock'} /><small>{locked ? 'Locked' : 'Lock'}</small></button>
        <button className={`ar-tool mini-tool ${hand !== 'off' && hand !== 'unavailable' ? 'on' : ''}`} disabled={hand === 'unavailable' || hand === 'loading'} onClick={() => { tap(); const on = hand === 'off'; void ar?.enableHands(on); setHand(on ? 'ready' : 'off'); }} aria-label="Hand control"><Icon name="hand" /><small>Hand</small></button>
        </div>
        <label>String length: {len} cm
          <input type="range" min={10} max={100} step={5} value={len} onChange={(e) => { const v = Number(e.target.value); setLen(v); ar?.setLength(v); }} />
        </label>
        <div className="mass-picks" role="group" aria-label="Weight of the bob">
          {MASSES.map((m) => <button key={m.kg} className={mass === m.kg ? 'on' : ''} onClick={() => { tap(); setMass(m.kg); ar?.setMass(m.kg); }}>{m.label}<br /><small>{m.sub}</small></button>)}
        </div>
        {mass !== 0.2 && <p className="small" style={{ margin: '8px 0 0' }}>Heavier or lighter, the period stays {f2(st?.realPeriod ?? trial.period_s)} s: gravity pulls a heavy bob harder, but it is also harder to move.</p>}
      </div>
      <div className="sticky-actions">
        <button className="btn" onClick={() => { tap(); ar?.release(15); setTouched(true); }}>Let go 15°</button>
        <button className="btn" onClick={() => setArrows(!arrows)}>{arrows ? 'Arrows off' : 'Arrows'}</button>
        <button className="btn primary" onClick={onNext}>Next</button>
      </div>
    </section>
  );
}
