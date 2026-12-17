// A lesson: the concept card (filled in as Gemini writes it), then the experiment for a pendulum page, or for any other
// page an explanation, the quiz and an "experiment coming soon" card.
import { useState } from 'react';
import { useLesson } from '../lib/lesson';
import { Icon } from '../components/Icon';
import { QuizSheet } from '../components/QuizSheet';
import { ExplainCard } from '../components/ExplainCard';
import { TutorPanel } from '../components/TutorPanel';
import { navigate } from '../lib/nav';
import { useEffect } from 'react';
import { useLab } from '../lib/lab';
import { chapterLessonId, setChapterLesson } from '../lib/chapter';
import { PENDULUM_CHAPTER } from '../lib/catalog';

const SENSOR_WORDS: Record<string, string> = { motion: 'the motion sensor', microphone: 'the microphone', camera: 'the camera', none: 'no special sensor' };

export function LessonView({ onBack, onRetry }: { onBack: () => void; onRetry: () => void }) {
  const { id, phase, error, errorCode, pageUrl, partial, plan, cached } = useLesson();
  const [quiz, setQuiz] = useState(false);
  const p = plan ?? partial ?? {};
  const reading = phase === 'reading';
  // a pendulum page is the Simple Pendulum chapter: reading it is the "learn" stage of the journey
  const isChapter = !!id && !!plan && plan.experiment === 'pendulum';
  useEffect(() => {
    if (!isChapter || !id) return;
    if (!chapterLessonId()) setChapterLesson(id);
    if (chapterLessonId() === id) { const l = useLab.getState(); l.open(id); l.mark('learn'); }
  }, [isChapter, id]);
  return (
    <main className="page lesson">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Back"><Icon name="back" /></button>
        <span className="topbar-title">{p.chapter || (reading ? 'Reading the page…' : 'Lesson')}</span>
      </header>
      {phase === 'failed' ? (
        <section className="card error" role="alert">
          <h2>{errorCode === 'unreadable' || errorCode === 'not-a-page' ? 'Let us try that photo again' : 'That did not work'}</h2>
          <p>{error}</p>
          <div className="row"><button className="btn" onClick={onBack}>Home</button><button className="btn primary" onClick={onRetry}><Icon name="camera" /> Scan again</button></div>
        </section>
      ) : (
        <section className={`card concept ${reading && !p.concept ? 'loading' : ''}`}>
          {pageUrl && <img className="page-thumb" src={pageUrl} alt="" />}
          <div className="concept-body">
            <span className="eyebrow">{cached ? 'Concept · opened instantly' : 'Concept'}</span>
            <h1>{p.concept || <span className="skeleton-line w70" />}</h1>
            {p.summary ? <p>{p.summary}</p> : <><span className="skeleton-line" /><span className="skeleton-line w50" /></>}
          </div>
          {p.key_formula ? <div className="formula">{p.key_formula}</div> : reading && <div className="formula skeleton-block" />}
        </section>
      )}
      {plan && id && phase === 'ready' && (
        plan.experiment === 'pendulum' ? (
          <>
            <section className="card">
              <span className="eyebrow">Experiment</span>
              <h2>Swing your phone like a pendulum</h2>
              <p className="muted">Predict first. Then hang the phone on a string, swing it gently, and let its motion sensor measure the period.</p>
              <ul className="facts">{plan.facts.slice(0, 3).map((f, i) => <li key={i}>{f}</li>)}</ul>
            </section>
            <div className="sticky-actions">
              <button className="btn primary big" onClick={() => navigate(id === chapterLessonId() ? `/chapter/${PENDULUM_CHAPTER}` : `/x/${id}/lab`)}><Icon name="bolt" /> {id === chapterLessonId() ? 'Continue the chapter' : 'Start the experiment'}</button>
            </div>
          </>
        ) : (
          <>
            <ExplainCard lessonId={id} />
            <section className="card soon">
              <span className="eyebrow">Experiment coming soon</span>
              <h2>{plan.future_experiment || 'A hands-on experiment for this idea'}</h2>
              <p className="muted">It will use {SENSOR_WORDS[plan.sensor] ?? 'a phone sensor'}. For now, try the pendulum: scan a page about the simple pendulum, or type "pendulum".</p>
            </section>
            <TutorPanel lessonId={id} />
            <div className="sticky-actions">
              <button className="btn primary big" onClick={() => setQuiz(true)}><Icon name="question" /> Take the quiz</button>
            </div>
            {quiz && <QuizSheet lessonId={id} onClose={() => setQuiz(false)} />}
          </>
        )
      )}
    </main>
  );
}
