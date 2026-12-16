// One real call to each key, through the server's own code: Gemini reads the bundled pendulum page, Groq makes a tool
// call (streamed). Run: pnpm --filter @vigyan/server check
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../src/config.js';
import { generateJson, imagePart } from '../src/gemini.js';
import { chatStream } from '../src/groq.js';

const page = fs.readFileSync(path.resolve(import.meta.dirname, '../../web/public/demo/pendulum-page.jpg'));
let ok = true;

try {
  const r = await generateJson<any>({ model: 'plan', system: 'Read this school textbook page. Return JSON {"concept":"...","key_formula":"..."}.', parts: [imagePart(page), { text: 'Go.' }], maxTokens: 200, mediaResolution: 'low', label: 'check' });
  console.log(`Gemini  ${r.usage.model}: ${r.usage.ms} ms (first piece ${r.usage.ttfbMs} ms) → ${JSON.stringify(r.json)}`);
} catch (e: any) { ok = false; console.error(`Gemini  ${config.gemini.plan.id} FAILED: ${e?.message}`); }

try {
  const r = await chatStream({
    model: 'agent', label: 'check',
    messages: [{ role: 'system', content: 'You are a physics tutor. Use the tool.' }, { role: 'user', content: 'Ask me to predict how the period of a pendulum changes with length.' }],
    tools: [{ type: 'function', function: { name: 'ask_prediction', description: 'Ask the student for a prediction', parameters: { type: 'object', properties: { question: { type: 'string' }, type: { type: 'string', enum: ['choice', 'number'] } }, required: ['question', 'type'] } } }],
    toolChoice: 'required',
  });
  console.log(`Groq    ${r.model}: ${r.ms} ms → ${r.toolCalls.map((c) => `${c.name}(${c.arguments})`).join(', ') || r.text}`);
  if (!r.toolCalls.length) { ok = false; console.error('Groq    no tool call'); }
} catch (e: any) { ok = false; console.error(`Groq    ${config.groq.agent.id} FAILED: ${e?.message}`); }

process.exit(ok ? 0 : 1);
