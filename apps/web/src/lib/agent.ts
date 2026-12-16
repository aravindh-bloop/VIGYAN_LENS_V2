// The tutor agent, from the phone's side: ask the server for one turn (the tutor's words, streamed, and the step's
// tool call), and stream explanations. When the server cannot be reached or every AI service fails, each step has a
// written fallback, so the experiment never stops: the measurements are the phone's own either way.
import type { ToolName } from '@vigyan/shared';
import { call, ownerId, readEvents } from './api';
import { timed } from './timing';

export type AgentStep = 'predict_direction' | 'predict_period' | 'setup' | 'show_ghost' | 'next_trial' | 'fit' | 'explain';
export type AgentState = {
  step: AgentStep;
  language: 'en' | 'ta';
  length_cm?: number;
  prediction?: { direction?: string; period_s?: number };
  trials?: { length_cm: number; period_s: number; uncertainty_s: number }[];
  fit?: { relation: string; slope: number; g_estimate: number; error_pct: number; r2: number };
};
export type AgentTurn = { say: string; tool: ToolName; args: Record<string, any>; model: string; fallback: boolean };

const TA: Partial<Record<AgentStep, string>> = {
  predict_direction: 'கயிற்றை நீளமாக்கினால், ஊசல் வேகமாக ஆடுமா, மெதுவாக ஆடுமா, அல்லது அதே வேகத்தில் ஆடுமா?',
  predict_period: '30 cm நீள ஊசல் ஒரு முழு ஆட்டத்திற்கு எத்தனை வினாடிகள் எடுக்கும் என்று ஊகியுங்கள்.',
};

/** What the tutor says and does at each step when no model can be reached. */
export function fallbackTurn(s: AgentState): AgentTurn {
  const L = s.length_cm ?? 30;
  const t = (say: string, tool: ToolName, args: Record<string, any>): AgentTurn => ({ say, tool, args, model: 'offline', fallback: true });
  switch (s.step) {
    case 'predict_direction': return t(s.language === 'ta' ? TA.predict_direction! : 'Before we measure anything: what do you think?', 'ask_prediction', { type: 'choice', question: s.language === 'ta' ? TA.predict_direction! : 'If you make the string longer, will the pendulum swing faster or slower?', options: s.language === 'ta' ? ['வேகமாக', 'மெதுவாக', 'அதே வேகம்'] : ['Faster', 'Slower', 'The same'] });
    case 'predict_period': return t(s.language === 'ta' ? TA.predict_period! : 'Now a number.', 'ask_prediction', { type: 'number', unit: 's', question: s.language === 'ta' ? TA.predict_period! : 'Guess the period of a 30 cm pendulum: how many seconds for one full swing, there and back?' });
    case 'setup': return t(`1. Put the phone in a pouch (or tie the string to it at two points) so it does not spin.\n2. Make the string ${L} cm long, from the knot at the top to the middle of the phone.\n3. Pull it only a little to the side, about a hand width, let go, and keep your hands away.`, 'measure_motion', { duration_s: 12, length_cm: L });
    case 'show_ghost': return t('Here is your prediction as a ghost, swinging beside the real pendulum. Watch whether they stay together.', 'show_ar', { kind: 'ghost' });
    case 'next_trial': return t(`Great. Now change the string to ${L} cm and swing it gently again.`, 'measure_motion', { duration_s: 12, length_cm: L });
    case 'fit': return t('Now let us plot T against √L and find the law.', 'fit_law', {});
    case 'explain': return t('', 'explain', {});
  }
}

const cache = new Map<string, Promise<AgentTurn>>();
// what a turn depends on: the words for setting up a trial need only its length (so a turn asked for during the
// previous measurement is still the right one); comparing and fitting need the results
const key = (s: AgentState) => JSON.stringify(s.step === 'show_ghost' || s.step === 'fit' || s.step === 'explain'
  ? [s.step, s.language, s.prediction, s.trials, s.fit?.g_estimate]
  : [s.step, s.language, s.length_cm, s.step === 'predict_direction' || s.step === 'predict_period' ? null : s.prediction?.period_s]);

/** One turn. `onSay` gets the tutor's words as they arrive. Asked twice for the same state, it answers once. */
export function agentTurn(lessonId: string, s: AgentState, onSay?: (soFar: string) => void): Promise<AgentTurn> {
  const k = key(s);
  let p = cache.get(k);
  if (!p) {
    p = timed(`agent ${s.step}`, runTurn(lessonId, s));
    cache.set(k, p);
    p.catch(() => cache.delete(k));
  }
  return p.then((turn) => { onSay?.(turn.say); return turn; });
}
/** Ask for a turn now, while the student is busy (during a measurement), so it is ready when needed. */
export function prefetchTurn(lessonId: string, s: AgentState) { void agentTurn(lessonId, s).catch(() => {}); }

async function runTurn(lessonId: string, s: AgentState): Promise<AgentTurn> {
  try {
    const res = await call('/api/agent', { method: 'POST', headers: { 'content-type': 'application/json', 'x-owner-id': ownerId() }, body: JSON.stringify({ lessonId, state: s }), signal: AbortSignal.timeout(15000) });
    if (!res.ok || !res.body) throw new Error(`agent ${res.status}`);
    let say = '', tool: { name: ToolName; args: Record<string, any>; model: string } | null = null, failed = '';
    await readEvents<any>(res, (e) => {
      if (e.type === 'text') say += e.text;
      else if (e.type === 'tool') tool = { name: e.name, args: e.args ?? {}, model: e.model };
      else if (e.type === 'error') failed = e.message;
    });
    if (failed || !tool) throw new Error(failed || 'no tool call');
    const t = tool as { name: ToolName; args: Record<string, any>; model: string };
    const fb = fallbackTurn(s);
    // the step's tool is fixed by the app; arguments the model left out come from the written fallback
    return { say: say.trim() || fb.say, tool: fb.tool, args: { ...fb.args, ...t.args }, model: t.model, fallback: false };
  } catch (e) {
    console.warn('[agent] using the written step:', e);
    return fallbackTurn(s);
  }
}

/** A streamed explanation. Throws when it cannot be had (the card shows a retry). */
export async function streamExplanation(lessonId: string, input: { language: 'en' | 'ta'; prediction?: string; result?: string; verdict?: string }, onText: (soFar: string) => void, signal?: AbortSignal): Promise<string> {
  const res = await call('/api/explain', { method: 'POST', headers: { 'content-type': 'application/json', 'x-owner-id': ownerId() }, body: JSON.stringify({ lessonId, ...input }), signal });
  if (!res.ok || !res.body) throw new Error('The explanation is not available right now.');
  let text = '', failed = '';
  await readEvents<any>(res, (e) => { if (e.type === 'text') { text += e.text; onText(text); } else if (e.type === 'error') failed = e.message; });
  if (failed && !text) throw new Error(failed);
  return text;
}
