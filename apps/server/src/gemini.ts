// Gemini (Google AI Studio key): structured JSON generation, and a plain streamed turn that can call one tool.
import { GoogleGenAI, type Part } from '@google/genai';
import { config, type GeminiKey, type Thinking } from './config.js';

export type { Thinking };

let client: GoogleGenAI | undefined;
export function gemini(): GoogleGenAI {
  if (!config.geminiKey) throw new Error('GEMINI_API_KEY is not set: put it in apps/server/.env.local');
  return (client ??= new GoogleGenAI({ apiKey: config.geminiKey }));
}

export const imagePart = (bytes: Buffer, mime = 'image/jpeg'): Part => ({ inlineData: { data: bytes.toString('base64'), mimeType: mime } });

/** Not every model takes every thinking level; ask for one and get the nearest the model accepts. */
function levelFor(modelId: string, wanted: Thinking): string {
  const noMinimal = modelId.startsWith('gemini-4-') || modelId.includes('-pro') || modelId === 'gemini-3.8-flash';
  return (wanted === 'minimal' && noMinimal ? 'low' : wanted).toUpperCase();
}
/** Models that think spend the same token budget as the answer, so give them room on top of what the answer needs. */
const thinkingHeadroom = (modelId: string, wanted: Thinking) =>
  modelId.startsWith('gemini-4-') ? ({ LOW: 2000, MEDIUM: 6000, HIGH: 16000 } as Record<string, number>)[levelFor(modelId, wanted)] ?? 32000 : 0;

