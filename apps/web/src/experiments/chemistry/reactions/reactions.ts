// The reactions the Reaction Builder can run, as data. Molecule shapes are drawn for clarity (bond lengths in arbitrary
// units, ionic compounds shown with a line between the ions), not as exact geometry. The atom counts on both sides are
// computed from the molecules, never typed in, and a test checks every reaction is balanced.
export type El = 'H' | 'O' | 'Na' | 'Cl' | 'C';
export type Mol = { formula: string; atoms: { el: El; x: number; y: number; z?: number }[]; bonds: [number, number, number?][] };
export type Reaction = { id: string; title: { en: string; ta: string }; equation: string; reactants: { mol: Mol; n: number }[]; products: { mol: Mol; n: number }[]; note: { en: string; ta: string } };

export const CPK: Record<El, { color: string; radius: number }> = {
  H: { color: '#f5f7fa', radius: 0.26 }, O: { color: '#ff3b30', radius: 0.44 }, Na: { color: '#a855f7', radius: 0.58 }, Cl: { color: '#22c55e', radius: 0.52 }, C: { color: '#9aa4b2', radius: 0.4 },
};

const HCl: Mol = { formula: 'HCl', atoms: [{ el: 'H', x: -0.65, y: 0 }, { el: 'Cl', x: 0.65, y: 0 }], bonds: [[0, 1]] };
const NaOH: Mol = { formula: 'NaOH', atoms: [{ el: 'Na', x: -1.3, y: 0 }, { el: 'O', x: 0.35, y: 0 }, { el: 'H', x: 1.2, y: 0 }], bonds: [[0, 1], [1, 2]] };
const NaCl: Mol = { formula: 'NaCl', atoms: [{ el: 'Na', x: -0.95, y: 0 }, { el: 'Cl', x: 0.95, y: 0 }], bonds: [[0, 1]] };
const H2O: Mol = { formula: 'H₂O', atoms: [{ el: 'O', x: 0, y: 0.25 }, { el: 'H', x: -0.75, y: -0.35 }, { el: 'H', x: 0.75, y: -0.35 }], bonds: [[0, 1], [0, 2]] };
const H2: Mol = { formula: 'H₂', atoms: [{ el: 'H', x: -0.38, y: 0 }, { el: 'H', x: 0.38, y: 0 }], bonds: [[0, 1]] };
const O2: Mol = { formula: 'O₂', atoms: [{ el: 'O', x: -0.6, y: 0 }, { el: 'O', x: 0.6, y: 0 }], bonds: [[0, 1, 2]] };
const C: Mol = { formula: 'C', atoms: [{ el: 'C', x: 0, y: 0 }], bonds: [] };
const CO2: Mol = { formula: 'CO₂', atoms: [{ el: 'O', x: -1.25, y: 0 }, { el: 'C', x: 0, y: 0 }, { el: 'O', x: 1.25, y: 0 }], bonds: [[0, 1, 2], [1, 2, 2]] };

export const REACTIONS: Reaction[] = [
  { id: 'neutralisation', title: { en: 'Acid + base: HCl + NaOH', ta: 'அமிலம் + காரம்: HCl + NaOH' }, equation: 'HCl + NaOH → NaCl + H₂O', reactants: [{ mol: HCl, n: 1 }, { mol: NaOH, n: 1 }], products: [{ mol: NaCl, n: 1 }, { mol: H2O, n: 1 }],
    note: { en: 'The hydrogen of the acid joins the OH of the base to make water; the sodium and chlorine make common salt.', ta: 'அமிலத்தின் ஹைட்ரஜன், காரத்தின் OH உடன் சேர்ந்து நீர்; சோடியமும் குளோரினும் சேர்ந்து சாதாரண உப்பு.' } },
  { id: 'water', title: { en: 'Making water: H₂ + O₂', ta: 'நீர் உருவாக்கம்: H₂ + O₂' }, equation: '2 H₂ + O₂ → 2 H₂O', reactants: [{ mol: H2, n: 2 }, { mol: O2, n: 1 }], products: [{ mol: H2O, n: 2 }],
    note: { en: 'Two hydrogen molecules and one oxygen molecule make two water molecules. Count the atoms: four H and two O on each side.', ta: 'இரு ஹைட்ரஜன் மூலக்கூறுகளும் ஓர் ஆக்சிஜன் மூலக்கூறும் சேர்ந்து இரு நீர் மூலக்கூறுகள். அணுக்களை எண்ணுங்கள்: இருபுறமும் நான்கு H, இரண்டு O.' } },
  { id: 'co2', title: { en: 'Burning carbon: C + O₂', ta: 'கார்பன் எரிதல்: C + O₂' }, equation: 'C + O₂ → CO₂', reactants: [{ mol: C, n: 1 }, { mol: O2, n: 1 }], products: [{ mol: CO2, n: 1 }],
    note: { en: 'Carbon burns in oxygen to make carbon dioxide, the gas in the fizz of a soft drink and in our breath.', ta: 'கார்பன் ஆக்சிஜனில் எரிந்து கார்பன் டை ஆக்சைடு தரும்; குளிர்பான குமிழ்களிலும் நம் மூச்சிலும் உள்ள வாயு.' } },
];

export type Counts = Partial<Record<El, number>>;
export function countAtoms(side: { mol: Mol; n: number }[]): Counts {
  const c: Counts = {};
  for (const { mol, n } of side) for (const a of mol.atoms) c[a.el] = (c[a.el] ?? 0) + n;
  return c;
}
export const balanced = (r: Reaction) => { const a = countAtoms(r.reactants), b = countAtoms(r.products), els = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<El>; return [...els].every((e) => (a[e] ?? 0) === (b[e] ?? 0)); };
export const formatCounts = (c: Counts) => (['H', 'C', 'O', 'Na', 'Cl'] as El[]).filter((e) => c[e]).map((e) => `${e} ${c[e]}`).join('  ');

export type Placed = { el: El; x: number; y: number; z: number; mol: number };
export type Layout = { atoms: Placed[]; bonds: { a: number; b: number; order: number }[] };
/** Molecules laid out in a row, `gap` apart, centred on x = 0. */
export function layoutSide(side: { mol: Mol; n: number }[], gap = 3.3): Layout {
  const mols = side.flatMap(({ mol, n }) => Array.from({ length: n }, () => mol));
  const atoms: Placed[] = [], bonds: Layout['bonds'] = [];
  mols.forEach((m, k) => {
    const cx = (k - (mols.length - 1) / 2) * gap, base = atoms.length;
    m.atoms.forEach((a) => atoms.push({ el: a.el, x: cx + a.x, y: a.y, z: a.z ?? 0, mol: k }));
    m.bonds.forEach(([a, b, o]) => bonds.push({ a: base + a, b: base + b, order: o ?? 1 }));
  });
  return { atoms, bonds };
}
/** Which product atom each reactant atom becomes: the same element, in order. Every atom has exactly one partner. */
export function pairAtoms(from: Layout, to: Layout): number[] {
  const free = new Map<El, number[]>();
  to.atoms.forEach((a, j) => free.set(a.el, [...(free.get(a.el) ?? []), j]));
  return from.atoms.map((a) => { const q = free.get(a.el); const j = q?.shift(); if (j === undefined) throw new Error(`no ${a.el} atom to receive`); return j; });
}
