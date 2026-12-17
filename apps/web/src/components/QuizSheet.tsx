// The quiz after a lesson: one question at a time, each answer marked at once with the reason, and a score at the end.
import { useEffect, useMemo, useReducer, useState } from 'react';
import type { Quiz } from '@vigyan/shared';
import { getQuiz } from '../lib/api';
import { chapterLessonId } from '../lib/chapter';
import { chapterQuiz } from '../lib/offline';
import { getLanguage } from '../lib/prefs';
import { GeminiSpark } from './GeminiSpark';
import { Icon } from './Icon';

type Props = { lessonId: string; onClose: () => void; onDone?: (score: number, total: number) => void; /** a quiz written in advance (a built-in chapter): nothing is fetched */ preset?: Quiz };
type Shown = { q: string; why: string; options: string[]; answer: number };

/** The options in a new order for each attempt (a small seeded shuffle), so the right one is not always where the AI put it. */
function reorder(quiz: Quiz, seed: number): Shown[] {
  return quiz.questions.map((item, n) => {
    let state = (seed + n * 7919) >>> 0;
    const order = item.options.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      state = (state * 1664525 + 1013904223) >>> 0;
      const j = state % (i + 1);
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    return { q: item.q, why: item.why, options: order.map((i) => item.options[i]!), answer: order.indexOf(item.answer) };
  });
}

type Run = { at: number; picked: number | null; score: number; finished: boolean; attempt: number };
type Act = { kind: 'pick'; choice: number; right: boolean } | { kind: 'next'; last: boolean } | { kind: 'again' };
const fresh = (): Run => ({ at: 0, picked: null, score: 0, finished: false, attempt: Math.floor(Math.random() * 1e6) });
function step(run: Run, act: Act): Run {
  switch (act.kind) {
    case 'pick': return run.picked === null ? { ...run, picked: act.choice, score: run.score + (act.right ? 1 : 0) } : run;
    case 'next': return act.last ? { ...run, finished: true } : { ...run, at: run.at + 1, picked: null };
    case 'again': return { ...fresh(), attempt: run.attempt + 1 };
  }
}

const verdictFor = (share: number) =>
  share === 1 ? 'Every one right!' : share >= 0.75 ? 'Nearly all of it.' : share >= 0.5 ? 'Good start. Look at the page one more time.' : 'Look at the page again, then try once more.';

export function QuizSheet({ lessonId, onClose, onDone, preset }: Props) {
  const [quiz, setQuiz] = useState<Quiz | null>(preset ?? null);
  const [error, setError] = useState('');
  const [run, act] = useReducer(step, undefined, fresh);

  useEffect(() => {
    if (preset) { setQuiz(preset); return; }
    let gone = false;
    getQuiz(lessonId).then((q) => { if (!gone) setQuiz(q); }).catch((e) => {
      if (gone) return;
      // the built-in chapter has its own quiz for when the server cannot be reached
      if (lessonId === chapterLessonId()) setQuiz(chapterQuiz(getLanguage())); else setError(String(e?.message ?? e));
    });
    return () => { gone = true; };
  }, [lessonId, preset]);

  const questions = useMemo(() => (quiz ? reorder(quiz, run.attempt) : []), [quiz, run.attempt]);
  const total = questions.length;
  const now = questions[run.at];

  const finish = () => {
    if (run.at + 1 >= total) onDone?.(run.score, total);
    act({ kind: 'next', last: run.at + 1 >= total });
  };

  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Quiz">
        <div className="sheet-head">
          <b>Quiz</b>
          {total > 0 && !run.finished && <span className="muted small">{run.at + 1} of {total}</span>}
          <button className="icon-btn" onClick={onClose} aria-label="Close the quiz"><Icon name="close" /></button>
        </div>

        {!quiz && !error && <div className="sheet-wait" role="status"><GeminiSpark state="thinking" size={28} /><span>Writing a quiz from this page</span></div>}
        {error && <div className="sheet-wait" role="alert"><span>{error}</span></div>}

        {now && !run.finished && (
          <div key={`${run.attempt}-${run.at}`}>
            <h2 className="quiz-q">{now.q}</h2>
            <div className="quiz-options">
              {now.options.map((text, k) => {
                const mark = run.picked === null ? '' : k === now.answer ? 'right' : k === run.picked ? 'wrong' : 'dim';
                return (
                  <button key={k} className={`quiz-option ${mark}`} onClick={() => act({ kind: 'pick', choice: k, right: k === now.answer })}>
                    <span className="letter">{'ABCD'[k]}</span><span>{text}</span>
                    {mark === 'right' && <Icon name="check" />}{mark === 'wrong' && <Icon name="cross" />}
                  </button>
                );
              })}
            </div>
            {run.picked !== null && (
              <>
                <p className={`quiz-why ${run.picked === now.answer ? 'right' : 'wrong'}`} role="status"><b>{run.picked === now.answer ? 'Right!' : 'Not quite.'}</b> {now.why}</p>
                <button className="btn primary wide" onClick={finish}>{run.at + 1 < total ? 'Next' : 'My score'}</button>
              </>
            )}
          </div>
        )}

        {run.finished && (
          <div className="quiz-done">
            <div className="quiz-score"><span className="big">{run.score}</span> of {total}</div>
            <p>{verdictFor(total ? run.score / total : 0)}</p>
            <div className="row">
              <button className="btn" onClick={() => act({ kind: 'again' })}><Icon name="replay" /> Try again</button>
              <button className="btn primary" onClick={onClose}>Done</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