/** The first JSON object in some model text. Forgives code fences, chatter around it, raw newlines inside strings and trailing commas. */
export function extractJson(text: string): any {
  const body = text.replace(/```(?:json)?/gi, '');
  const from = body.indexOf('{'), to = body.lastIndexOf('}');
  if (from < 0 || to <= from) throw new Error('no JSON object in model output');
  const raw = body.slice(from, to + 1);
  try { return JSON.parse(raw); } catch (first) {
    let out = '', inString = false, escaped = false;
    for (const ch of raw) {
      if (!inString) { out += ch; if (ch === '"') inString = true; continue; }
      if (escaped) { out += ch; escaped = false; }
      else if (ch === '\\') { out += ch; escaped = true; }
      else if (ch === '"') { out += ch; inString = false; }
      else if (ch === '\n') out += '\\n';
      else if (ch === '\t') out += '\\t';
      else if (ch !== '\r') out += ch;
    }
    try { return JSON.parse(out.replace(/,\s*([}\]])/g, '$1')); } catch { throw first; }
  }
}

export type GenJsonOptions = {
  model: GeminiKey;
  system: string;
  parts: Part[];
  schema?: object;
  maxTokens?: number;
  thinking?: Thinking;
  mediaResolution?: 'low' | 'medium' | 'high';
  temperature?: number;
  /** called with everything written so far, as it arrives */
  onText?: (soFar: string) => void;
  label?: string;
};
export type Usage = { label: string; model: string; ms: number; ttfbMs?: number; inTokens: number; outTokens: number; thoughtTokens: number };
export type GenJsonResult<T = any> = { json: T; text: string; usage: Usage };

const BUSY = /429|RESOURCE_EXHAUSTED|503|UNAVAILABLE/i;
const errText = (e: unknown) => String((e as Error)?.message ?? e);

export async function generateJson<T = any>(opts: GenJsonOptions): Promise<GenJsonResult<T>> {
  const job = config.gemini[opts.model];
  const label = opts.label ?? opts.model;
  const wanted = opts.thinking ?? job.thinking ?? 'minimal';

  const attempt = async (modelId: string): Promise<GenJsonResult<T>> => {
    const started = Date.now();
    let firstPiece: number | undefined, text = '', meta: any = null, finish = '';
    const stream = await gemini().models.generateContentStream({
      model: modelId,
      contents: [{ role: 'user', parts: opts.parts }],
      config: {
        systemInstruction: opts.system,
        responseMimeType: 'application/json',
        ...(opts.schema ? { responseSchema: opts.schema } : {}),
        maxOutputTokens: (opts.maxTokens ?? 2000) + thinkingHeadroom(modelId, wanted),
        ...(modelId.startsWith('gemini-4-') ? {} : { temperature: opts.temperature ?? 0.4 }),
        thinkingConfig: { thinkingLevel: levelFor(modelId, wanted) } as any,
        ...(opts.mediaResolution ? { mediaResolution: `MEDIA_RESOLUTION_${opts.mediaResolution.toUpperCase()}` as any } : {}),
      },
    });
    for await (const chunk of stream) {
      if (chunk.text) { firstPiece ??= Date.now() - started; text += chunk.text; opts.onText?.(text); }
      meta = chunk.usageMetadata ?? meta;
      finish = chunk.candidates?.[0]?.finishReason ? String(chunk.candidates[0].finishReason) : finish;
    }
    const usage: Usage = { label, model: modelId, ms: Date.now() - started, ttfbMs: firstPiece, inTokens: meta?.promptTokenCount ?? 0, outTokens: meta?.candidatesTokenCount ?? 0, thoughtTokens: meta?.thoughtsTokenCount ?? 0 };
    try { return { json: extractJson(text) as T, text, usage }; }
    catch (err) {
      if (finish === 'MAX_TOKENS') throw new Error(`no complete JSON in model output: cut at the token limit (${usage.outTokens} answer, ${usage.thoughtTokens} thinking)`);
      if (finish && finish !== 'STOP') throw new Error(`no complete JSON in model output: the model stopped with ${finish}`);
      throw err;
    }
  };

  try { return await attempt(job.id); }
  catch (first) {
    // a busy model gets one quick second try; after that, or when the model is gone, the fallback model answers
    if (BUSY.test(errText(first))) {
      await new Promise((r) => setTimeout(r, 250 + Math.random() * 150));
      try { return await attempt(job.id); } catch (second) { first = second; }
    }
    if (job.fallback !== job.id && (BUSY.test(errText(first)) || /not found|unsupported|404/i.test(errText(first)))) {
      console.warn(`[gemini] ${label}: ${job.id} failed (${errText(first).slice(0, 100)}); using ${job.fallback}`);
      return attempt(job.fallback);
    }
    throw first;
  }
}

export type TurnOptions = {
  system: string;
  prompt: string;
  tools?: { name: string; description: string; parameters: unknown }[];
  /** force this tool to be the one called */
  toolName?: string;
  onText?: (piece: string) => void;
  maxTokens?: number;
};
export type TurnResult = { text: string; toolCall?: { name: string; args: Record<string, unknown> }; model: string; ms: number };

/** One streamed answer as text, with at most one tool call (this backs up the Groq tutor). */
export async function geminiTurn(opts: TurnOptions): Promise<TurnResult> {
  const job = config.gemini.plan;
  const started = Date.now();
  const attempt = async (modelId: string): Promise<TurnResult> => {
    const stream = await gemini().models.generateContentStream({
      model: modelId,
      contents: [{ role: 'user', parts: [{ text: opts.prompt }] }],
      config: {
        systemInstruction: opts.system,
        maxOutputTokens: opts.maxTokens ?? 800,
        temperature: 0.4,
        thinkingConfig: { thinkingLevel: levelFor(modelId, 'minimal') } as any,
        ...(opts.tools?.length ? {
          tools: [{ functionDeclarations: opts.tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters })) }],
          toolConfig: { functionCallingConfig: opts.toolName ? { mode: 'ANY' as any, allowedFunctionNames: [opts.toolName] } : { mode: 'AUTO' as any } },
        } : {}),
      },
    });
    let text = '';
    let toolCall: TurnResult['toolCall'];
    for await (const chunk of stream) {
      if (chunk.text) { text += chunk.text; opts.onText?.(chunk.text); }
      const call = chunk.functionCalls?.[0];
      if (call?.name && !toolCall) toolCall = { name: call.name, args: (call.args ?? {}) as Record<string, unknown> };
    }
    return { text, toolCall, model: modelId, ms: Date.now() - started };
  };
  try { return await attempt(job.id); }
  catch (e) { console.warn(`[gemini] turn: ${job.id} failed (${errText(e).slice(0, 100)}); using ${job.fallback}`); return attempt(job.fallback); }
}
