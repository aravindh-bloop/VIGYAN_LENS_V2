// What the pendulum chapter says when there is no server: an explanation written from the student's own numbers, and a
// four-question quiz. The AI versions are richer; these keep the downloaded app complete with no connection.
import type { Quiz } from '@vigyan/shared';
import type { Lang } from './prefs';

type Trial = { length_cm: number; period_s: number };
type Fit = { ok: boolean; g_estimate?: number; error_pct?: number };

export function labExplanation(lang: Lang, p: { direction?: string; guess?: number; trials: Trial[]; fit: Fit }): string {
  const t30 = p.trials.find((t) => t.length_cm === 30) ?? p.trials[0];
  const sorted = [...p.trials].sort((a, b) => a.length_cm - b.length_cm);
  const short = sorted[0], long = sorted[sorted.length - 1];
  const saidSlower = p.direction ? /slow|மெது/i.test(p.direction) : undefined;
  const f2 = (x: number) => x.toFixed(2);
  if (lang === 'ta') {
    const out: string[] = [];
    if (saidSlower !== undefined) out.push(saidSlower ? 'நீளமான நூல் மெதுவாக ஆடும் என்று நீங்கள் சொன்னது சரி!' : 'நீளமான நூல் வேகமாக ஆடாது: அது மெதுவாக ஆடுகிறது. உங்கள் அளவீடுகள் இதைக் காட்டுகின்றன.');
    if (p.guess && t30) out.push(`30 cm ஊசலுக்கு நீங்கள் ${p.guess} s என்று ஊகித்தீர்கள்; அளந்தது ${f2(t30.period_s)} s.`);
    if (short && long && short !== long) out.push(`${short.length_cm} cm-இல் ஒரு அலைவு ${f2(short.period_s)} s, ${long.length_cm} cm-இல் ${f2(long.period_s)} s.`);
    out.push('ஏன்? புவியீர்ப்பு குண்டை நடுவை நோக்கி இழுக்கிறது. நூல் நீளமானால் குண்டு செல்ல வேண்டிய வளைவும் நீளமாகிறது, ஆனால் இழுப்பு அதே அளவு, எனவே ஒரு ஆட்டம் அதிக நேரம் எடுக்கும். அலைவு நேரம் நீளத்தின் வர்க்கமூலத்துடன் கூடுகிறது: T = 2π√(L/g). நான்கு மடங்கு நீளம் இரண்டு மடங்கு நேரம்.');
    out.push('குண்டின் எடை அலைவு நேரத்தை மாற்றாது: கனமான குண்டை புவியீர்ப்பு அதிகமாக இழுக்கிறது, ஆனால் அதை நகர்த்துவதும் அதே அளவு கடினம்.');
    if (p.fit.ok && p.fit.g_estimate) out.push(`உங்கள் அளவீடுகளிலிருந்து g = ${f2(p.fit.g_estimate)} m/s² கிடைத்தது; பாடப்புத்தக மதிப்பு 9.8 m/s².`);
    return out.join(' ');
  }
  const out: string[] = [];
  if (saidSlower !== undefined) out.push(saidSlower ? 'You said a longer string swings slower, and you were right!' : 'A longer string does not swing faster: it swings slower, and your own measurements show it.');
  if (p.guess && t30) out.push(`You guessed ${p.guess} s for the 30 cm pendulum; the phone measured ${f2(t30.period_s)} s.`);
  if (short && long && short !== long) out.push(`At ${short.length_cm} cm one oscillation took ${f2(short.period_s)} s; at ${long.length_cm} cm it took ${f2(long.period_s)} s.`);
  out.push('Why? Gravity pulls the bob back towards the middle. A longer string gives the bob a longer arc to travel, but the pull is no stronger, so each swing takes more time. The period grows with the square root of the length: T = 2π√(L/g). Four times the length gives twice the period.');
  out.push('The weight of the bob does not change the period: gravity pulls a heavier bob harder, but it is just as much harder to move.');
  if (p.fit.ok && p.fit.g_estimate) out.push(`From your measurements, g = ${f2(p.fit.g_estimate)} m/s²; the textbook value is 9.8 m/s².`);
  return out.join(' ');
}

const Q: Record<Lang, Quiz['questions']> = {
  en: [
    { q: 'What is the time period of a pendulum?', options: ['The time for one full oscillation, there and back', 'The time for the bob to stop', 'The length of the string', 'How far the bob swings'], answer: 0, why: 'One oscillation is a full swing there and back; the time it takes is the time period T.' },
    { q: 'You swap a 50 g bob for a 500 g bob on the same string. The period…', options: ['becomes 10 times longer', 'stays the same', 'becomes shorter', 'becomes zero'], answer: 1, why: 'Mass is not in T = 2π√(L/g): a heavier bob is pulled harder but is equally harder to move.' },
    { q: 'You make the string 4 times longer. The period becomes…', options: ['4 times longer', '2 times longer', 'the same', 'half'], answer: 1, why: 'T grows with √L, and √4 = 2, so the period doubles.' },
    { q: 'The same pendulum is taken to the Moon, where gravity is weaker. It swings…', options: ['faster', 'slower', 'at the same speed', 'not at all'], answer: 1, why: 'A smaller g in T = 2π√(L/g) gives a longer period: about 2.5 times longer on the Moon.' },
  ],
  ta: [
    { q: 'ஊசலின் அலைவு நேரம் என்றால் என்ன?', options: ['ஒரு முழு அலைவுக்கான நேரம், போய் திரும்புவது', 'குண்டு நிற்கும் நேரம்', 'நூலின் நீளம்', 'குண்டு எவ்வளவு தூரம் ஆடுகிறது'], answer: 0, why: 'ஒரு அலைவு என்பது போய் திரும்பும் முழு ஆட்டம்; அதற்கான நேரமே அலைவு நேரம் T.' },
    { q: 'அதே நூலில் 50 g குண்டுக்குப் பதில் 500 g குண்டு. அலைவு நேரம்…', options: ['10 மடங்கு கூடும்', 'மாறாது', 'குறையும்', 'சுழியாகும்'], answer: 1, why: 'T = 2π√(L/g)-இல் நிறை இல்லை: கனமான குண்டு அதிகமாக இழுக்கப்படும், ஆனால் நகர்த்துவதும் அதே அளவு கடினம்.' },
    { q: 'நூலை 4 மடங்கு நீளமாக்கினால் அலைவு நேரம்…', options: ['4 மடங்கு', '2 மடங்கு', 'மாறாது', 'பாதி'], answer: 1, why: 'T, √L-உடன் கூடுகிறது; √4 = 2, எனவே இரட்டிக்கும்.' },
    { q: 'அதே ஊசலை புவியீர்ப்பு குறைவான நிலவுக்கு எடுத்துச் சென்றால் அது…', options: ['வேகமாக ஆடும்', 'மெதுவாக ஆடும்', 'அதே வேகத்தில் ஆடும்', 'ஆடாது'], answer: 1, why: 'T = 2π√(L/g)-இல் g குறைந்தால் அலைவு நேரம் கூடும்: நிலவில் சுமார் 2.5 மடங்கு.' },
  ],
};
export const chapterQuiz = (lang: Lang): Quiz => ({ questions: Q[lang], language: lang, createdAt: new Date(0).toISOString(), model: 'built-in' });
