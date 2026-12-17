// Guided Demo Mode: plays an experiment from the first phase to the lab record by itself, with the experiment's own
// simulated sensor data at its real speed, no network, and a seeded random generator so every run looks the same. It
// drives the real screen (it clicks the real buttons), so a screen recording shows exactly what a student would see.
// Only reachable with the developer flag (seven taps on the home screen's logo, or ?dev).
import type { ExperimentSpec } from './spec';
import type { MeasureState } from './module';

export const REEL = ['magnet', 'ph', 'pulse', 'dice']; // one highlight from each subject
export const nextInReel = (id: string) => REEL[REEL.indexOf(id) + 1] ?? null;
export type Step = { at: number; do: string };
/** For each experiment: what happens during each trial of the measuring phase (ms after Start), and which parameter values to use. */
export const SCRIPTS: Record<string, { trials: { params?: Record<string, number>; steps: Step[]; until?: { trials: number; stopAfter?: number } }[]; maxMs?: number }> = {
  pendulum: { trials: [{ params: { length: 30 }, steps: [] }, { params: { length: 20 }, steps: [] }] },
  magnet: { trials: [{ steps: [{ at: 12000, do: 'stop' }] }], maxMs: 30000 },
  ph: { trials: [{ steps: [{ at: 2500, do: 'white' }, { at: 7500, do: 'lock' }] }, { steps: [{ at: 2500, do: 'white' }, { at: 13500, do: 'lock' }] }] },
  pulse: { trials: [{ steps: [] }, { steps: [] }] },
  clinometer: { trials: [{ params: { distance: 10 }, steps: [{ at: 2500, do: 'lock' }] }] },
  dice: { trials: [{ steps: [{ at: 1500, do: 'fast' }, { at: 2500, do: 'roll' }, { at: 3500, do: 'fast' }, { at: 5000, do: 'stop' }] }] },
  sound: { trials: [{ steps: [{ at: 5200, do: 'stop' }] }, { steps: [{ at: 5200, do: 'stop' }] }] },
  speedtrap: { trials: [{ params: { distance: 2 }, steps: [], until: { trials: 2, stopAfter: 800 } }], maxMs: 40000 },
  fizz: { trials: [{ params: { ml: 20 }, steps: [] }, { params: { ml: 40 }, steps: [] }], maxMs: 120000 },
  breathing: { trials: [{ steps: [{ at: 34000, do: 'stop' }] }], maxMs: 60000 },
  reactions: { trials: [{ params: { reaction: 1 }, steps: [{ at: 1500, do: 'react' }, { at: 5500, do: 'reset' }, { at: 5800, do: 'param:reaction:2' }, { at: 6500, do: 'react' }, { at: 10500, do: 'stop' }] }] },
  leaf: { trials: [{ params: { frame: 25 }, steps: [{ at: 1500, do: 'capture' }] }] },
  anglesum: { trials: [{ steps: [{ at: 3200, do: 'lock' }, { at: 6400, do: 'lock' }, { at: 9600, do: 'lock' }, { at: 12800, do: 'lock' }] }], maxMs: 25000 },
};

/** mulberry32: a small seeded generator. Returns a function that puts the real Math.random back. */
export function seedRandom(seed: number): () => void {
  const real = Math.random; let a = seed >>> 0;
  Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return () => { Math.random = real; };
}

export type Ctl = {
  spec: ExperimentSpec; minTrials: number; highlight: boolean; phaseIndex(): number; go(i: number): void; state(): MeasureState;
  start(): Promise<void>; stop(): void; poke(id: string): void; setParam(key: string, v: number): void; click(sel: string): void; cancelled(): boolean; finished(): void;
};
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Reading time for a tutor line: long enough to read, never tedious. */
export const readMs = (text: string, highlight: boolean) => (highlight ? 1600 : Math.min(9000, Math.max(2800, text.length * 38)));

export async function play(c: Ctl): Promise<void> {
  const { spec } = c, script = SCRIPTS[spec.id] ?? { trials: [{ steps: [] }] };
  const ok = () => !c.cancelled();
  const wait = async (ms: number) => { const end = Date.now() + ms; while (ok() && Date.now() < end) await sleep(80); };
  const phase = () => spec.phases[c.phaseIndex()]!;
  const advance = async () => { c.click('.lab-nav .btn.primary'); await wait(450); };
  for (let guard = 0; guard < 12 && ok(); guard++) {
    const p = phase();
    switch (p.id) {
      case 'learn': case 'compare': case 'analyse': case 'explain': await wait(readMs(p.script.en, c.highlight)); await advance(); break;
      case 'predict': {
        await wait(readMs(p.script.en, c.highlight) * 0.6);
        if (p.ask?.kind === 'choice') c.click(`.opt:nth-child(${(p.ask.right ?? 0) + 1})`); else if (p.ask?.kind === 'number') { c.click('.stepper button:last-of-type'); await wait(250); c.click('.stepper button:last-of-type'); }
        await wait(900); await advance(); break;
      }
      case 'setup': { await wait(c.highlight ? 900 : 2200); const sw = document.querySelector<HTMLInputElement>('.switch input'); if (sw && !sw.checked) sw.click(); await wait(500); await advance(); break; }
      case 'measure': {
        for (let t = 0; ok() && c.state().trials.length < c.minTrials && t < script.trials.length + 2; t++) {
          const trial = script.trials[Math.min(t, script.trials.length - 1)]!;
          for (const [k, v] of Object.entries(trial.params ?? {})) { c.setParam(k, v); await wait(200); }
          await c.start();
          const t0 = Date.now(); const pending = [...trial.steps]; let untilHit = 0;
          while (ok() && Date.now() - t0 < (script.maxMs ?? 45000)) {
            const st = c.state().status;
            if (st === 'done' || st === 'failed') break;
            while (pending.length && Date.now() - t0 >= pending[0]!.at) {
              const s = pending.shift()!.do;
              if (s === 'stop') c.stop(); else if (s.startsWith('param:')) { const [, k, v] = s.split(':'); c.setParam(k!, Number(v)); } else c.poke(s);
            }
            if (trial.until && c.state().trials.length >= trial.until.trials) { untilHit ||= Date.now(); if (Date.now() - untilHit >= (trial.until.stopAfter ?? 0)) { c.stop(); } }
            await sleep(80);
          }
          if (c.state().status === 'running' || c.state().status === 'calibrating') c.stop();
          await wait(c.highlight ? 900 : 1600);
          if (c.state().trials.length >= c.minTrials) break;
        }
        await wait(600); await advance(); break;
      }
      case 'explore': await wait(readMs(p.script.en, c.highlight) * 0.5); await advance(); break; // free play: nothing to script
      case 'quiz': {
        const items = p.quiz ?? [];
        await wait(c.highlight ? 500 : 1500);
        for (let q = 0; q < items.length && ok(); q++) { c.click(`.opt:nth-child(${items[q]!.answer + 1})`); await wait(c.highlight ? 700 : 1600); c.click('.card .btn.primary'); await wait(350); }
        await wait(500); c.click('.card .btn.primary.big'); await wait(c.highlight ? 3500 : 6000); c.finished(); return;
      }
    }
    if (c.highlight && (phase().id === 'explore' || phase().id === 'explain')) { c.go(8); await wait(300); } // the highlight skips to the quiz
  }
}
