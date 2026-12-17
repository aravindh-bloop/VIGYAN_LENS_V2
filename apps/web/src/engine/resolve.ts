// Finds what to run for an id: a built-in experiment, or (later) a planned one kept on the phone.
import { openExperiment, type Loaded } from './registry';
export async function resolveExperiment(id: string): Promise<Loaded> { return openExperiment(id); }
