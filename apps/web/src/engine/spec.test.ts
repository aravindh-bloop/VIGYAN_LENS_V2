import { describe, expect, it } from 'vitest';
import { LISTINGS, matchBuiltIn } from './registry';
import { validateSpec, type ExperimentSpec } from './spec';
import { failedGate } from './gates';

const specs = import.meta.glob('../experiments/*/*/spec.json', { eager: true, import: 'default' }) as Record<string, ExperimentSpec>;

describe('built-in experiment specs', () => {
  for (const [path, spec] of Object.entries(specs)) {
    it(`${path} is valid, bilingual and listed`, () => {
      expect(validateSpec(spec)).toEqual([]);
      expect(LISTINGS.some((l) => l.id === spec.id && l.subject === spec.subject)).toBe(true);
      expect(spec.offline).toBe(true);
      expect(path).toContain(`/${spec.subject}/${spec.id}/`);
    });
  }
  it('every listing has a spec', () => { for (const l of LISTINGS) expect(Object.values(specs).some((s) => s.id === l.id), l.id).toBe(true); });
});
describe('validator', () => {
  const good = Object.values(specs)[0]!;
  it('rejects a missing Tamil line', () => { const bad = structuredClone(good); (bad.phases[0]!.script as any).ta = ''; expect(validateSpec(bad).length).toBeGreaterThan(0); });
  it('rejects the wrong number of phases', () => { const bad = structuredClone(good); bad.phases.pop(); expect(validateSpec(bad)).toContain('phases must be exactly 9'); });
  it('rejects a quiz answer out of range', () => { const bad = structuredClone(good); bad.phases[8]!.quiz![0]!.answer = 9; expect(validateSpec(bad).join()).toContain('quiz item 1'); });
  it('rejects junk', () => { expect(validateSpec(null)).toEqual(['spec is not an object']); expect(validateSpec({}).length).toBeGreaterThan(3); });
});
describe('routing a concept to a built-in experiment', () => {
  it('matches by tags, needing two', () => {
    expect(matchBuiltIn(['magnet', 'poles', 'field'])?.id).toBe('magnet');
    expect(matchBuiltIn(['time', 'history'])).toBeNull();
  });
});
describe('gates', () => {
  const spec = { gates: [{ metric: 'snr', min: 5, message: { en: 'x', ta: 'y' } }] };
  it('passes and fails', () => { expect(failedGate(spec, { snr: 9 })).toBeNull(); expect(failedGate(spec, { snr: 2 })?.metric).toBe('snr'); expect(failedGate(spec, {})?.metric).toBe('snr'); });
});
describe('listings agree with their specs', () => {
  it('level matches and a time is given', () => { for (const l of LISTINGS) { const s = Object.values(specs).find((x) => x.id === l.id)!; expect(l.level, l.id).toBe(s.level); expect(l.minutes).toBeGreaterThan(3); expect(l.title.en, l.id).toBe(s.title.en); } });
});
