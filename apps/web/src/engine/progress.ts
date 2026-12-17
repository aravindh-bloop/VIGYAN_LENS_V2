// What a student has done in one experiment, kept on the phone so leaving the app loses nothing and the lab record can
// be opened later. Only small numbers are kept, never sensor samples.
export type Progress = { phase: number; prediction?: number; trials: Record<string, number>[]; quiz?: { right: number; of: number }; at: string };
const key = (id: string) => `vl.x.${id}`;
export function loadProgress(id: string): Progress { try { const v = localStorage.getItem(key(id)); if (v) return JSON.parse(v) as Progress; } catch { /* none */ } return { phase: 0, trials: [], at: new Date().toISOString() }; }
export function saveProgress(id: string, p: Progress) { try { localStorage.setItem(key(id), JSON.stringify(p)); } catch { /* full */ } }
export function clearProgress(id: string) { try { localStorage.removeItem(key(id)); } catch { /* ok */ } }
