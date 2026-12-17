// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { makeDemo } from './demo';
import { buildLayout } from './layout';
import { basicRecipes } from './scene/recipes';
import { fresh } from './reaction';
import { World, type Phase, type SceneEvent } from './world';

function play(phase: Phase, secs: number, setup?: (w: World) => void) {
  const events: SceneEvent[] = [], w = new World(basicRecipes(), 0, (e) => events.push(e)), drive = makeDemo(phase);
  buildLayout(w, phase, fresh()); setup?.(w);
  const total = w.bench.totalMl(); let t = 0;
  for (let i = 0; i < secs * 60; i++) { t += 1 / 60; const p = drive(t, w); w.step(1 / 60, t * 1000, p ? [p] : []); }
  return { w, events, total };
}

describe('the demo hands run the real rules', () => {
  it('prepare: powder, stir, filter, and lime water drips into the flask (nothing lost)', () => {
    const { w, events, total } = play('prepare', 75);
    for (const e of ['powder_loaded', 'powder_added', 'stirred', 'funnel_on', 'filtered'] as SceneEvent[]) expect(events, e).toContain(e);
    const fl = w.get('flask')!.vessel!; expect(fl.ml).toBeGreaterThan(60); expect(fl.contents.props.lime).toBeGreaterThan(0.9); expect(fl.contents.props.cloud).toBeLessThan(0.1);
    expect(w.bench.totalMl()).toBeCloseTo(total, 6); expect(w.get('funnel')!.vessel!.contents.solidG).toBeGreaterThan(0.3);
  });
  it('setup: the tube goes into the rack and the straw into the tube', () => {
    const { w, events } = play('setup', 30);
    expect(events).toContain('tube_placed'); expect(events).toContain('straw_fixed'); expect(w.get('tube')!.placed).toMatch(/^rack:/); expect(w.get('straw')!.placed).toBe('tube');
  });
  it('control: the vinegar is poured into the flask of baking soda', () => {
    const { w, events, total } = play('control', 40);
    expect(events).toContain('vinegar'); expect(w.get('genflask')!.vessel!.ml).toBeGreaterThan(30); expect(w.get('bottle')!.vessel!.ml).toBeLessThan(5); expect(w.bench.totalMl()).toBeCloseTo(total, 6);
  });
});
