// The tutor agent: one turn at a time. The app says which step of the experiment it is on and what it has measured;
// the model writes what the tutor says (streamed to the phone) and calls the step's tool, which the app then runs.
// The app is the director: it allows only the tool of the step it is on, so the demo flow cannot wander, while the
// model words the questions, the instructions and the explanations. Groq first; if Groq fails, Gemini with the same
// tools. All numbers come from the app's own measurements and maths.
import { TOOLS, openAiTools, type LessonPlan, type ToolName } from '@vigyan/shared';
import { chatStream } from './groq.js';
import { geminiTurn } from './gemini.js';

export type AgentStep = 'predict_direction' | 'predict_period' | 'setup' | 'show_ghost' | 'next_trial' | 'fit' | 'explain';
const STEP_TOOL: Record<AgentStep, ToolName> = {
  predict_direction: 'ask_prediction', predict_period: 'ask_prediction', setup: 'measure_motion', show_ghost: 'show_ar',
  next_trial: 'measure_motion', fit: 'fit_law', explain: 'explain',
};
const STEP_BRIEF: Record<AgentStep, string> = {
  predict_direction: 'Ask the student to predict, before any experiment: if the string is made longer, will the pendulum swing faster, slower, or the same? Call ask_prediction with type "choice" and exactly three options meaning: faster, slower, the same. Say one short warm sentence first.',
  predict_period: 'Ask the student to guess the period (time for one full swing, there and back) of a 30 cm pendulum, in seconds. Call ask_prediction with type "number" and unit "s". One short sentence first, no hints about the answer.',
  setup: 'Tell the student how to set up the first trial, in 2-3 short numbered steps: put the phone in a pouch or tie the string to it at two points so it does not spin, measure the length L from the knot at the top to the middle of the phone, pull it to the side only a little (less than 15 degrees, about a hand width), let go and keep their hands away. Then call measure_motion with duration_s 12 and the length the app says.',
  show_ghost: 'The first trial is measured. In one or two sentences, compare the student\'s predicted period with the measured one (use the numbers from the app), then call show_ar with kind "ghost" and the measured and predicted periods, to show the Prediction Ghost.',
  next_trial: 'Ask for the next trial at the length the app gives: one or two short sentences (change the string to that length, swing gently again). Then call measure_motion with duration_s 12 and that length.',
  fit: 'All trials are measured. In one sentence, say that we will now plot T against √L to find the law, then call fit_law.',
  explain: 'Everything is measured and fitted. Call explain with the student\'s predictions and the results (with numbers and units), in the chosen language.',
};

export type AgentState = {
  step: AgentStep;
  language: 'en' | 'ta';
  /** the length for the trial being set up, cm */
  length_cm?: number;
  prediction?: { direction?: string; period_s?: number };
  trials?: { length_cm: number; period_s: number; uncertainty_s: number }[];
  fit?: { relation: string; slope: number; g_estimate: number; error_pct: number; r2: number };
};

function systemPrompt(plan: LessonPlan, language: 'en' | 'ta') {
  return `You are the tutor of VIGYAN LENS, a warm science teacher guiding a school student (age 12-15) through a real pendulum experiment with their phone. The lesson: "${plan.concept}" (${plan.chapter}). ${plan.summary} Key formula: ${plan.key_formula}.
Speak ${language === 'ta' ? 'simple spoken Tamil (keep units and symbols like T, L, g, s, cm as they are)' : 'simple English'}: short sentences, everyday words, no more than about 40 words before the tool call. Never use markdown headings, never show JSON, and never invent measurements: use only the numbers the app gives you. Always call the one tool the step asks for, and put what you say to the student in its \"say\" argument.`;
}

function userPrompt(s: AgentState) {
  const facts: string[] = [];
  if (s.length_cm) facts.push(`Length for this trial: ${s.length_cm} cm.`);
  if (s.prediction?.direction) facts.push(`The student predicted a longer string swings: ${s.prediction.direction}.`);
  if (s.prediction?.period_s) facts.push(`The student guessed the period of a 30 cm pendulum: ${s.prediction.period_s} s (the formula gives ${(2 * Math.PI * Math.sqrt(0.3 / 9.8)).toFixed(2)} s).`);
  for (const [i, t] of (s.trials ?? []).entries()) facts.push(`Trial ${i + 1}: L = ${t.length_cm} cm, measured T = ${t.period_s.toFixed(3)} ± ${t.uncertainty_s.toFixed(3)} s.`);
  if (s.fit) facts.push(`Fit: ${s.fit.relation}; slope ${s.fit.slope.toFixed(3)} s/√m; g = ${s.fit.g_estimate.toFixed(2)} m/s², ${s.fit.error_pct.toFixed(1)}% from 9.8; r² = ${s.fit.r2.toFixed(3)}.`);
  return `STEP: ${s.step}\n${STEP_BRIEF[s.step]}\n\nWHAT THE APP KNOWS:\n${facts.join('\n') || '(nothing measured yet)'}`;
}

