// The Lime Water Lab's state: what the student predicted, what happened in each test, the stages finished. Kept on the phone.
import { create } from 'zustand';
import { LIME_CHAPTER } from './content';

export type LimeStep = 'predict1' | 'predict2' | 'prepare' | 'setup' | 'blow' | 'zoom' | 'control' | 'explain' | 'done';
export type TestKind = 'breath' | 'generated' | 'air';
export type TestRecord = { kind: TestKind; secondsToMilky?: number; secondsToClear?: number; breaths?: number; blowSeconds?: number; peak: number; simulated: boolean; at: string };
export type LimeData = {
  step: LimeStep; language: 'en' | 'ta';
  prediction: { first?: number; second?: number };
  tests: Partial<Record<TestKind, TestRecord>>;
  done: Record<string, boolean>;
  startedAt: string;
};
type Store = LimeData & { open: () => void; set: (p: Partial<LimeData>) => void; mark: (s: string) => void; addTest: (t: TestRecord) => void; restart: () => void };

const KEY = `vl.lime.${LIME_CHAPTER}`;
const lang = (): 'en' | 'ta' => { try { return localStorage.getItem('vl.lang') === 'ta' ? 'ta' : 'en'; } catch { return 'en'; } };
const fresh = (done: Record<string, boolean> = {}): LimeData => ({ step: 'predict1', language: lang(), prediction: {}, tests: {}, done, startedAt: new Date().toISOString() });
export function loadLime(): LimeData | null { try { const v = localStorage.getItem(KEY); return v ? { ...fresh(), ...JSON.parse(v) } : null; } catch { return null; } }
function save(d: LimeData) { try { const { step, language, prediction, tests, done, startedAt } = d; localStorage.setItem(KEY, JSON.stringify({ step: step === 'blow' || step === 'zoom' ? 'setup' : step, language, prediction, tests, done, startedAt })); } catch { /* full */ } }

let opened = false;
export const useLime = create<Store>((set, get) => ({
  ...fresh(),
  open() { if (opened) return; opened = true; set(loadLime() ?? fresh()); },
  set(p) { set(p); save(get()); },
  mark(s) { if (get().done[s]) return; set({ done: { ...get().done, [s]: true } }); save(get()); },
  addTest(t) { set({ tests: { ...get().tests, [t.kind]: t } }); save(get()); },
  restart() { const d = fresh({ learn: !!get().done.learn }); set(d); save(d); },
}));
