// The lab record: a practical record written from the student's own tests (aim, apparatus, theory, procedure, observations,
// result, precautions). Every number is from the student's run or labelled as the model's. Shared as text.
import { useEffect, useState } from 'react';
import { Share } from '@capacitor/share';
import { Icon } from '../components/Icon';
import { isNative } from '../lib/native';
import { navigate } from '../lib/nav';
import { getLanguage, type Lang } from '../lib/prefs';
import { EQ_CLEAR, EQ_FORM, EQ_SODA, show } from './chem';
import { LIME_CHAPTER, PREDICT } from './content';
import { secondsTo, fresh } from './reaction';
import { useLime } from './store';
import './lime.css';

export function LimeRecordView() {
  const lime = useLime(), lang: Lang = getLanguage(), [note, setNote] = useState('');
  useEffect(() => { lime.open(); lime.mark('record'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const t = lime.tests, date = new Date(lime.startedAt || Date.now()).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const en = lang === 'en', f1 = (x?: number) => (x === undefined ? 'not recorded' : `${x.toFixed(1)} s`);
  const obs = [
    t.breath ? `1. Your breath: ${t.breath.breaths ?? '?'} breaths, ${f1(t.breath.blowSeconds)} of blowing; milky after ${f1(t.breath.secondsToMilky)}, clear again after ${f1(t.breath.secondsToClear)}${t.breath.simulated ? ' (demo breath, not real)' : ''}.` : '1. Your breath: not recorded.',
    `2. Vinegar + baking soda: ${t.generated ? 'turned milky (virtual lab)' : 'not recorded'}.`,
    `3. Plain air: the model says about ${secondsTo(fresh(), 'air', 1).toFixed(0)} s to turn milky, about 100 times slower than blowing (model value, not measured).`,
  ];
  const first = PREDICT[0]!, second = PREDICT[1]!;
  const text = [
    'PRACTICAL RECORD: LIME WATER AND CARBON DIOXIDE', `Date: ${date}`, 'Aim: To show that exhaled air contains carbon dioxide, using lime water, and to see what happens with more carbon dioxide.',
    'Theory:', `  ${show(EQ_FORM)}`, `  ${show(EQ_CLEAR)}`, `  ${show(EQ_SODA)}`,
    'Prediction: ' + (lime.prediction.first !== undefined ? `${first.options[lime.prediction.first]!.en}; ` : 'none; ') + (lime.prediction.second !== undefined ? second.options[lime.prediction.second]!.en : 'none'),
    'Observations:', ...obs, 'Result: Lime water turns milky with carbon dioxide (calcium carbonate) and clears with more (calcium hydrogencarbonate). Exhaled air has far more CO2 than plain air.',
    'Done in the VIGYAN LENS virtual lab (no chemicals; the breath is real, the chemistry is a scaled model).',
  ].join('\n');
  async function share() { setNote(''); try { if (isNative) await Share.share({ title: 'Lime water practical record', text, dialogTitle: 'Share the lab record' }); else if (navigator.share) await navigator.share({ title: 'Lime water practical record', text }); else { await navigator.clipboard.writeText(text); setNote(en ? 'Copied. Paste it anywhere.' : 'நகலெடுக்கப்பட்டது.'); } } catch { /* closed */ } }
  return (
    <main className="page record-page">
      <header className="topbar noprint"><button className="icon-btn" onClick={() => navigate(`/chapter/${LIME_CHAPTER}`)} aria-label="Back"><Icon name="back" /></button><span className="topbar-title">{en ? 'Lab record' : 'ஆய்வகப் பதிவு'}</span></header>
      <article className="record">
        <header><span className="eyebrow">Practical record · Chemistry</span><h1>Lime water and carbon dioxide</h1><p className="small">Date: {date}</p></header>
        <p className="warn small">Virtual lab simulation: no chemicals were used. The breath is real; the chemistry is a scaled model.</p>
        <h2>Aim</h2><p>To show that exhaled air contains carbon dioxide using lime water, and to see what happens when more carbon dioxide is added.</p>
        <h2>Apparatus (virtual)</h2><p>Beaker, glass rod, spatula, calcium hydroxide powder, filter paper and funnel, conical flask, test tubes and rack, straw, vinegar, baking soda. A smartphone microphone senses the breath; the camera and your hands move the virtual glassware.</p>
        <h2>Theory</h2>{[EQ_FORM, EQ_CLEAR, EQ_SODA].map((e) => <p key={e.id}><b>{show(e)}</b></p>)}
        <h2>Procedure</h2><ol><li>Stir calcium hydroxide into water, filter it: the clear liquid is lime water.</li><li>Put some in a test tube in the rack; fix a straw into it.</li><li>Blow gently through the straw; watch the lime water turn milky, then keep going until it clears.</li><li>Control: make carbon dioxide from vinegar and baking soda and lead it into a second tube; leave a third tube in plain air.</li></ol>
        <h2>Observations</h2><ol>{obs.map((o, i) => <li key={i}>{o.replace(/^\d\. /, '')}</li>)}</ol>
        <h2>Result</h2><p>Lime water turns milky with carbon dioxide because insoluble calcium carbonate forms; with more carbon dioxide it dissolves as calcium hydrogencarbonate. Exhaled air has about 4% carbon dioxide, plain air about 0.04%.</p>
        <h2>Precautions</h2><ul><li>Blow gently; never suck lime water through a straw.</li><li>Keep the microphone clear and the room quiet during calibration.</li></ul>
      </article>
      <div className="sticky-actions noprint"><button className="btn" onClick={() => window.print()}><Icon name="doc" /> {en ? 'Print / PDF' : 'அச்சிடு / PDF'}</button><button className="btn primary big" onClick={share}><Icon name="send" /> {en ? 'Share' : 'பகிர்'}</button></div>
      {note && <p className="small" role="status" style={{ textAlign: 'center' }}>{note}</p>}
    </main>
  );
}
