// Stage timings in development builds (the console); nothing in release builds.
const t0 = performance.now();
export function mark(stage: string, detail = '') {
  if (import.meta.env.DEV) console.info(`[timing] ${stage}: ${Math.round(performance.now() - t0)} ms since start${detail ? ` (${detail})` : ''}`);
}
export function timed<T>(stage: string, p: Promise<T>): Promise<T> {
  if (!import.meta.env.DEV) return p;
  const s = performance.now();
  return p.finally(() => console.info(`[timing] ${stage}: ${Math.round(performance.now() - s)} ms`));
}
