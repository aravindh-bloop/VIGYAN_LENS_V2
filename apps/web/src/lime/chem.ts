// The two equations of the Lime Water Lab, as data, with an atom-balance check done in code (so the equation shown on the
// screen is never one that was only typed in).
export type Term = { coef: number; formula: string };
export type Equation = { id: string; reactants: Term[]; products: Term[]; note: { en: string; ta: string } };

/** Count the atoms of a formula such as "Ca(OH)2" or "Ca(HCO3)2" (one level of brackets, nested allowed). */
export function atoms(formula: string): Record<string, number> {
  const stack: Record<string, number>[] = [{}];
  let i = 0;
  const num = () => { let s = ''; while (i < formula.length && /\d/.test(formula[i]!)) s += formula[i++]; return s ? Number(s) : 1; };
  while (i < formula.length) {
    const ch = formula[i]!;
    if (ch === '(') { stack.push({}); i++; }
    else if (ch === ')') { i++; const n = num(); const top = stack.pop()!; const into = stack[stack.length - 1]!; for (const [el, c] of Object.entries(top)) into[el] = (into[el] ?? 0) + c * n; }
    else if (/[A-Z]/.test(ch)) { let el = ch; i++; while (i < formula.length && /[a-z]/.test(formula[i]!)) el += formula[i++]; const n = num(); const top = stack[stack.length - 1]!; top[el] = (top[el] ?? 0) + n; }
    else throw new Error(`unexpected "${ch}" in ${formula}`);
  }
  return stack[0]!;
}
export function side(terms: Term[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of terms) for (const [el, c] of Object.entries(atoms(t.formula))) out[el] = (out[el] ?? 0) + c * t.coef;
  return out;
}
export function isBalanced(eq: Equation): boolean {
  const l = side(eq.reactants), r = side(eq.products), els = new Set([...Object.keys(l), ...Object.keys(r)]);
  return [...els].every((e) => (l[e] ?? 0) === (r[e] ?? 0));
}
export const EQ_FORM: Equation = {
  id: 'form',
  reactants: [{ coef: 1, formula: 'CO2' }, { coef: 1, formula: 'Ca(OH)2' }],
  products: [{ coef: 1, formula: 'CaCO3' }, { coef: 1, formula: 'H2O' }],
  note: { en: 'Carbon dioxide + lime water → calcium carbonate (the white milk) + water', ta: 'கார்பன் டை ஆக்சைடு + சுண்ணாம்பு நீர் → கால்சியம் கார்பனேட் (வெள்ளைப் பால்) + நீர்' },
};
export const EQ_CLEAR: Equation = {
  id: 'clear',
  reactants: [{ coef: 1, formula: 'CaCO3' }, { coef: 1, formula: 'CO2' }, { coef: 1, formula: 'H2O' }],
  products: [{ coef: 1, formula: 'Ca(HCO3)2' }],
  note: { en: 'More carbon dioxide turns the milk into calcium hydrogencarbonate, which dissolves: the water clears', ta: 'மேலும் கார்பன் டை ஆக்சைடு பாலை கால்சியம் ஹைட்ரஜன்கார்பனேட்டாக மாற்றுகிறது; அது கரைவதால் நீர் தெளிவாகிறது' },
};
/** The control test's gas: vinegar (ethanoic acid) on baking soda. */
export const EQ_SODA: Equation = {
  id: 'soda',
  reactants: [{ coef: 1, formula: 'NaHCO3' }, { coef: 1, formula: 'CH3COOH' }],
  products: [{ coef: 1, formula: 'CH3COONa' }, { coef: 1, formula: 'H2O' }, { coef: 1, formula: 'CO2' }],
  note: { en: 'Baking soda + vinegar → sodium ethanoate + water + carbon dioxide (the fizz)', ta: 'சமையல் சோடா + வினிகர் → சோடியம் எத்தனோயேட் + நீர் + கார்பன் டை ஆக்சைடு (நுரை)' },
};
/** Respiration, in the Explain stage. */
export const EQ_RESP: Equation = {
  id: 'resp',
  reactants: [{ coef: 1, formula: 'C6H12O6' }, { coef: 6, formula: 'O2' }],
  products: [{ coef: 6, formula: 'CO2' }, { coef: 6, formula: 'H2O' }],
  note: { en: 'Glucose + oxygen → carbon dioxide + water (+ energy)', ta: 'குளுக்கோஸ் + ஆக்ஸிஜன் → கார்பன் டை ஆக்சைடு + நீர் (+ ஆற்றல்)' },
};
export const EQUATIONS = [EQ_FORM, EQ_CLEAR, EQ_SODA, EQ_RESP];

const SUB = '₀₁₂₃₄₅₆₇₈₉';
/** "Ca(HCO3)2" → "Ca(HCO₃)₂" for display. */
export const pretty = (f: string) => f.replace(/\d/g, (d) => SUB[Number(d)]!);
export const show = (eq: Equation) => {
  const side = (ts: Term[]) => ts.map((t) => `${t.coef > 1 ? t.coef : ''}${pretty(t.formula)}`).join(' + ');
  return `${side(eq.reactants)} → ${side(eq.products)}`;
};
