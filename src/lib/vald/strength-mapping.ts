import type { ValdForceFrameTest, ValdNordBordTest } from "@/lib/vald/client";

export type StrengthDevice = "nordbord" | "forceframe";

/** One dashboard row: a single direction of a NordBord or ForceFrame test. Newtons. */
export interface StrengthResult {
  device: StrengthDevice;
  test: string;
  position: string | null;
  direction: string;
  leftMax: number;
  rightMax: number;
  leftAvg: number;
  rightAvg: number;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function mapNordBordTest(t: ValdNordBordTest): StrengthResult[] {
  if (!(t.leftMaxForce > 0) && !(t.rightMaxForce > 0)) return [];
  const name = capitalize(t.testTypeName.trim());
  return [
    {
      device: "nordbord",
      test: name,
      position: null,
      direction: name,
      leftMax: t.leftMaxForce ?? 0,
      rightMax: t.rightMaxForce ?? 0,
      leftAvg: t.leftAvgForce ?? 0,
      rightAvg: t.rightAvgForce ?? 0,
    },
  ];
}

const DIRECTION_NAMES: Record<string, string> = {
  AD: "Adduction",
  AB: "Abduction",
  IR: "Internal Rotation",
  ER: "External Rotation",
};

/**
 * ForceFrame reports every test as inner-pad and outer-pad forces. For paired tests
 * ("Hip AD/AB", "Shoulder IR/ER") the inner pads are the first movement in the name
 * (adduction, internal rotation) and the outer pads the second. This matches the live
 * data: shoulder IR (inner) runs well above ER (outer), as expected. Single-direction
 * tests ("Elbow Flexion", "Knee Extension") only load one set of pads, almost always
 * the outer, so take whichever set actually carries the force.
 */
export function mapForceFrameTest(t: ValdForceFrameTest): StrengthResult[] {
  const test = t.testTypeName.trim();
  const position = t.testPositionName?.trim() || null;

  const inner = {
    leftMax: t.innerLeftMaxForce ?? 0,
    rightMax: t.innerRightMaxForce ?? 0,
    leftAvg: t.innerLeftAvgForce ?? 0,
    rightAvg: t.innerRightAvgForce ?? 0,
  };
  const outer = {
    leftMax: t.outerLeftMaxForce ?? 0,
    rightMax: t.outerRightMaxForce ?? 0,
    leftAvg: t.outerLeftAvgForce ?? 0,
    rightAvg: t.outerRightAvgForce ?? 0,
  };
  const hasForce = (s: typeof inner) => s.leftMax > 0 || s.rightMax > 0;

  const pair = test.match(/^(.*?)\s*([A-Za-z]+)\s*\/\s*([A-Za-z]+)$/);
  if (pair) {
    const [, region, a, b] = pair;
    const label = (abbr: string) =>
      [region, DIRECTION_NAMES[abbr.toUpperCase()] ?? abbr].filter(Boolean).join(" ");
    const rows: StrengthResult[] = [];
    if (hasForce(inner)) rows.push({ device: "forceframe", test, position, direction: label(a), ...inner });
    if (hasForce(outer)) rows.push({ device: "forceframe", test, position, direction: label(b), ...outer });
    return rows;
  }

  const sum = (s: typeof inner) => s.leftMax + s.rightMax;
  const side = sum(outer) >= sum(inner) ? outer : inner;
  if (!hasForce(side)) return [];
  return [{ device: "forceframe", test, position, direction: test, ...side }];
}

/** Left/right imbalance as a percent of the stronger side (0 when either side is missing). */
export function asymmetryPct(left: number, right: number): number {
  const hi = Math.max(left, right);
  if (!(left > 0) || !(right > 0) || hi === 0) return 0;
  return (Math.abs(left - right) / hi) * 100;
}

/** Display label for a strength row, e.g. "Hip Adduction · 45" or "Nordic". */
export function strengthLabel(r: { test: string; position: string | null; direction: string }): string {
  if (!r.position) return r.direction;
  // Positions repeat the test name ("Hip AD/AB - 45"); keep only the distinguishing part.
  const prefix = `${r.test} - `;
  const pos = r.position.startsWith(prefix) ? r.position.slice(prefix.length) : r.position;
  return pos && pos !== r.test ? `${r.direction} · ${pos}` : r.direction;
}
