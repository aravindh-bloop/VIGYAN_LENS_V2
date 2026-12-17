// Runs six different chapters through the real planner (the same code as POST /api/experiments/plan) and prints, for each:
// whether the spec is valid, how long it took, which path produced it (Groq, Gemini, a built-in match, the scripted
// fallback) and how many attempts it needed. It uses the live models, so it needs BOTH keys and the internet; without them
// it does nothing (it never pretends). Run from the server folder so the keys in apps/server/.env.local are found:
//
//     cd apps/server && pnpm exec tsx ../../scripts/planner-live-check.mjs
//
// Not run in Round 2: there were no keys on the machine. Whoever runs it first should paste the table into PERF.md.
import '../apps/server/src/env.ts';
import { config } from '../apps/server/src/config.ts';
import { guardWords } from '../apps/server/src/guard.ts';
import { planExperiment } from '../apps/server/src/experiments.ts';
import { validateSpec } from '../packages/shared/src/index.ts';

if (!config.geminiKey || !config.groqKey) {
  console.error(`Not running: ${!config.geminiKey ? 'GEMINI_API_KEY ' : ''}${!config.groqKey ? 'GROQ_API_KEY ' : ''}missing. Put both in apps/server/.env.local.`);
  process.exit(2);
}
const CHAPTERS = [
  { subject: 'physics (Tamil)', text: 'ஒளி ஒரு ஊடகத்திலிருந்து மற்றொன்றுக்குச் செல்லும்போது ஒளி விலகல் எப்படி நடக்கிறது' },
  { subject: 'chemistry', text: 'Rusting of iron: why iron rusts and what conditions it needs' },
  { subject: 'biology', text: 'Photosynthesis: how green leaves make food using sunlight, water and carbon dioxide' },
  { subject: 'maths', text: 'Area of a circle and how it grows when the radius doubles' },
  { subject: 'odd: not science (history)', text: 'The French Revolution of 1789 and its causes' },
  { subject: 'odd: not science (Tamil)', text: 'பொங்கல் பண்டிகை எவ்வாறு கொண்டாடப்படுகிறது' },
];
const pad = (s, n) => String(s).padEnd(n).slice(0, n);
console.log(`${pad('chapter', 28)} ${pad('valid', 6)} ${pad('ms', 6)} ${pad('via', 9)} tries  built-in  title / problems`);
let bad = 0;
for (const c of CHAPTERS) {
  const t0 = Date.now(); let line;
  try {
    const verdict = await guardWords(c.text, 'concept');
    if (!verdict.ok) { console.log(`${pad(c.subject, 28)} ${pad('-', 6)} ${pad(Date.now() - t0, 6)} ${pad('guard', 9)}   -    -         refused by the child-safe check: ${verdict.message}`); continue; }
    const r = await planExperiment({ text: c.text });
    const problems = r.spec ? validateSpec(r.spec) : [];
    const ta = r.spec ? r.spec.phases.filter((p) => p.script.ta && p.script.ta !== p.script.en).length : 0;
    const valid = r.builtin ? 'built-in' : problems.length === 0 ? 'yes' : 'NO'; if (valid === 'NO') bad++;
    line = `${pad(c.subject, 28)} ${pad(valid, 6)} ${pad(Date.now() - t0, 6)} ${pad(r.via ?? '?', 9)} ${pad(r.attempts ?? '-', 5)}  ${pad(r.builtin ?? '-', 9)} ${r.spec ? `${r.spec.title.en} (${r.spec.generic?.kind}, Tamil differs from English in ${ta}/9 phases)${problems.length ? ' PROBLEMS: ' + problems.slice(0, 2).join('; ') : ''}` : (r.poor ?? '')}${r.fallback ? '  [scripted fallback fired]' : ''}`;
  } catch (e) { bad++; line = `${pad(c.subject, 28)} ERROR  ${pad(Date.now() - t0, 6)} ${String(e?.message ?? e).slice(0, 100)}`; }
  console.log(line);
}
console.log(bad ? `${bad} problem(s).` : 'All specs valid.');
process.exit(bad ? 1 : 0);
