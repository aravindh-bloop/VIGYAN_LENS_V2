// The pendulum chapter as a journey of nine stages, worked out from what the student has done in the lab.
import { loadLab, TRIAL_LENGTHS } from './lab';
import { chapterLessonId } from './chapter';
import { fitLaw } from '../physics/fit';

export type Stage = { id: string; title: string; detail: string; icon: string; done: boolean };

export function stages(lessonId: string | null): Stage[] {
  const lab = lessonId ? loadLab(lessonId) : null;
  const done = lab?.done ?? {};
  const trials = lab?.trials ?? [];
  const fit = fitLaw(trials);
  return [
    { id: 'learn', title: 'Learn from the textbook', detail: 'The page, the idea and T = 2π√(L/g)', icon: 'bookOpen', done: !!done.learn },
    { id: 'predict', title: 'Predict', detail: 'Faster or slower? Guess the period', icon: 'question', done: !!lab?.prediction.period_s },
    { id: 'setup', title: 'Set up, with AR', detail: 'Step-by-step: pouch, 30 cm, hang, small angle', icon: 'eye', done: !!done.guide },
    { id: 'measure', title: 'Measure', detail: 'Your phone is the pendulum: it times every swing', icon: 'motion', done: trials.length >= 1 },
    { id: 'ghost', title: 'See your prediction', detail: 'The Prediction Ghost, in AR', icon: 'spark', done: !!done.ghost },
    { id: 'law', title: 'Discover the law', detail: `${Math.min(trials.length, TRIAL_LENGTHS.length)} of 3 lengths · T against √L · find g`, icon: 'graph', done: fit.ok && trials.length >= 3 },
    { id: 'explore', title: 'Explore the ideas', detail: 'Weight, swing size, length, gravity, energy, real life', icon: 'shapes', done: !!done.explore },
    { id: 'explain', title: 'Why?', detail: 'Your tutor explains, in English or Tamil', icon: 'sound', done: !!done.explain },
    { id: 'quiz', title: 'Quiz', detail: 'Four questions', icon: 'check', done: !!done.quiz },
    { id: 'record', title: 'Lab record', detail: 'A practical record, ready to hand in', icon: 'doc', done: !!done.record },
  ];
}

/** For the library's "continue" card: how far along, and what is next. Null before the chapter is started. */
export function journeyProgress(): { pct: number; next: string } | null {
  const id = chapterLessonId();
  if (!id || !loadLab(id)) return null;
  const s = stages(id);
  const n = s.filter((x) => x.done).length;
  if (!n) return null;
  const next = s.find((x) => !x.done);
  return { pct: Math.round((n / s.length) * 100), next: next ? `Next: ${next.title}` : 'Completed · open your lab record' };
}
