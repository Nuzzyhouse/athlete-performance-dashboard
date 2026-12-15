import { describe, expect, it } from "vitest";
import type { ValdForceFrameTest, ValdNordBordTest } from "./client";
import { asymmetryPct, mapForceFrameTest, mapNordBordTest, strengthLabel } from "./strength-mapping";

const base = { testId: "t1", profileId: "p1", testDateUtc: "2025-07-08T20:31:30Z", modifiedDateUtc: "2025-07-08T20:31:31Z" };

function ff(over: Partial<ValdForceFrameTest>): ValdForceFrameTest {
  return {
    ...base,
    testTypeName: "Hip AD/AB",
    testPositionName: "Hip AD/AB - 45",
    innerLeftMaxForce: 0,
    innerRightMaxForce: 0,
    innerLeftAvgForce: 0,
    innerRightAvgForce: 0,
    outerLeftMaxForce: 0,
    outerRightMaxForce: 0,
    outerLeftAvgForce: 0,
    outerRightAvgForce: 0,
    ...over,
  };
}

describe("mapNordBordTest", () => {
  it("keeps left/right max and average force", () => {
    const t: ValdNordBordTest = {
      ...base,
      testTypeName: "Nordic",
      leftMaxForce: 235.25,
      rightMaxForce: 277,
      leftAvgForce: 225.4,
      rightAvgForce: 266.7,
    };
    expect(mapNordBordTest(t)).toEqual([
      { device: "nordbord", test: "Nordic", position: null, direction: "Nordic", leftMax: 235.25, rightMax: 277, leftAvg: 225.4, rightAvg: 266.7 },
    ]);
  });

  it("drops an empty test", () => {
    const t: ValdNordBordTest = { ...base, testTypeName: "Nordic", leftMaxForce: 0, rightMaxForce: 0, leftAvgForce: 0, rightAvgForce: 0 };
    expect(mapNordBordTest(t)).toEqual([]);
  });
});

describe("mapForceFrameTest", () => {
  it("splits a paired test into inner = first movement, outer = second", () => {
    const rows = mapForceFrameTest(ff({ innerLeftMaxForce: 400, innerRightMaxForce: 410, outerLeftMaxForce: 450, outerRightMaxForce: 460 }));
    expect(rows.map((r) => [r.direction, r.leftMax, r.rightMax])).toEqual([
      ["Hip Adduction", 400, 410],
      ["Hip Abduction", 450, 460],
    ]);
  });

  it("names shoulder rotations", () => {
    const rows = mapForceFrameTest(
      ff({ testTypeName: "Shoulder IR/ER", testPositionName: "Shoulder IR/ER - Supine (Neutral)", innerLeftMaxForce: 90, outerLeftMaxForce: 70 }),
    );
    expect(rows.map((r) => r.direction)).toEqual(["Shoulder Internal Rotation", "Shoulder External Rotation"]);
  });

  it("uses whichever pads carry force on a single-direction test", () => {
    const rows = mapForceFrameTest(
      ff({ testTypeName: "Hip Extension", testPositionName: "Hip Extension - Standing", innerLeftMaxForce: 27, outerLeftMaxForce: 222, outerRightMaxForce: 230 }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ direction: "Hip Extension", leftMax: 222, rightMax: 230 });
  });

  it("skips a side with no force at all", () => {
    expect(mapForceFrameTest(ff({ outerLeftMaxForce: 100, outerRightMaxForce: 90 })).map((r) => r.direction)).toEqual(["Hip Abduction"]);
    expect(mapForceFrameTest(ff({}))).toEqual([]);
  });
});

describe("asymmetryPct / strengthLabel", () => {
  it("is relative to the stronger side, and 0 when a side is missing", () => {
    expect(asymmetryPct(90, 100)).toBeCloseTo(10);
    expect(asymmetryPct(0, 100)).toBe(0);
  });

  it("drops the repeated test name from the position", () => {
    expect(strengthLabel({ test: "Hip AD/AB", position: "Hip AD/AB - 45", direction: "Hip Adduction" })).toBe("Hip Adduction · 45");
    expect(strengthLabel({ test: "Nordic", position: null, direction: "Nordic" })).toBe("Nordic");
  });
});
