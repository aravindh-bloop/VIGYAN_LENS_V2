// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fullRecipes } from '../../../../../scripts/ar-assets/recipes';
import { basicRecipes, recipeProblems, VESSELS } from './recipes';
import { VesselShape } from '../liquids';

describe('recipes', () => {
  it('the full and the basic recipes are both valid', () => { expect(recipeProblems(fullRecipes())).toEqual([]); expect(recipeProblems(basicRecipes())).toEqual([]); });
  it('the generator is deterministic, and the committed pack is what it makes', () => {
    expect(JSON.stringify(fullRecipes())).toBe(JSON.stringify(fullRecipes()));
    const file = path.resolve(__dirname, '../../../../../apps/server/packs/lime-lab/recipes.json');
    expect(fs.readFileSync(file, 'utf8')).toBe(JSON.stringify(fullRecipes()));
  });
  it('the pack is tiny', () => { expect(fs.statSync(path.resolve(__dirname, '../../../../../apps/server/packs/lime-lab/recipes.json')).size).toBeLessThan(20_000); });
  it('graduations rise, sit inside the glass, and match the volume table (25 mL on the beaker)', () => {
    const r = fullRecipes(), b = r.vessels.beaker, shape = new VesselShape(b.inner.map(([x, y]) => [x, y] as [number, number]), b.lip);
    expect(b.grads!.length).toBe(10);
    for (let i = 1; i < b.grads!.length; i++) expect(b.grads![i]!).toBeGreaterThan(b.grads![i - 1]!);
    expect(b.grads![0]! - shape.y0).toBeCloseTo(shape.level(25, 0), 3);
    expect(b.grads!.at(-1)!).toBeLessThan(b.inner.at(-1)![1]);
    expect(shape.capacityMl).toBeGreaterThan(240); expect(shape.capacityMl).toBeLessThan(270);
  });
  it('vessel capacities are what the lab needs', () => {
    const cap = (id: (typeof VESSELS)[number]) => { const v = fullRecipes().vessels[id]; return new VesselShape(v.inner, v.lip).capacityMl; };
    expect(cap('flask')).toBeGreaterThan(250); expect(cap('tube')).toBeGreaterThan(25); expect(cap('tube')).toBeLessThan(45); expect(cap('funnel')).toBeGreaterThan(100);
  });
  it('a broken recipe is reported', () => {
    const r = fullRecipes() as any; r.vessels.tube.inner = [[0.01, 0.1], [0.01, 0.05]]; r.rack.holes = [[0, 0]]; r.lattice = [];
    expect(recipeProblems(r).length).toBeGreaterThanOrEqual(3); expect(recipeProblems(null)).toEqual(['not an object']);
  });
});
