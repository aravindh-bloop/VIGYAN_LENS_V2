// The lab record: a CBSE-style practical record written from the student's own trials (aim, apparatus, theory,
// observation table, graph, calculation of g, result, precautions and sources of error). Every number is the
// phone's measurement; the fixed text is the standard practical's. It can be shared as text or printed (Save as PDF).
import { useEffect, useState } from 'react';
import { Share } from '@capacitor/share';
import { useLab, labFit, PREDICTION_LENGTH } from '../lib/lab';
import { getLesson } from '../lib/api';
import { isNative } from '../lib/native';
import { navigate } from '../lib/nav';
import { G_REF, formulaPeriod } from '../physics/fit';
import { FitChart } from '../components/FitChart';
import { Icon } from '../components/Icon';
import { chapterLessonId } from '../lib/chapter';
import { PENDULUM_CHAPTER } from '../lib/catalog';

const f2 = (x: number) => x.toFixed(2), f3 = (x: number) => x.toFixed(3);

export function RecordView({ lessonId }: { lessonId: string }) {
  const lab = useLab();
  const [chapter, setChapter] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => { lab.open(lessonId); useLab.getState().mark('record'); getLesson(lessonId).then((r) => setChapter(r.plan.chapter)).catch(() => {}); }, [lessonId]); // eslint-disable-line react-hooks/exhaustive-deps
  const trials = lab.trials;
  const fit = labFit(trials);
  const date = new Date(lab.startedAt || Date.now()).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const anySim = trials.some((t) => t.simulated);

  const text = [
    'PRACTICAL RECORD: SIMPLE PENDULUM',
    `Date: ${date}${chapter ? ` · ${chapter}` : ''}`,
    'Aim: To study how the time period of a simple pendulum depends on its length, and to find g.',
    'Observations:',
    ...trials.map((t, i) => `${i + 1}. L = ${t.length_cm} cm, √L = ${f3(Math.sqrt(t.length_cm / 100))} √m, T = ${f3(t.period_s)} ± ${f3(t.uncertainty_s)} s, T² = ${f3(t.period_s ** 2)} s²`),
    fit.ok ? `Graph: T against √L is a straight line through the origin, ${fit.relation} (r² = ${fit.r2.toFixed(3)}).` : '',
    fit.ok ? `Calculation: g = 4π²/k² = 4 × 9.870 / ${f3(fit.slope)}² = ${f2(fit.g_estimate)} m/s².` : '',
    fit.ok ? `Result: T ∝ √L. g = ${f2(fit.g_estimate)} m/s² (${fit.error_pct.toFixed(1)}% from ${G_REF} m/s²).` : '',
    'Measured with VIGYAN LENS (phone motion sensor).',
  ].filter(Boolean).join('\n');

  async function share() {
    setNote('');
    try {
      if (isNative) await Share.share({ title: 'Pendulum practical record', text, dialogTitle: 'Share the lab record' });
      else if (navigator.share) await navigator.share({ title: 'Pendulum practical record', text });
      else { await navigator.clipboard.writeText(text); setNote('Copied. Paste it anywhere.'); }
    } catch { /* closed */ }
  }

  return (
    <main className="page record-page">
      <header className="topbar noprint">
        <button className="icon-btn" onClick={() => navigate(lessonId === chapterLessonId() ? `/chapter/${PENDULUM_CHAPTER}` : `/x/${lessonId}/lab`)} aria-label="Back"><Icon name="back" /></button>
        <span className="topbar-title">Lab record</span>
      </header>
      <article className="record">
        <header>
          <span className="eyebrow">Practical record · Physics</span>
          <h1>Simple Pendulum</h1>
          <p className="small">Date: {date}{chapter ? ` · ${chapter}` : ''}</p>
        </header>
        {anySim && <p className="warn small">Contains simulated sensor data (dev build). Not a real measurement.</p>}
        <h2>Aim</h2>
        <p>To study how the time period of a simple pendulum depends on its length, and to find the acceleration due to gravity, g.</p>
        <h2>Apparatus</h2>
        <p>A smartphone with a motion sensor (used as the bob), a strong string, a rigid support, a measuring tape, and the VIGYAN LENS app.</p>
        <h2>Theory</h2>
        <p>For small swings (less than 15°), the time period is T = 2π√(L/g). So T is proportional to √L, and a graph of T against √L is a straight line through the origin with slope k = 2π/√g, which gives g = 4π²/k².</p>
        <h2>Procedure</h2>
        <ol>
          <li>Tie the phone to the string and hang it from the support. Measure L from the support to the middle of the phone.</li>
          <li>Pull it a little to one side (less than 15°) and release it without pushing.</li>
          <li>Record for 12 s; the app counts the swings from the motion sensor and gives T with its uncertainty.</li>
          <li>Repeat for three different lengths.</li>
        </ol>
        <h2>Observations</h2>
        {trials.length ? (
          <table className="obs">
            <thead><tr><th>No.</th><th>L (cm)</th><th>√L (√m)</th><th>Swings</th><th>T (s)</th><th>T² (s²)</th></tr></thead>
            <tbody>{trials.map((t, i) => <tr key={t.length_cm}><td>{i + 1}</td><td>{t.length_cm}</td><td>{f3(Math.sqrt(t.length_cm / 100))}</td><td>{t.swings}</td><td>{f3(t.period_s)} ± {f3(t.uncertainty_s)}</td><td>{f3(t.period_s ** 2)}</td></tr>)}</tbody>
          </table>
        ) : <p className="warn">No trials yet. Measure the pendulum first.</p>}
        {lab.prediction.period_s && <p className="small">Prediction before the experiment: a longer string swings <b>{lab.prediction.direction ?? '?'}</b>; period of a {PREDICTION_LENGTH} cm pendulum ≈ <b>{lab.prediction.period_s} s</b> (formula: {f2(formulaPeriod(PREDICTION_LENGTH))} s).</p>}
        <h2>Graph</h2>
        <div className="record-chart"><FitChart trials={trials} slope={fit.ok ? fit.slope : undefined} light /></div>
        <h2>Calculation</h2>
        {fit.ok ? (
          <p>Slope of the T–√L line: k = {f3(fit.slope)} s/√m (r² = {fit.r2.toFixed(3)}).<br />g = 4π² / k² = 39.48 / {f3(fit.slope * fit.slope)} = <b>{f2(fit.g_estimate)} m/s²</b>.<br />Percentage error = |{f2(fit.g_estimate)} − {G_REF}| / {G_REF} × 100 = <b>{fit.error_pct.toFixed(1)}%</b>.</p>
        ) : <p className="warn">{fit.reason}</p>}
        <h2>Result</h2>
        {fit.ok ? <p>The time period of a simple pendulum is proportional to the square root of its length (T ∝ √L). The value of g found is <b>{f2(fit.g_estimate)} m/s²</b>, within {fit.error_pct.toFixed(1)}% of {G_REF} m/s².</p> : <p>—</p>}
        <h2>Precautions and sources of error</h2>
        <ul>
          <li>The swing must be small (less than 15°); wider swings are slower than 2π√(L/g).</li>
          <li>L is measured to the middle of the phone, but the phone is not a point mass, so the effective length is uncertain by about a centimetre.</li>
          <li>The phone can twist or swing in an ellipse instead of one plane; the app rejects swings that are too uneven.</li>
          <li>The string stretches a little and the support may move; air resistance slowly reduces the swing.</li>
          <li>The motion sensor's timing is good to about 1/50 s per swing; counting many swings reduces this error.</li>
        </ul>
      </article>
      <div className="sticky-actions noprint">
        <button className="btn" onClick={() => window.print()}><Icon name="download" /> PDF</button>
        <button className="btn primary big" onClick={share}><Icon name="send" /> Share</button>
      </div>
      {note && <p className="small noprint" role="status">{note}</p>}
    </main>
  );
}
