// What a student has done in one experiment, kept on the phone so leaving the app loses nothing and the lab record can
// be opened later. Only small numbers are kept, never sensor samples.
export type Progress = { phase: number; prediction?: number; trials: Record<string, number>[]; quiz?: { right: number; of: number }; at: string };
const key = (id: string) => `vl.x.${id}`;
/** What was kept, made safe: whatever is in storage (an old version, a half-written value), the screen gets numbers and lists. */
export function loadProgress(id: string): Progress {
  const fresh: Progress = { phase: 0, trials: [], at: new Date().toISOString() };
  try {
    const v = JSON.parse(localStorage.getItem(key(id)) ?? 'null') as Partial<Progress> | null;
    if (!v || typeof v !== 'object') return fresh;
    const q = v.quiz && Number.isFinite(v.quiz.right) && Number.isFinite(v.quiz.of) ? { right: v.quiz.right, of: v.quiz.of } : undefined;
    return { phase: Number.isInteger(v.phase) && v.phase! >= 0 && v.phase! < 9 ? v.phase! : 0, prediction: Number.isFinite(v.prediction) ? v.prediction : undefined, trials: Array.isArray(v.trials) ? v.trials.filter((t) => t && typeof t === 'object') : [], quiz: q, at: typeof v.at === 'string' ? v.at : fresh.at };
  } catch { return fresh; }
}
export function saveProgress(id: string, p: Progress) { try { localStorage.setItem(key(id), JSON.stringify(p)); } catch { /* full */ } }
export function clearProgress(id: string) { try { localStorage.removeItem(key(id)); } catch { /* ok */ } }
