// The dose model of the Lime Water Lab (a virtual lab simulation: the numbers are a scaled model, not a measurement).
//
// Units: "dose" is carbon dioxide delivered, measured in units of what it takes to use up all the Ca(OH)2 in the tube.
//   stage 1  0 → 1   CO2 + Ca(OH)2 → CaCO3 + H2O      the white milk builds; at dose 1 all the lime is used up
//   stage 2  1 → 2   CaCO3 + CO2 + H2O → Ca(HCO3)2     the milk dissolves; at dose 2 the water is clear again
// Both steps use one CO2 for one unit, so the clearing point is exactly twice the first one (the equations say so).
// Exhaled breath is about 4% CO2 and air about 0.04%, so air is about 100 times slower.
export const AIR_RATIO = 0.01;
/** Dose per second of steady blowing at intensity 1: stage 1 takes 4 s, the whole story about 8 s (scaled for the screen). */
export const DOSE_PER_SECOND = 0.25;

export type Source = 'breath' | 'generated' | 'air';
export type LimeState = {
  dose: number;
  /** CaCO3 that exists now, 0..1 */
  caco3: number;
  /** Ca(OH)2 left, 0..1 */
  lime: number;
  /** Ca(HCO3)2 dissolved, 0..1 */
  bicarbonate: number;
  /** how milky the liquid looks, 0 (clear) .. 1 (white), follows caco3 with a little lag */
  turbidity: number;
  stage: 0 | 1 | 2 | 3;
  peak: number;
};
export const fresh = (): LimeState => ({ dose: 0, caco3: 0, lime: 1, bicarbonate: 0, turbidity: 0, stage: 0, peak: 0 });

/** What exists after a total dose (no lag). */
export function composition(dose: number) {
  const d = Math.max(0, dose);
  const caco3 = d <= 1 ? d : Math.max(0, 2 - d);
  const bicarbonate = d <= 1 ? 0 : Math.min(1, d - 1);
  return { caco3, lime: Math.max(0, 1 - d), bicarbonate };
}
/** Milkiness from the CaCO3 present: rises quickly at first, then saturates (light scattering), 0 → 0, 1 → 1. */
export const milkiness = (caco3: number) => (1 - Math.exp(-3.2 * caco3)) / (1 - Math.exp(-3.2));
const rate = (source: Source) => DOSE_PER_SECOND * (source === 'air' ? AIR_RATIO : 1);

/** Add `seconds` of CO2 of `intensity` (0..1) from `source`. Pure: returns the new state. */
export function step(s: LimeState, source: Source, intensity: number, seconds: number): LimeState {
  seconds = Math.max(0, seconds);
  const dose = s.dose + rate(source) * Math.max(0, Math.min(1, intensity)) * seconds;
  const c = composition(dose);
  const target = milkiness(c.caco3);
  // the particles take a moment to grow and to dissolve: first-order lag with a 0.6 s time constant
  const k = 1 - Math.exp(-seconds / 0.6);
  const turbidity = s.turbidity + (target - s.turbidity) * k;
  const peak = Math.max(s.peak, turbidity);
  const stage = dose >= 2 ? 3 : dose >= 1 ? 2 : dose > 0 ? 1 : 0;
  return { dose, ...c, turbidity, stage, peak };
}
/** How many seconds of blowing the stage-1 and stage-2 points are away (for hints). */
export const secondsTo = (s: LimeState, source: Source, dose: number) => Math.max(0, (dose - s.dose) / rate(source));
