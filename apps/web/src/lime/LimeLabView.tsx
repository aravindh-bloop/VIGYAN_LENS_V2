// The lab, step by step, built like the pendulum's: predict (two questions) → the AR steps → the explanation. The AR steps
// share one live camera view (LimeAr); the questions and the explanation are ordinary cartoon cards.
import { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { QuizSheet } from '../components/QuizSheet';
import { TutorBubble } from '../components/TutorBubble';
import { navigate } from '../lib/nav';
import { getLanguage, setLanguage, type Lang } from '../lib/prefs';
import { speak, stopSpeaking } from '../lib/speech';
import { EQ_CLEAR, EQ_FORM, EQ_RESP, EQ_SODA, isBalanced, show } from './chem';
import { EXPLAIN, LIME_CHAPTER, PREDICT, UI, limeQuiz } from './content';
import { LimeAr } from './LimeAr';
import { LimeBoundary } from './LimeBoundary';
import { secondsTo, fresh } from './reaction';
import { useLime, type LimeStep } from './store';
import type { Phase } from './world';
import './lime.css';

const AR: LimeStep[] = ['prepare', 'setup', 'blow', 'zoom', 'control'];
const ORDER: LimeStep[] = ['predict1', 'predict2', 'prepare', 'setup', 'blow', 'zoom', 'control', 'explain'];
const FROM_STAGE: Record<string, LimeStep> = { predict: 'predict1', prepare: 'prepare', setup: 'setup', blow: 'blow', zoom: 'zoom', cloud: 'blow', clear: 'blow', control: 'control', explain: 'explain' };

export function LimeLabView() { return <LimeBoundary><LimeLab /></LimeBoundary>; }

function LimeLab() {
  const lime = useLime();
  const [lang, setLang] = useState<Lang>(getLanguage());
  useEffect(() => {
    lime.open();
    const at = new URLSearchParams(location.search).get('at');
    if (at && FROM_STAGE[at]) { history.replaceState(history.state, '', location.pathname); lime.set({ step: at === 'predict' && lime.prediction.first !== undefined ? 'predict2' : FROM_STAGE[at]! }); }
    return () => stopSpeaking();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const step = lime.step, go = (s: LimeStep) => { stopSpeaking(); lime.set({ step: s }); window.scrollTo({ top: 0 }); };
  const toggleLang = () => { const l: Lang = lang === 'en' ? 'ta' : 'en'; setLanguage(l); setLang(l); lime.set({ language: l }); };
  const next = () => { const i = ORDER.indexOf(step === 'done' ? 'explain' : step); if (i >= 0 && i < ORDER.length - 1) go(ORDER[i + 1]!); };
  const back = () => { const i = ORDER.indexOf(step); if (i > 0 && !(step === 'predict1')) go(ORDER[i - 1]!); else navigate(`/chapter/${LIME_CHAPTER}`); };

  if (AR.includes(step)) return <LimeAr phase={step as Phase} lang={lang} onBack={back} onNext={next} onLang={toggleLang} />;
  return (
    <main className={`page lab step-${step}`}>
      <header className="topbar">
        <button className="icon-btn" onClick={() => { stopSpeaking(); navigate(`/chapter/${LIME_CHAPTER}`); }} aria-label="Back"><Icon name="back" /></button>
        <span className="topbar-title">{lang === 'en' ? 'Lime Water Lab' : 'சுண்ணாம்பு நீர் ஆய்வகம்'}</span>
        <button className="lang-btn" onClick={toggleLang}>{lang === 'en' ? 'தமிழ்' : 'EN'}</button>
      </header>
      {(step === 'predict1' || step === 'predict2') && <Predict n={step === 'predict1' ? 0 : 1} lang={lang} onAnswer={(i) => { if (step === 'predict1') { lime.set({ prediction: { ...lime.prediction, first: i }, step: 'predict2' }); } else { lime.set({ prediction: { ...lime.prediction, second: i }, step: 'prepare' }); } }} />}
      {(step === 'explain' || step === 'done') && <Explain lang={lang} />}
      {step !== 'predict1' && step !== 'explain' && step !== 'done' && step !== 'predict2' && <button className="btn" onClick={next}>{UI.next[lang]}</button>}
    </main>
  );
}

function Predict({ n, lang, onAnswer }: { n: number; lang: Lang; onAnswer: (i: number) => void }) {
  const q = PREDICT[n]!;
  useEffect(() => { void speak(q.question[lang], lang); return () => stopSpeaking(); }, [n, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <TutorBubble text={n === 0 ? (lang === 'en' ? 'Before we do anything: what do you think?' : 'எதையும் செய்யும் முன்: நீங்கள் என்ன நினைக்கிறீர்கள்?') : (lang === 'en' ? 'And one more guess.' : 'இன்னும் ஒரு ஊகம்.')} lang={lang} />
      <section className="card predict"><h2 lang={lang}>{q.question[lang]}</h2>
        <div className="choices">{q.options.map((o, i) => <button key={i} className="btn choice" onClick={() => onAnswer(i)}>{o[lang]}</button>)}</div>
      </section>
    </>
  );
}

function Explain({ lang }: { lang: Lang }) {
  const lime = useLime(), [quiz, setQuiz] = useState(false), t = lime.tests;
  useEffect(() => { lime.mark('explain'); void speak(EXPLAIN.paras[0]![lang], lang); return () => stopSpeaking(); }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const verdicts = PREDICT.map((q, i) => { const g = i === 0 ? lime.prediction.first : lime.prediction.second; return g === undefined ? null : { right: g === q.right, text: g === q.right ? (lang === 'en' ? 'Right! ' : 'சரி! ') : (lang === 'en' ? 'Not quite: ' : 'முழுமையாக இல்லை: '), why: q.why[lang] }; });
  const row = (k: 'breath' | 'generated' | 'air', name: string) => { const x = t[k]; return <tr key={k}><td>{name}</td><td>{x?.secondsToMilky !== undefined ? `${x.secondsToMilky.toFixed(1)} s` : k === 'air' ? `${secondsTo(fresh(), 'air', 1).toFixed(0)} s (${lang === 'en' ? 'model' : 'மாதிரி'})` : k === 'breath' ? `${secondsTo(fresh(), 'breath', 1).toFixed(0)} s (${lang === 'en' ? 'model' : 'மாதிரி'})` : '—'}</td><td>{x?.secondsToClear !== undefined ? `${x.secondsToClear.toFixed(1)} s` : '—'}</td></tr>; };
  return (
    <>
      <section className="card explain">
        <div className="card-head"><span className="eyebrow">{EXPLAIN.title[lang]}</span></div>
        {verdicts.map((v, i) => v && <p key={i} className={`verdict ${v.right ? 'good' : ''}`} lang={lang}><b>{v.text}</b>{v.why}</p>)}
        <div className="explain-text" lang={lang}>{EXPLAIN.paras.map((p, i) => <p key={i}>{p[lang]}</p>)}</div>
      </section>
      <section className="card"><span className="eyebrow">{lang === 'en' ? 'Your three tests' : 'உங்கள் மூன்று சோதனைகள்'}</span>
        <table className="mini"><thead><tr><th /><th>{lang === 'en' ? 'to milky' : 'பால் ஆக'}</th><th>{lang === 'en' ? 'to clear' : 'தெளிவாக'}</th></tr></thead><tbody>{row('breath', lang === 'en' ? 'Your breath' : 'உங்கள் மூச்சு')}{row('generated', lang === 'en' ? 'Vinegar + soda' : 'வினிகர் + சோடா')}{row('air', lang === 'en' ? 'Plain air' : 'சாதாரண காற்று')}</tbody></table>
        <p className="small muted">{lang === 'en' ? 'Virtual lab simulation. Times marked "model" come from the scaled model, not from your phone.' : 'மெய்நிகர் ஆய்வக உருவகம். "மாதிரி" எனக் குறிக்கப்பட்ட நேரங்கள் அளவிடப்பட்ட மாதிரியிலிருந்து, உங்கள் தொலைபேசியிலிருந்து அல்ல.'}</p>
        {t.breath?.simulated && <p className="warn small">{lang === 'en' ? 'Your breath test used the demo breath, not your real breath.' : 'உங்கள் மூச்சுச் சோதனை டெமோ மூச்சைப் பயன்படுத்தியது, உண்மையான மூச்சை அல்ல.'}</p>}
      </section>
      <section className="card"><span className="eyebrow">{lang === 'en' ? 'The equations, atoms counted in code' : 'சமன்பாடுகள், அணுக்கள் குறியீட்டில் எண்ணப்பட்டன'}</span>
        {[EQ_FORM, EQ_CLEAR, EQ_SODA, EQ_RESP].map((e) => <div key={e.id} className="eq"><b>{show(e)}</b><small lang={lang}>{e.note[lang]}</small>{isBalanced(e) && <em>✓ {lang === 'en' ? 'balanced' : 'சமன்'}</em>}</div>)}
      </section>
      <div className="sticky-actions">
        <button className="btn big" onClick={() => setQuiz(true)}><Icon name="question" /> {lang === 'en' ? 'Quiz' : 'வினாடி வினா'}</button>
        <button className="btn primary big" onClick={() => { lime.set({ step: 'done' }); navigate(`/x/${LIME_CHAPTER}/record`); }}><Icon name="doc" /> {lang === 'en' ? 'Lab record' : 'ஆய்வகப் பதிவு'}</button>
      </div>
      {quiz && <QuizSheet lessonId={LIME_CHAPTER} preset={limeQuiz(lang)} onClose={() => setQuiz(false)} onDone={() => lime.mark('quiz')} />}
    </>
  );
}
