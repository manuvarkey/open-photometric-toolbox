export type NominalSpacingToHeight = 1 | 1.25 | 1.5;
export const DEFAULT_LDT_SPACING_TO_HEIGHT = 1;

// The four-zone method and spacing options were taken from the QLumEdit project
// (eulumdatcalculate.cpp, 99961d23). See SLL Code for Lighting (2012), §12.3.3,
// Table 12.8. The published GML2 at SHR 1.50 and k=4.00 is +0.026.
const geometricMultipliers = {
  1: [
    [943, 752, 636, 510, 429, 354, 286, 258, 236, 231],
    [-317, -33, 121, 238, 275, 248, 190, 118, -6, -99],
    [145, 81, 88, 131, 202, 350, 470, 563, 684, 748],
    [-27, -16, -15, -16, -18, -15, -3, 16, 60, 107],
  ],
  1.25: [
    [1013, 893, 692, 569, 498, 355, 317, 268, 242, 234],
    [-338, -112, 151, 256, 274, 284, 184, 132, 5, -91],
    [144, 102, 65, 119, 197, 337, 471, 563, 685, 751],
    [-26, -19, -11, -14, -17, -13, -2, 16, 61, 108],
  ],
  1.5: [
    [1070, 934, 774, 591, 435, 353, 293, 279, 236, 231],
    [-340, -45, 168, 342, 420, 334, 254, 161, 26, -76],
    [133, 58, 38, 62, 141, 316, 447, 541, 679, 746],
    [-24, -11, -6, -4, -9, -9, 2, 20, 62, 109],
  ],
};

/** Estimate fractions of emitted luminaire flux reaching the reference plane directly.
 * The integrator clips at each zone boundary, including boundaries between samples.
 * The ten room indices are 0.6, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4 and 5.
 */
export function estimateEulumdatDirectRatios(
  integrate: (startGamma: number, endGamma: number) => number,
  spacing: NominalSpacingToHeight = DEFAULT_LDT_SPACING_TO_HEIGHT,
): number[] {
  const total = integrate(0, 180);
  if (!Number.isFinite(total) || total <= 0) {
    throw new Error("Cannot export EULUMDAT: positive finite luminaire flux is required to estimate direct ratios.");
  }
  const fractions = [41.4, 60, 75.5, 90].map(end => integrate(0, end) / total);
  const downwardFraction = Math.min(1, fractions[3]);
  const multipliers = geometricMultipliers[spacing];
  return multipliers[0].map((_, index) => {
    const estimate = multipliers.reduce((sum, row, zone) => sum + row[index] * fractions[zone], 0) / 1000;
    // The empirical coefficients can overshoot for narrow or near-horizontal beams.
    return Math.max(0, Math.min(downwardFraction, estimate));
  });
}
