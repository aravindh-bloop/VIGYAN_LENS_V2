// The Lime Water chapter page, built exactly like the Simple Pendulum's: a short promise, the journey stage by stage with
// progress kept on the phone, and one button that always says what is next.
import { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { QuizSheet } from '../components/QuizSheet';
import { navigate } from '../lib/nav';
import { tap } from '../lib/haptics';
import { getLanguage, setLanguage, type Lang } from '../lib/prefs';
import { packCached } from '../lib/packs';
import { CHAPTER, LIME_CHAPTER, STAGE_ORDER, STAGE_TEXT, UI, limeQuiz, type StageId } from './content';
import { useLime } from './store';
import './lime.css';

export type StageRow = { id: StageId; done: boolean };
export function stages(done: Record<string, boolean>, predicted: boolean): StageRow[] {
  return STAGE_ORDER.map((id) => ({ id, done: id === 'predict' ? predicted : !!done[id] }));
}
export const stagePath = (id: StageId) => id === 'learn' ? `/x/${LIME_CHAPTER}` : id === 'record' ? `/x/${LIME_CHAPTER}/record` : `/x/${LIME_CHAPTER}/lab?at=${id}`;

export function LimeChapterView() {
  const lime = useLime();
  const [lang, setLang] = useState<Lang>(getLanguage());
  const [quiz, setQuiz] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  useEffect(() => { lime.open(); void packCached('lime-lab').then(setOfflineReady); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const list = stages(lime.done, lime.prediction.second !== undefined);
  const next = list.find((s) => !s.done);
  const doneCount = list.filter((s) => s.done).length;
  const open = (id: StageId) => { tap(); if (id === 'quiz') setQuiz(true); else navigate(stagePath(id)); };
  const toggle = () => { const l: Lang = lang === 'en' ? 'ta' : 'en'; setLanguage(l); setLang(l); lime.set({ language: l }); };
  return (
    <main className="page chapter-page">
      <header className="topbar">
        <button className="icon-btn" onClick={() => navigate('/')} aria-label="Library"><Icon name="back" /></button>
        <span className="topbar-title">{lang === 'en' ? 'Chemistry' : 'வேதியியல்'}</span>
        <button className="lang-btn" onClick={toggle}>{lang === 'en' ? 'தமிழ்' : 'EN'}</button>
      </header>
      <section className="chapter-hero">
        <div className="hero-pendulum lime-hero" aria-hidden="true">
          <svg viewBox="0 0 120 150"><path className="glass" d="M30 30 L30 120 Q30 136 46 136 L74 136 Q90 136 90 120 L90 30" /><path className="milk" d="M31 70 L31 120 Q31 135 46 135 L74 135 Q89 135 89 120 L89 70 Z" /><circle className="bub b1" cx="50" cy="120" r="5" /><circle className="bub b2" cx="64" cy="124" r="4" /><circle className="bub b3" cx="75" cy="118" r="6" /><line className="straw" x1="86" y1="6" x2="60" y2="112" /></svg>
        </div>
        <span className="eyebrow">{CHAPTER.chapter[lang]}</span>
        <h1>{CHAPTER.title[lang]}</h1>
        <p className="muted">{CHAPTER.promise[lang]}</p>
        <div className="hero-stats"><span><Icon name="clock" size={16} /> 20 min</span><span><Icon name="mic" size={16} /> {lang === 'en' ? 'Microphone' : 'மைக்'}</span><span><Icon name="hand" size={16} /> AR</span>{offlineReady && <span>✓ {lang === 'en' ? 'Offline ready' : 'இணைப்பின்றி தயார்'}</span>}</div>
        <p className="small muted">{CHAPTER.virtual[lang]}</p>
        <div className="progress-bar" aria-label={`${doneCount} of ${list.length} done`}><span style={{ width: `${(doneCount / list.length) * 100}%` }} /></div>
      </section>
      <ol className="journey">
        {list.map((s, i) => {
          const current = s === next, t = STAGE_TEXT[s.id];
          return (
            <li key={s.id} className={`stage ${s.done ? 'done' : ''} ${current ? 'current' : ''}`}>
              <button onClick={() => open(s.id)} disabled={!s.done && !current}>
                <span className="stage-dot">{s.done ? <Icon name="check" size={18} /> : i + 1}</span>
                <span className="stage-body"><b>{t.title[lang]}</b><small>{t.detail[lang]}</small></span>
                {(s.done || current) && <Icon name="next" size={18} />}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="sticky-actions">
        <button className="btn primary big" onClick={() => open(next ? next.id : 'record')}>
          {next ? <><Icon name="play" /> {doneCount ? UI.cont[lang] : UI.start[lang]}: {STAGE_TEXT[next.id].title[lang]}</> : <><Icon name="doc" /> {STAGE_TEXT.record.title[lang]}</>}
        </button>
      </div>
      {quiz && <QuizSheet lessonId={LIME_CHAPTER} preset={limeQuiz(lang)} onClose={() => setQuiz(false)} onDone={() => lime.mark('quiz')} />}
    </main>
  );
}
