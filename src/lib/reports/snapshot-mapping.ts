import type {
  ValdForceFrameMetrics,
  ValdForceFrameTest,
  ValdNordBordMetrics,
  ValdNordBordTest,
  ValdTrial,
} from "@/lib/vald/client";

// How each report number is derived from VALD. Checked field-by-field against a real
// session: the CMJ and drop-jump values are the mean across trials (VALD Hub's
// default summary), NordBord/ForceFrame output is max force and time to peak force is
// the fastest rep.

export interface LR {
  left: number | null;
  right: number | null;
}

export interface CmjSnapshot {
  date: string;
  concentricImpulse: number | null; // N·s, full concentric phase
  eccentricDurationMs: number | null;
  eccentricPeakForceBm: number | null; // N/kg
  concentricPeakForceBm: number | null; // N/kg
  jumpHeightIn: number | null; // flight-time method
}

export interface DjSnapshot {
  date: string;
  jumpHeightCm: number | null; // impulse-momentum method
  rsi: number | null; // m/s (jump height / contact time)
  contactTimeMs: number | null;
}

export interface NordicSnapshot {
  date: string;
  output: LR; // N
  timeToPeak: LR; // s
}

export interface HipDirection {
  output: LR; // N
  timeToPeak: LR; // s
  rfd: LR; // N/s
}

export interface HipSnapshot {
  date: string;
  position: string | null;
  abduction: HipDirection;
  adduction: HipDirection;
  /** Adduction ÷ abduction max force; ≥ ~0.8 is the usual groin-health benchmark. */
  addAbdRatio: { both: number | null; left: number | null; right: number | null };
}

function mean(values: number[]): number | null {
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
}

/** Mean of one result key across trials, using the combined ("Trial") limb only. */
export function trialMean(trials: ValdTrial[], key: string): number | null {
  const values: number[] = [];
  for (const trial of trials) {
    const r = trial.results.find((x) => x.limb === "Trial" && x.definition.result === key);
    if (r && Number.isFinite(r.value)) values.push(r.value);
  }
  return mean(values);
}

function scale(v: number | null, factor: number): number | null {
  return v === null ? null : v * factor;
}

export function summarizeCmj(date: string, trials: ValdTrial[]): CmjSnapshot {
  return {
    date,
    concentricImpulse: trialMean(trials, "CONCENTRIC_IMPULSE"),
    eccentricDurationMs: scale(trialMean(trials, "ECCENTRIC_TIME"), 1000),
    eccentricPeakForceBm: trialMean(trials, "RELATIVE_PEAK_ECCENTRIC_FORCE"),
    concentricPeakForceBm: trialMean(trials, "RELATIVE_PEAK_CONCENTRIC_FORCE"),
    jumpHeightIn: trialMean(trials, "JUMP_HEIGHT_INCHES"),
  };
}

export function summarizeDj(date: string, trials: ValdTrial[]): DjSnapshot {
  return {
    date,
    jumpHeightCm: trialMean(trials, "JUMP_HEIGHT_IMP_MOM"),
    // The API stores RSI ×100 (the same convention as mRSI in mapping.ts).
    rsi: scale(trialMean(trials, "RSI"), 1 / 100),
    // Seconds in the API; reported in ms.
    contactTimeMs: scale(trialMean(trials, "CONTACT_TIME"), 1000),
  };
}

const pos = (v: number | null | undefined): number | null => (typeof v === "number" && v > 0 ? v : null);

export function summarizeNordic(test: ValdNordBordTest, metrics: ValdNordBordMetrics | null): NordicSnapshot {
  return {
    date: test.testDateUtc,
    output: { left: pos(test.leftMaxForce), right: pos(test.rightMaxForce) },
    timeToPeak: {
      left: pos(metrics?.leftMinTimeToMaxForceSeconds),
      right: pos(metrics?.rightMinTimeToMaxForceSeconds),
    },
  };
}

function ratio(num: number | null, den: number | null): number | null {
  return num !== null && den !== null && den > 0 ? num / den : null;
}

/** Hip AD/AB: inner pads = adduction, outer pads = abduction (see strength-mapping.ts). */
export function summarizeHip(test: ValdForceFrameTest, metrics: ValdForceFrameMetrics | null): HipSnapshot {
  const adduction: HipDirection = {
    output: { left: pos(test.innerLeftMaxForce), right: pos(test.innerRightMaxForce) },
    timeToPeak: {
      left: pos(metrics?.innerLeftMinTimeToMaxForceSeconds),
      right: pos(metrics?.innerRightMinTimeToMaxForceSeconds),
    },
    rfd: { left: pos(metrics?.innerLeftMaxRFDNewtonsPerSecond), right: pos(metrics?.innerRightMaxRFDNewtonsPerSecond) },
  };
  const abduction: HipDirection = {
    output: { left: pos(test.outerLeftMaxForce), right: pos(test.outerRightMaxForce) },
    timeToPeak: {
      left: pos(metrics?.outerLeftMinTimeToMaxForceSeconds),
      right: pos(metrics?.outerRightMinTimeToMaxForceSeconds),
    },
    rfd: { left: pos(metrics?.outerLeftMaxRFDNewtonsPerSecond), right: pos(metrics?.outerRightMaxRFDNewtonsPerSecond) },
  };

  const sum = (s: LR) => (s.left !== null && s.right !== null ? s.left + s.right : null);

  return {
    date: test.testDateUtc,
    position: test.testPositionName?.trim() || null,
    abduction,
    adduction,
    addAbdRatio: {
      both: ratio(sum(adduction.output), sum(abduction.output)),
      left: ratio(adduction.output.left, abduction.output.left),
      right: ratio(adduction.output.right, abduction.output.right),
    },
  };
}

/** The most recent item by its date string (ISO strings compare correctly). */
export function latest<T>(items: T[], dateOf: (t: T) => string): T | null {
  let best: T | null = null;
  for (const item of items) if (!best || dateOf(item) > dateOf(best)) best = item;
  return best;
}
