import { describe, expect, it } from 'vitest';
import { REACTIONS, balanced, countAtoms, layoutSide, pairAtoms, formatCounts } from './reactions';

describe('reactions', () => {
  for (const r of REACTIONS) {
    it(`${r.equation} is balanced: the same atoms on both sides`, () => { expect(balanced(r)).toBe(true); expect(countAtoms(r.reactants)).toEqual(countAtoms(r.products)); });
    it(`${r.id}: every reactant atom has one product atom of the same element, and each product atom is used once`, () => {
      const a = layoutSide(r.reactants), b = layoutSide(r.products), map = pairAtoms(a, b);
      expect(map).toHaveLength(a.atoms.length); expect(new Set(map).size).toBe(b.atoms.length); expect(a.atoms.length).toBe(b.atoms.length);
      map.forEach((j, i) => expect(b.atoms[j]!.el).toBe(a.atoms[i]!.el));
    });
    it(`${r.id}: bonds refer to real atoms`, () => { for (const L of [layoutSide(r.reactants), layoutSide(r.products)]) for (const b of L.bonds) { expect(L.atoms[b.a]).toBeDefined(); expect(L.atoms[b.b]).toBeDefined(); } });
    it(`${r.id}: the written equation lists every formula`, () => { for (const side of [r.reactants, r.products]) for (const { mol } of side) expect(r.equation).toContain(mol.formula); });
  }
  it('an unbalanced reaction is caught', () => { const bad = { ...REACTIONS[1]!, reactants: [{ mol: REACTIONS[1]!.reactants[0]!.mol, n: 1 }, REACTIONS[1]!.reactants[1]!] }; expect(balanced(bad)).toBe(false); });
  it('pairing refuses a layout with a missing atom', () => { expect(() => pairAtoms(layoutSide(REACTIONS[0]!.reactants), layoutSide(REACTIONS[2]!.products))).toThrow(); });
  it('the counter text is readable', () => { expect(formatCounts(countAtoms(REACTIONS[1]!.reactants))).toBe('H 4  O 2'); });
});
