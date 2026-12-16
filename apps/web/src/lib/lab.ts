// The pendulum experiment's state for one lesson: the student's predictions, the trials measured, the fit. Kept on the
// phone (localStorage), so leaving the app for a moment loses nothing, and the lab record can be opened later.
import { create } from 'zustand';
import type { Trial } from '@vigyan/shared';
import type { PeriodOk } from '../physics/period';
import { fitLaw } from '../physics/fit';

export type LabStep = 'predict_direction' | 'predict_period' | 'guide' | 'setup' | 'measuring' | 'result' | 'ghost' | 'fit' | 'explain' | 'done';
export type TrialRecord = Trial & { swings: number; amplitude_deg: number; source: PeriodOk['source']; warning?: string; simulated?: boolean; at: string };

/** The lengths of the three trials: the first matches the length of the period guess, then a shorter and a longer one. */
export const TRIAL_LENGTHS = [30, 20, 60];
export const PREDICTION_LENGTH = 30;

export type LabData = {
  lessonId: string;
  step: LabStep;
  language: 'en' | 'ta';
  prediction: { direction?: string; period_s?: number };
  trials: TrialRecord[];
  lengthCm: number;
  startedAt: string;
  /** stages the student has finished: learn, guide, ghost, explain, quiz, record */
  done: Record<string, boolean>;
};
type LabStore = LabData & {
  open: (lessonId: string) => void;
  set: (patch: Partial<LabData>) => void;
  addTrial: (t: TrialRecord) => void;
  restart: () => void;
  mark: (stage: string) => void;
};

const keyOf = (id: string) => `vl.lab.${id}`;
const fresh = (lessonId: string, language: 'en' | 'ta' = 'en', done: Record<string, boolean> = {}): LabData => ({ lessonId, step: 'predict_direction', language, prediction: {}, trials: [], lengthCm: TRIAL_LENGTHS[0]!, startedAt: new Date().toISOString(), done });
export function loadLab(id: string): LabData | null { try { const v = localStorage.getItem(keyOf(id)); return v ? { done: {}, ...JSON.parse(v) } : null; } catch { return null; } }
function save(d: LabData) { try { const { lessonId, step, language, prediction, trials, lengthCm, startedAt, done } = d; localStorage.setItem(keyOf(lessonId), JSON.stringify({ lessonId, step: step === 'measuring' ? 'setup' : step, language, prediction, trials, lengthCm, startedAt, done })); } catch { /* full */ } }

export const useLab = create<LabStore>((set, get) => ({
  ...fresh(''),
  open(lessonId) {
    if (get().lessonId === lessonId) return;
    const lang = (() => { try { return localStorage.getItem('vl.lang') === 'ta' ? 'ta' : 'en'; } catch { return 'en'; } })() as 'en' | 'ta';
    set(loadLab(lessonId) ?? fresh(lessonId, lang));
  },
  set(patch) { set(patch); save(get()); },
  addTrial(t) { set({ trials: [...get().trials.filter((x) => x.length_cm !== t.length_cm), t].sort((a, b) => a.length_cm - b.length_cm) }); save(get()); },
  restart() { const d = fresh(get().lessonId, get().language, { learn: !!get().done.learn }); set(d); save(d); },
  mark(stage) { if (get().done[stage]) return; set({ done: { ...get().done, [stage]: true } }); save(get()); },
}));

/** The next length to measure, or null when all three are done. */
export function nextLength(trials: Trial[]): number | null {
  const done = new Set(trials.map((t) => Math.round(t.length_cm)));
  return TRIAL_LENGTHS.find((l) => !done.has(l)) ?? null;
}
export const labFit = (trials: Trial[]) => fitLaw(trials);
