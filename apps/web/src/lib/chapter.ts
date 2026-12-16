// The Simple Pendulum chapter's lesson. The chapter is a textbook page (the bundled one, or the student's own scan);
// reading it gives the lesson that the tutor, the explanation and the quiz work from. It is read once and kept.
import { createLesson, keepPlanById } from './api';
import { demoPageBlob } from './demo';
import type { LessonPlan } from '@vigyan/shared';

/** The chapter's lesson, as the server reads the bundled page: built in, so the lab works with no connection. */
export const CHAPTER_PLAN: LessonPlan = {
  concept: 'The Simple Pendulum',
  chapter: 'Chapter 10: Motion and Time',
  summary: 'A simple pendulum consists of a bob on a string that moves in an oscillatory motion, with its time period depending on its length.',
  key_formula: 'T = 2π√(L/g)',
  experiment: 'pendulum',
  prediction_question: 'What happens to the time period of the pendulum if you make the string longer?',
  facts: [
    'A simple pendulum is a small, heavy ball called the bob.',
    'The time taken to complete one oscillation is the time period.',
    'The distance from the support to the centre of the bob is the effective length.',
    'The time period does not depend on the mass of the bob.',
    'The acceleration due to gravity (g) is 9.8 m/s².',
  ],
  future_experiment: 'Use the phone\'s motion sensor to measure the pendulum\'s oscillation period.',
  sensor: 'motion',
  language: 'en',
  page_quality: 'ok',
};

const KEY = 'vl.chapter.pendulum.lesson';
/** The chapter's lesson when there is no server: its plan is built in. Not kept, so a server is tried at the next launch. */
export const LOCAL_ID = 'pendulum-built-in';
let local = false;
export const chapterLessonId = () => { try { return localStorage.getItem(KEY) ?? (local ? LOCAL_ID : null); } catch { return local ? LOCAL_ID : null; } };
export const setChapterLesson = (id: string) => { try { localStorage.setItem(KEY, id); } catch { /* ok */ } };

let pending: Promise<string> | null = null;
/** The chapter's lesson id: kept, or made now from the bundled page (a second or two, once). */
export function ensureChapterLesson(): Promise<string> {
  const kept = chapterLessonId();
  if (kept) return Promise.resolve(kept);
  pending ??= (async () => {
    let id = '';
    try { await createLesson(await demoPageBlob(), (e) => { if (e.type === 'ready') id = e.lessonId; }); } catch { /* no server */ }
    // no server: the built-in lesson, so the whole chapter still works on the phone (a server is asked again next launch)
    if (!id) { local = true; keepPlanById(LOCAL_ID, CHAPTER_PLAN); return LOCAL_ID; }
    setChapterLesson(id);
    return id;
  })().finally(() => { pending = null; });
  return pending;
}
