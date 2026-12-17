// Finds what to run for an id: a built-in experiment (code-split, loaded now), or a planned one kept on this phone.
import { openExperiment, type Loaded } from './registry';
import { loadKeptSpec } from './planner';

export async function resolveExperiment(id: string): Promise<Loaded> {
  if (id.startsWith('plan-')) {
    const spec = loadKeptSpec(id);
    if (!spec) throw new Error('This planned experiment is no longer on the phone. Scan the chapter again.');
    const generic = await import('../experiments/generic');
    return { spec, module: generic.default };
  }
  return openExperiment(id);
}
