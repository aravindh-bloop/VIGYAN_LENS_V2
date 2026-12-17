import { describe, expect, it } from 'vitest';
import { atoms, EQUATIONS, isBalanced, pretty, show } from './chem';
import { AIR_RATIO, composition, fresh, milkiness, secondsTo, step } from './reaction';

describe('formulas and balance', () => {
  it('counts atoms with brackets', () => {
    expect(atoms('Ca(OH)2')).toEqual({ Ca: 1, O: 2, H: 2 });
    expect(atoms('Ca(HCO3)2')).toEqual({ Ca: 1, H: 2, C: 2, O: 6 });
    expect(atoms('CaCO3')).toEqual({ Ca: 1, C: 1, O: 3 });
  });
  it('all four equations (the two reactions, the fizz, respiration) are balanced, and an unbalanced one is caught', () => {
    for (const e of EQUATIONS) expect(isBalanced(e)).toBe(true);
    expect(isBalanced({ ...EQUATIONS[0]!, products: [{ coef: 2, formula: 'CaCO3' }, { coef: 1, formula: 'H2O' }] })).toBe(false);
  });
  it('shows subscripts', () => { expect(pretty('Ca(HCO3)2')).toBe('Ca(HCO₃)₂'); expect(show(EQUATIONS[0]!)).toBe('CO₂ + Ca(OH)₂ → CaCO₃ + H₂O'); expect(show(EQUATIONS[3]!)).toBe('C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O'); });
  it('rejects a bad formula', () => { expect(() => atoms('Ca-OH')).toThrow(); });
});

describe('the dose model', () => {
  it('stoichiometry: one unit of CO2 uses all the lime, the next unit clears the milk', () => {
    expect(composition(1)).toEqual({ caco3: 1, lime: 0, bicarbonate: 0 });
    expect(composition(0.5)).toEqual({ caco3: 0.5, lime: 0.5, bicarbonate: 0 });
    expect(composition(2)).toEqual({ caco3: 0, lime: 0, bicarbonate: 1 });
    expect(composition(1.5).caco3).toBeCloseTo(0.5, 9);
    expect(composition(5).caco3).toBe(0);
  });
  it('the milk rises, peaks at dose 1, and falls to clear at dose 2', () => {
    let s = fresh(); const t: number[] = [];
    for (let i = 0; i < 400; i++) { s = step(s, 'breath', 1, 0.05); t.push(s.turbidity); }
    const top = Math.max(...t), at = t.indexOf(top);
    expect(top).toBeGreaterThan(0.9);
    expect(at * 0.05).toBeGreaterThan(3.5); expect(at * 0.05).toBeLessThan(5.5);
    expect(s.stage).toBe(3); expect(s.turbidity).toBeLessThan(0.02);
    for (let i = 1; i <= at; i++) expect(t[i]!).toBeGreaterThanOrEqual(t[i - 1]! - 1e-9);
    for (let i = at + 1; i < t.length; i++) expect(t[i]!).toBeLessThanOrEqual(t[i - 1]! + 1e-9);
  });
  it('plain air is about 100 times slower', () => {
    const a = step(fresh(), 'air', 1, 10), b = step(fresh(), 'breath', 1, 10);
    expect(a.dose / b.dose).toBeCloseTo(AIR_RATIO, 9);
    expect(a.turbidity).toBeLessThan(0.1);
  });
  it('is the same in one big step or many small ones (up to the lag)', () => {
    let s = fresh(); for (let i = 0; i < 100; i++) s = step(s, 'generated', 0.8, 0.05);
    expect(s.dose).toBeCloseTo(step(fresh(), 'generated', 0.8, 5).dose, 9);
  });
  it('milkiness maps 0 → 0 and 1 → 1 and rises', () => { expect(milkiness(0)).toBe(0); expect(milkiness(1)).toBeCloseTo(1, 9); expect(milkiness(0.3)).toBeGreaterThan(0.3); });
  it('hints: seconds to the next point', () => { expect(secondsTo(fresh(), 'breath', 1)).toBeCloseTo(4, 9); expect(secondsTo(step(fresh(), 'breath', 1, 4), 'breath', 2)).toBeCloseTo(4, 9); });
  it('clamps intensity and ignores negative time', () => { expect(step(fresh(), 'breath', 5, 1).dose).toBeCloseTo(0.25, 9); expect(step(fresh(), 'breath', 1, -1).dose).toBe(0); });
});
