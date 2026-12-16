// Settings for the server: the two API keys, the port, and which model does which job.
import './env.js';

export type Thinking = 'minimal' | 'low' | 'medium' | 'high';
/** One job's model: its id, a second id to try when the first fails, and how much it should think. */
export type ModelSpec = { id: string; fallback: string; thinking?: Thinking };

const LEVELS: readonly string[] = ['minimal', 'low', 'medium', 'high'];

/** A job's model; the environment can swap it with <PREFIX>_MODEL, <PREFIX>_FALLBACK and <PREFIX>_THINKING. */
function spec(prefix: string, id: string, fallback: string, thinking: Thinking): ModelSpec {
  const asked = (process.env[`${prefix}_THINKING`] ?? '').toLowerCase();
  return {
    id: process.env[`${prefix}_MODEL`] || id,
    fallback: process.env[`${prefix}_FALLBACK`] || fallback,
    thinking: LEVELS.includes(asked) ? (asked as Thinking) : thinking,
  };
}

// Keys are copied out once and then removed from the environment, so no library can find them on its own.
const geminiKey = process.env.GEMINI_API_KEY ?? '';
const groqKey = process.env.GROQ_API_KEY ?? '';
for (const name of ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GROQ_API_KEY']) delete process.env[name];

export const config = {
  geminiKey,
  groqKey,
  port: Number(process.env.PORT) || 8080,
  dataDir: process.env.DATA_DIR || '.data',
  publicBase: process.env.PUBLIC_BASE || '',
  gemini: {
    plan: spec('PLAN', 'gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'minimal'),
    live: spec('LIVE', 'gemini-3.8-live', 'gemini-3.1-flash-live-preview', 'minimal'),
  },
  groq: {
    agent: spec('AGENT', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'low'),
    fast: spec('FAST', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'low'),
  },
  voices: { narrator: { en: 'Kore', ta: 'Kore' } as Record<string, string> },
};
export type GeminiKey = keyof typeof config.gemini;
export type GroqKey = keyof typeof config.groq;
