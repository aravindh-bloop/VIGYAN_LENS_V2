// The types the server and the app both use: what is read from a page, a saved lesson, a quiz, and the progress events
// streamed while a lesson is made.

export * from './tools';
export * from './experiment';
export * from './draft';

/** Where a lesson came from. */
export type SourceKind = 'photo' | 'pdf' | 'concept';

/** The hands-on experiments the app can run. Only the pendulum is built. */
export type ExperimentId = 'pendulum' | 'none';
export type Sensor = 'motion' | 'microphone' | 'camera' | 'none';

/** What the AI reads from a page (or a typed idea): enough to teach it. */
export type LessonPlan = {
  concept: string;
  chapter: string;
  summary: string;
  key_formula: string;
  experiment: ExperimentId;
  prediction_question: string;
  /** 3 to 6 short facts from the page; the explanation and the quiz stay within them */
  facts: string[];
  /** for a page without a built experiment: the one that would suit it, and the phone sensor it would use */
  future_experiment: string;
  sensor: Sensor;
  /** the page's language, as a BCP-47 code */
  language: string;
  /** "ok", or why the photo could not be read */
  page_quality: 'ok' | 'blurry' | 'dark' | 'not_a_page';
};

export type QuizQuestion = { q: string; options: string[]; answer: number; why: string };
export type Quiz = { questions: QuizQuestion[]; language: string; createdAt: string; model: string; version?: number };

/** A lesson as the server keeps it. */
export type LessonRecord = {
  id: string;
  createdAt: string;
  ownerId: string;
  source: SourceKind;
  /** the page picture, served at /api/files/<id>/page.jpg (none for a typed idea) */
  pageUrl?: string;
  /** the idea the student typed, when source is 'concept' */
  typed?: string;
  plan: LessonPlan;
  /** sha-256 of the uploaded picture: the same picture is never read twice */
  imageHash?: string;
  quiz?: Quiz;
  ms: number;
};

/** Events streamed (server-sent) while a lesson is made. */
export type LessonEvent =
  | { type: 'plan-partial'; data: Partial<LessonPlan>; t: number }
  | { type: 'plan'; data: LessonPlan; t: number }
  | { type: 'ready'; lessonId: string; cached: boolean; t: number }
  | { type: 'error'; message: string; code?: 'unreadable' | 'not-a-page' | 'unsafe' | 'failed'; t: number };
