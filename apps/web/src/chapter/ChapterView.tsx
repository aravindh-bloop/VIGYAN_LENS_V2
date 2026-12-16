// The Simple Pendulum chapter: a short promise of what the student will do, and the journey through it, stage by
// stage, with their progress kept on the phone. One button always says what is next.
import { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { navigate } from '../lib/nav';
import { ensureChapterLesson, chapterLessonId } from '../lib/chapter';
import { stages, type Stage } from '../lib/journey';
import { useLab } from '../lib/lab';
import { tap } from '../lib/haptics';
import { QuizSheet } from '../components/QuizSheet';
import { PENDULUM_CHAPTER } from '../lib/catalog';

export function ChapterView() {
  const [lessonId, setLessonId] = useState<string | null>(chapterLessonId());
  const [error, setError] = useState('');
  const [quiz, setQuiz] = useState(false);
  const lab = useLab();
  useEffect(() => {
    if (lessonId) { lab.open(lessonId); return; }
    ensureChapterLesson().then((id) => { setLessonId(id); lab.open(id); }).catch((e) => setError(String(e?.message || e)));
  }, [lessonId]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = stages(lessonId);
  void lab.done; void lab.trials; // re-render when the lab changes
  const next = list.find((s) => !s.done);
  const doneCount = list.filter((s) => s.done).length;

  function open(s: Stage) {
    if (!lessonId) return;
    tap();
    if (s.id === 'learn') navigate(`/x/${lessonId}`);
    else if (s.id === 'quiz') setQuiz(true);
    else if (s.id === 'record') navigate(`/x/${lessonId}/record`);
    else if (s.id === 'explore') navigate(`/chapter/${PENDULUM_CHAPTER}/explore`);
    // a stage already reached opens its own screen (e.g. the Prediction Ghost again after the lab is finished)
    else navigate(`/x/${lessonId}/lab${s.done || s.id === 'ghost' ? `?at=${s.id}` : ''}`);
  }

  return (
    <main className="page chapter-page">
      <header className="topbar">
        <button className="icon-btn" onClick={() => navigate('/')} aria-label="Library"><Icon name="back" /></button>
        <span className="topbar-title">Physics</span>
      </header>
      <section className="chapter-hero">
        <div className="hero-pendulum" aria-hidden="true">
          <svg viewBox="0 0 120 150"><line x1="20" y1="10" x2="100" y2="10" className="rod" /><g className="swing"><line x1="60" y1="10" x2="60" y2="112" className="str" /><circle cx="60" cy="120" r="13" className="bob" /></g><g className="swing ghost"><line x1="60" y1="10" x2="60" y2="112" className="str" /><circle cx="60" cy="120" r="13" className="bob" /></g></svg>
        </div>
        <span className="eyebrow">Chapter · Motion and Time</span>
        <h1>The Simple Pendulum</h1>
        <p className="muted">Your phone becomes the pendulum. Predict, measure it for real, see the physics in AR, and discover T = 2π√(L/g) yourself.</p>
        <div className="hero-stats"><span><Icon name="clock" size={16} /> 15 min</span><span><Icon name="motion" size={16} /> Motion sensor</span><span><Icon name="eye" size={16} /> AR</span></div>
        <div className="progress-bar" aria-label={`${doneCount} of ${list.length} done`}><span style={{ width: `${(doneCount / list.length) * 100}%` }} /></div>
      </section>
      {error && <section className="card error"><p>{error}</p><button className="btn" onClick={() => { setError(''); setLessonId(null); ensureChapterLesson().then(setLessonId).catch((e) => setError(String(e?.message || e))); }}>Try again</button></section>}
      <ol className="journey">
        {list.map((s, i) => {
          const current = s === next;
          return (
            <li key={s.id} className={`stage ${s.done ? 'done' : ''} ${current ? 'current' : ''}`}>
              <button onClick={() => open(s)} disabled={!lessonId || (!s.done && !current)}>
                <span className="stage-dot">{s.done ? <Icon name="check" size={18} /> : i + 1}</span>
                <span className="stage-body"><b>{s.title}</b><small>{s.detail}</small></span>
                {(s.done || current) && <Icon name="next" size={18} />}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="sticky-actions">
        <button className="btn primary big" disabled={!lessonId} onClick={() => next ? open(next) : open(list[list.length - 1]!)}>
          {!lessonId ? 'Preparing the chapter…' : next ? <><Icon name="play" /> {doneCount ? 'Continue' : 'Start'}: {next.title}</> : <><Icon name="doc" /> Open your lab record</>}
        </button>
      </div>
      {quiz && lessonId && <QuizSheet lessonId={lessonId} onClose={() => { setQuiz(false); }} onDone={() => lab.mark('quiz')} />}
    </main>
  );
}
