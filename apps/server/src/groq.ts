// Groq: fast text and tool calling (the tutor agent, explanations, the quiz, the child-safe check). Groq's API is
// OpenAI-compatible, so this is plain fetch: streamed chat with tool calls, and short JSON answers.
import { config, type GroqKey } from './config.js';
import { extractJson } from './gemini.js';

const URL = 'https://api.groq.com/openai/v1/chat/completions';

export type ToolCall = { id: string; name: string; arguments: string };
export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[] }
  | { role: 'tool'; tool_call_id: string; content: string };
export type ToolDef = { type: 'function'; function: { name: string; description: string; parameters: object } };

export type ChatOptions = {
  model: GroqKey;
  messages: ChatMessage[];
  tools?: ToolDef[];
  /** 'auto' (default with tools), 'required', 'none', or one tool by name */
  toolChoice?: 'auto' | 'required' | 'none' | { name: string };
  maxTokens?: number;
  temperature?: number;
  json?: boolean;
  signal?: AbortSignal;
  label?: string;
};

function body(opts: ChatOptions, modelId: string, stream: boolean) {
  const m = config.groq[opts.model];
  return JSON.stringify({
    model: modelId,
    messages: opts.messages,
    stream,
    max_completion_tokens: opts.maxTokens ?? 1200,
    temperature: opts.temperature ?? 0.4,
    ...(modelId.startsWith('openai/gpt-oss') ? { reasoning_effort: m.thinking === 'high' ? 'high' : m.thinking === 'medium' ? 'medium' : 'low' } : {}),
    ...(opts.tools?.length ? {
      tools: opts.tools,
      tool_choice: typeof opts.toolChoice === 'object' ? { type: 'function', function: { name: opts.toolChoice.name } } : (opts.toolChoice ?? 'auto'),
      parallel_tool_calls: false,
    } : {}),
    ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
  });
}

async function post(opts: ChatOptions, stream: boolean): Promise<{ res: Response; modelId: string }> {
  if (!config.groqKey) throw new Error('GROQ_API_KEY is not set: put it in apps/server/.env.local');
  const m = config.groq[opts.model];
  const send = (modelId: string) => fetch(URL, { method: 'POST', signal: opts.signal, headers: { authorization: `Bearer ${config.groqKey}`, 'content-type': 'application/json' }, body: body(opts, modelId, stream) });
  let res = await send(m.id);
  if (res.status === 429 || res.status >= 500) {
    // busy: once more on the same model after a short wait (Groq says how long; at most 1.5 s, a student is waiting)
    const wait = Math.min(1500, Math.max(250, Number(res.headers.get('retry-after')) * 1000 || 400));
    console.warn(`[groq] ${opts.label ?? opts.model}: ${m.id} answered ${res.status}; again in ${wait} ms`);
    await new Promise((r) => setTimeout(r, wait));
    res = await send(m.id);
  }
  if (res.status === 429 || res.status >= 500 || res.status === 404) {
    // busy or gone: the fallback model, once
    console.warn(`[groq] ${opts.label ?? opts.model}: ${m.id} answered ${res.status}; switching to ${m.fallback}`);
    res = await send(m.fallback);
    if (!res.ok) throw new Error(`groq ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return { res, modelId: m.fallback };
  }
  if (!res.ok) throw new Error(`groq ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return { res, modelId: m.id };
}

/** Streamed chat. `onText` gets each piece of text as it arrives; tool calls are returned whole at the end. */
export async function chatStream(opts: ChatOptions, onText?: (piece: string) => void, onToolArgs?: (soFar: string) => void): Promise<{ text: string; toolCalls: ToolCall[]; model: string; ms: number }> {
  const t0 = Date.now();
  const { res, modelId } = await post(opts, true);
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buf = '', text = '';
  const calls: { id: string; name: string; arguments: string }[] = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') continue;
      let d: any; try { d = JSON.parse(data); } catch { continue; }
      if (d.error) throw new Error(`groq: ${d.error.message ?? JSON.stringify(d.error)}`);
      const delta = d.choices?.[0]?.delta;
      if (!delta) continue;
      if (delta.content) { text += delta.content; onText?.(delta.content); }
      for (const tc of delta.tool_calls ?? []) {
        const c = (calls[tc.index ?? 0] ??= { id: '', name: '', arguments: '' });
        if (tc.id) c.id = tc.id;
        if (tc.function?.name) c.name += tc.function.name;
        if (tc.function?.arguments) { c.arguments += tc.function.arguments; onToolArgs?.(c.arguments); }
      }
    }
  }
  return { text, toolCalls: calls.filter(Boolean).map((c, i) => ({ ...c, id: c.id || `call_${i}` })), model: modelId, ms: Date.now() - t0 };
}

/** A short JSON answer (not streamed). */
export async function chatJson<T = any>(opts: Omit<ChatOptions, 'json' | 'tools'>): Promise<{ json: T; model: string; ms: number }> {
  const t0 = Date.now();
  const { res, modelId } = await post({ ...opts, json: true }, false);
  const d: any = await res.json();
  const text = d.choices?.[0]?.message?.content ?? '';
  return { json: extractJson(text) as T, model: modelId, ms: Date.now() - t0 };
}
