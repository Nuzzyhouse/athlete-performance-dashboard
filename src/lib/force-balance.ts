// CMJ concentric vs. eccentric peak force per body mass (N/kg), and the cutoffs that
// flag an athlete as low or high on both.

export const FORCE_LOW_MAX = 22; // both values at or below → low (red)
export const FORCE_HIGH_MIN = 28; // both values above → high (green)

export type ForceStatus = "low" | "high" | "middle";

export interface ForceBalance {
  concentric: number; // N/kg, 1 decimal
  eccentric: number; // N/kg, 1 decimal
  /** (concentric − eccentric) ÷ eccentric, in percent. Positive = concentric is higher. */
  diffPct: number;
  status: ForceStatus;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Works from the rounded values on purpose: an athlete shown as 22.0 counts as 22.0, and
 * the percent can be checked by hand against the two numbers on screen.
 */
export function forceBalance(concentricRaw: number, eccentricRaw: number): ForceBalance | null {
  const concentric = round1(concentricRaw);
  const eccentric = round1(eccentricRaw);
  if (!(concentric > 0) || !(eccentric > 0)) return null;

  let status: ForceStatus = "middle";
  if (concentric <= FORCE_LOW_MAX && eccentric <= FORCE_LOW_MAX) status = "low";
  else if (concentric > FORCE_HIGH_MIN && eccentric > FORCE_HIGH_MIN) status = "high";

  return { concentric, eccentric, diffPct: round1(((concentric - eccentric) / eccentric) * 100), status };
}
