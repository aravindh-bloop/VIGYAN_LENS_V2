// What an experiment's code must provide, so the runner can run any of them the same way.
import type { ExperimentSpec, Lang } from './spec';
import type { SensorService } from '../sensors/service';
import type { ArScene } from '../ar/kit/scene';

/** The numbers an experiment is currently showing. Everything is plain data so the AR scene and the HUD can read it. */
export type MeasureState = {
  status: 'idle' | 'calibrating' | 'running' | 'done' | 'failed';
  /** a short line for the student (what to do now, or why the trial failed) */
  hint?: { en: string; ta: string };
  /** numbers that change continuously (the live readout) */
  live: Record<string, number>;
  /** the last finished trial's numbers (the result); gates are checked against `metrics` */
  result?: Record<string, number>;
  /** a trial series, for the graphs: one entry per trial the student has finished */
  trials: Record<string, number>[];
  /** the live signal for the graph, newest last */
  trace?: number[];
  /** named (x, y) series for the scene's graph: e.g. field strength against distance */
  series?: Record<string, { x: number; y: number }[]>;
  /** anything else a scene wants to draw (an image mask, ...) */
  extra?: Record<string, unknown>;
};

export type Measurer = {
  /** begin the trial: starts the sensors it needs */
  start(): Promise<void>;
  /** end it and release the sensors (also called on exit and on backgrounding) */
  stop(): void;
  /** the student acted (a tap, a step): measurers that need it use it */
  poke?(kind: string, value?: number): void;
  readonly state: MeasureState;
  subscribe(fn: (s: MeasureState) => void): () => void;
};

export type MeasureContext = { sensors: SensorService; spec: ExperimentSpec; lang: Lang; params: Record<string, number> };

export type ExperimentModule = {
  /** the measurement: made when the experiment opens, disposed when it closes */
  createMeasurer(ctx: MeasureContext): Measurer;
  /** the AR scene */
  createScene(spec: ExperimentSpec): ArScene;
  /** trials needed before the student may move on from the measuring phases (default 1) */
  minTrials?: number;
  /** show the live camera picture (with a square on the patch being read) while measuring */
  preview?: 'camera';
  /** a param (percent of the picture's height) that sets the side of a square frame shown over a large camera view */
  frameParam?: string;
  /** buttons shown while measuring; a tap calls measurer.poke(id) (e.g. "+1 cm") */
  actions?: { id: string; label: { en: string; ta: string } }[];
  /** show the params as sliders while measuring (planned experiments move through a model with them) */
  liveParams?: boolean;
  /** inputs the student sets in the setup phase (a distance, a length): shown as steppers by the runner */
  params?: { key: string; label: { en: string; ta: string }; unit: string; min: number; max: number; step: number; start: number }[];
  /** the sentence on the lab record: results in words */
  record(state: MeasureState, lang: Lang): string[];
};
