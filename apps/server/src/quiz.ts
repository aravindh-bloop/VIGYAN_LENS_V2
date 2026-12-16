// A four-question quiz for a lesson, written once by a small Groq model and then kept with the lesson record.
import type { LessonRecord, Quiz } from '@vigyan/shared';
import { chatJson, type ChatOptions } from './groq.js';
import { store } from './store.js';

/** Raise this when the prompt changes, so older saved quizzes are written again. */
const VERSION = 2;
const running = new Map<string, Promise<Quiz | null>>();

/** The quiz for a lesson. Two callers at once share one request. */
export function quizFor(id: string): Promise<Quiz | null> {
  const already = running.get(id);
  if (already) return already;
  const job = write(id).finally(() => running.delete(id));
  running.set(id, job);
  return job;
}

const PENDULUM_COVERAGE = ' Across the four questions for the simple pendulum, cover: what the time period is; that the period does not depend on the bob\'s mass, and why; how period changes with length (four times the length, twice the period); and either small versus large swings or a pendulum on the Moon (weaker g, longer period).';

export function quizRequest(rec: Pick<LessonRecord, 'plan' | 'typed'>): Omit<ChatOptions, 'json' | 'tools'> {
  const { plan } = rec;
  const language = plan.language === 'ta' ? 'Tamil' : 'English';
  const system = `Write a short quiz on ONE school science idea for a student aged 12-15, in ${language}. Short sentences, everyday words, the textbook's own terms.
Exactly 4 questions. Each has exactly 4 options: one right, three believable wrong ones. Use only the material given and standard school science. Mix one recall question, two "why" or "what happens if" questions and, if there is a formula, one short numeric question (pendulum: what happens to T when L becomes 4 times, or T for a given length with g = 9.8 m/s²). "why" is one sentence.${plan.experiment === 'pendulum' ? PENDULUM_COVERAGE : ''}
Return JSON: {"questions":[{"q":"...","options":["...","...","...","..."],"answer":<0-3>,"why":"..."}]}`;
  const material = { concept: plan.concept, chapter: plan.chapter, summary: plan.summary, formula: plan.key_formula, facts: plan.facts, typed: rec.typed };
  return { model: 'fast', label: 'quiz', maxTokens: 2000, temperature: 0.3, messages: [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify(material) }] };
}

/** Only questions with a text, four options and an answer that points at one of them. */
export function cleanQuestions(json: any): Quiz['questions'] {
  const list: any[] = Array.isArray(json?.questions) ? json.questions : [];
  return list
    .filter((q) => typeof q?.q === 'string' && Array.isArray(q.options) && q.options.length === 4 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3)
    .slice(0, 5);
}

async function write(id: string): Promise<Quiz | null> {
  const rec = await store.getRecord(id);
  if (!rec) return null;
  if (rec.quiz?.version === VERSION && rec.quiz.questions?.length) return rec.quiz;
  const made = await chatJson<{ questions: Quiz['questions'] }>(quizRequest(rec));
  const questions = cleanQuestions(made.json);
  if (questions.length < 2) return null;
  const quiz: Quiz = { questions, language: rec.plan.language || 'en', createdAt: new Date().toISOString(), model: made.model, version: VERSION };
  await store.patchRecord(id, { quiz });
  return quiz;
}
