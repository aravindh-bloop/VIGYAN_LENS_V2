// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { loadProgress, saveProgress } from './progress';

const store = new Map<string, string>();
beforeEach(() => { store.clear(); (globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) }; });
describe('kept progress is made safe', () => {
  it('round-trips', () => { saveProgress('x', { phase: 4, prediction: 1.5, trials: [{ a: 1 }], at: 'now', quiz: { right: 2, of: 3 } }); expect(loadProgress('x')).toMatchObject({ phase: 4, prediction: 1.5, quiz: { right: 2, of: 3 } }); });
  it('garbage becomes a fresh start', () => { for (const bad of ['not json', 'null', '"text"', '[1,2]', '{"phase":"x","trials":5,"prediction":{}}', '{"phase":99}']) { store.set('vl.x.x', bad); const p = loadProgress('x'); expect(p.phase).toBe(0); expect(Array.isArray(p.trials)).toBe(true); expect(p.prediction).toBeUndefined(); } });
});
