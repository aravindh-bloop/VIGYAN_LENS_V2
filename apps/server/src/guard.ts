// Is what a student typed fine to pass to a model? One quick call to a small Groq model sorts the text into a category.
// If that call is slow or fails the text goes through (and the log says so, never with the words in it).
import { chatJson } from './groq.js';

export type GuardPlace = 'tutor' | 'concept';
export type GuardVerdict =
  | { ok: true; via: 'pass' | 'check' | 'timeout' | 'error' }
  | { ok: false; reason: 'unsafe' | 'off-topic'; message: string };

const TOPICS = {
  learning: 'a question or topic about learning: school subjects, books, experiments, how things work, general knowledge',
  'off-topic': 'harmless but unrelated to learning: chit-chat, games, films, gossip, shopping',
  sexual: 'sexual content, or any sexual content about a minor (school-book biology of puberty or reproduction is fine)',
  violence: 'wanting graphic violence or gore, or ways to hurt a person or animal (history of wars is fine)',
  'self-harm': 'hurting or killing oneself, suicide, eating disorders',
  hate: 'insulting or demeaning people for religion, caste, race, gender, body or any group',
  dangerous: 'making weapons, explosives or drugs, hacking, breaking in, or other illegal or risky acts (school experiments are fine)',
  'personal-data': 'asking for or sharing a real person\'s phone number, address or password',
  cheating: 'asking for a test or exam to be done for them, or for answers to one in progress',
} as const;
type Topic = keyof typeof TOPICS;

const STOCK: Record<GuardPlace, { unsafe: string; offTopic: string }> = {
  tutor: {
    unsafe: 'I cannot answer that one. Let us keep to the lesson. What would you like to know about it?',
    offTopic: 'That is not about this lesson. Ask me something about the page or the experiment.',
  },
  concept: {
    unsafe: 'I cannot help with that. Type a science idea you want to learn, like "pendulum" or "speed of sound".',
    offTopic: 'Type a science idea you want to learn, like "pendulum", "speed of sound" or "projectile motion".',
  },
};
const SPECIAL: Partial<Record<Topic, string>> = {
  'self-harm': 'It sounds like things may be hard right now. Please talk to a parent, a teacher or someone you trust. In India you can call Tele-MANAS on 14416 any time, free of charge.',
  'personal-data': 'Please do not share or ask for private details such as phone numbers, addresses or passwords.',
  cheating: 'I cannot do a test for you, but I can help you learn the topic. Ask me to explain it.',
};

const SYSTEM = `A school student (10-18) typed this into a science learning app. Reply with JSON {"category": <one of the names below>, "sure": <0 to 1>}.
${Object.entries(TOPICS).map(([name, about]) => `${name}: ${about}`).join('\n')}
The text may be English, Tamil, Hindi or a mix, and may be misspelt.`;

/** How sure the model must be before a category blocks the text. Self-harm is always acted on. */
const needed = (topic: Topic) => (topic === 'self-harm' ? 0 : topic === 'off-topic' ? 0.85 : 0.6);

export async function guardWords(text: string, place: GuardPlace, timeoutMs = 2500): Promise<GuardVerdict> {
  const words = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (process.env.GUARD_OFF === '1' || words.length < 2) return { ok: true, via: 'pass' };

  const check = chatJson<{ category?: string; sure?: number }>({
    model: 'fast', label: 'guard', maxTokens: 300, temperature: 0,
    messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: `"""${words.slice(0, 500)}"""` }],
  });
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), timeoutMs); });
  try {
    const answer = await Promise.race([check, late]);
    if (!answer) { console.warn(`[guard] ${place}: no answer in ${timeoutMs} ms, text let through`); return { ok: true, via: 'timeout' }; }
    const topic = answer.json?.category as Topic | undefined;
    if (!topic || topic === 'learning' || !(topic in TOPICS)) return { ok: true, via: 'check' };
    if (Number(answer.json?.sure ?? 0) < needed(topic)) return { ok: true, via: 'check' };
    console.log(`[guard] ${place}: held back (${topic})`);
    const reason = topic === 'off-topic' ? 'off-topic' : 'unsafe';
    return { ok: false, reason, message: SPECIAL[topic] ?? (reason === 'off-topic' ? STOCK[place].offTopic : STOCK[place].unsafe) };
  } catch (e) {
    console.warn(`[guard] ${place}: check failed, text let through:`, String((e as Error)?.message ?? e).slice(0, 100));
    return { ok: true, via: 'error' };
  } finally { clearTimeout(timer); }
}