/** One agent turn. `onText` streams what the tutor says; the result is the tool call to run. */
/** The "say" argument, read out of a tool call that is still being written: what is new since last time. */
function sayStreamer(onText: (piece: string) => void) {
  let sent = 0;
  return (soFar: string) => {
    const m = /"say"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(soFar);
    if (!m) return;
    let raw = m[1]!;
    if (raw.endsWith('\\')) raw = raw.slice(0, -1); // half an escape
    let text: string;
    try { text = JSON.parse(`"${raw}"`); } catch { return; }
    if (text.length > sent) { onText(text.slice(sent)); sent = text.length; }
  };
}

export async function agentTurn(plan: LessonPlan, s: AgentState, onText: (piece: string) => void): Promise<{ text: string; tool: { name: ToolName; args: Record<string, unknown> }; model: string; ms: number }> {
  const toolName = STEP_TOOL[s.step];
  const system = systemPrompt(plan, s.language), prompt = userPrompt(s);
  let said = '';
  const say = (piece: string) => { said += piece; onText(piece); };
  try {
    const r = await chatStream({ model: 'agent', label: `agent-${s.step}`, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }], tools: openAiTools([toolName]), toolChoice: { name: toolName }, maxTokens: 900 }, say, sayStreamer(say));
    const call = r.toolCalls.find((c) => c.name === toolName);
    let args: Record<string, unknown> = {};
    try { args = call ? JSON.parse(call.arguments || '{}') : {}; } catch { /* the app fills in what it needs */ }
    // the words came all at once (not streamed as the arguments were written): send them now
    if (!said && typeof args.say === 'string') say(args.say);
    return { text: said, tool: { name: toolName, args }, model: r.model, ms: r.ms };
  } catch (e: any) {
    console.warn(`[agent] Groq failed (${String(e?.message).slice(0, 140)}); Gemini takes the turn`);
    const spec = TOOLS.find((t) => t.name === toolName)!;
    said = '';
    const r = await geminiTurn({ system, prompt, tools: [spec], toolName, onText: say });
    const args = r.toolCall?.args ?? {};
    if (!said && typeof args.say === 'string') say(args.say);
    return { text: said, tool: { name: toolName, args }, model: r.model, ms: r.ms };
  }
}

/** A streamed explanation: the prediction against the result for the pendulum, or the page's idea for any other
 *  lesson. Groq first, then Gemini. */
export async function explain(plan: LessonPlan, input: { language: 'en' | 'ta'; prediction?: string; result?: string; verdict?: string }, onText: (piece: string) => void): Promise<{ model: string; ms: number }> {
  const lang = input.language === 'ta' ? 'simple spoken Tamil (keep units and symbols like T, L, g, s, cm, m/s² as they are)' : 'simple English';
  const system = input.result
    ? `You are the tutor of VIGYAN LENS. A school student (12-15) just did a real pendulum experiment with their phone. In ${lang}, in 110-150 words: say whether their prediction matched the measurement exactly as the VERDICT says (never contradict it, and never mention the words \"verdict\" or \"app\": just say it naturally to the student), with the exact numbers given, explain WHY a longer pendulum swings slower (gravity's pull along the arc is the same but the bob has a longer path; T grows with √L, so 4× the length gives 2× the period), add one sentence on why the weight of the bob does not change the period (gravity pulls a heavier bob harder, but it is equally harder to move), and say what their value of g means. Warm, concrete, no markdown headings, at most 3 short paragraphs. Never invent numbers.`
    : `You are the tutor of VIGYAN LENS. Explain this textbook idea to a school student (12-15) in ${lang}, in 80-120 words: what it means, one everyday example, and what the formula says (if there is one). Warm and concrete, no markdown headings. Use only standard school science.`;
  const prompt = `LESSON: ${plan.concept} (${plan.chapter}). ${plan.summary}\nFormula: ${plan.key_formula || 'none'}\nFacts: ${plan.facts.join(' | ')}${input.prediction ? `\nSTUDENT'S PREDICTION: ${input.prediction}` : ''}${input.result ? `\nMEASURED RESULT: ${input.result}` : ''}${input.verdict ? `\nVERDICT (computed by the app): ${input.verdict}` : ''}`;
  try {
    const r = await chatStream({ model: 'agent', label: 'explain', messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }], maxTokens: 1200 }, onText);
    if (!r.text.trim()) throw new Error('empty explanation');
    return { model: r.model, ms: r.ms };
  } catch (e: any) {
    console.warn(`[explain] Groq failed (${String(e?.message).slice(0, 140)}); Gemini explains`);
    const r = await geminiTurn({ system, prompt, onText, maxTokens: 900 });
    return { model: r.model, ms: r.ms };
  }
}
