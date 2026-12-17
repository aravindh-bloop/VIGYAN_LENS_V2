// Quality gates: the rules a trial must pass to count. The spec lists them; a measurement module reports its metrics;
// this says which rule (if any) was broken, in the student's language.
import type { ExperimentSpec, Gate } from './spec';

export function failedGate(spec: Pick<ExperimentSpec, 'gates'>, metrics: Record<string, number>): Gate | null {
  for (const g of spec.gates) {
    const v = metrics[g.metric];
    if (v === undefined || !Number.isFinite(v)) return g;
    if ((g.min !== undefined && v < g.min) || (g.max !== undefined && v > g.max)) return g;
  }
  return null;
}
