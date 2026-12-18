import { describe, expect, it } from "vitest";
import type { ValdForceFrameTest, ValdNordBordTest, ValdTrial } from "@/lib/vald/client";
import { latest, summarizeCmj, summarizeDj, summarizeHip, summarizeNordic, trialMean } from "./snapshot-mapping";

// Real values from one athlete's session, checked against the report the club produced
// by hand for that session.
function trials(rows: Record<string, number>[]): ValdTrial[] {
  return rows.map((row) => ({
    results: [
      ...Object.entries(row).map(([result, value]) => ({ limb: "Trial", definition: { result }, value })),
      { limb: "Left", definition: { result: "CONCENTRIC_IMPULSE" }, value: 9999 }, // per-limb rows are ignored
    ],
  }));
}

describe("summarizeCmj", () => {
  it("averages the trials", () => {
    const cmj = summarizeCmj(
      "2026-12-15T16:38:19Z",
      trials([
        { CONCENTRIC_IMPULSE: 261.673, ECCENTRIC_TIME: 0.41, RELATIVE_PEAK_ECCENTRIC_FORCE: 24.1, RELATIVE_PEAK_CONCENTRIC_FORCE: 33.7, JUMP_HEIGHT_INCHES: 25.718 },
        { CONCENTRIC_IMPULSE: 256.057, ECCENTRIC_TIME: 0.42, RELATIVE_PEAK_ECCENTRIC_FORCE: 24.3, RELATIVE_PEAK_CONCENTRIC_FORCE: 33.9, JUMP_HEIGHT_INCHES: 28.466 },
        { CONCENTRIC_IMPULSE: 268.945, ECCENTRIC_TIME: 0.409, RELATIVE_PEAK_ECCENTRIC_FORCE: 24.197, RELATIVE_PEAK_CONCENTRIC_FORCE: 33.7, JUMP_HEIGHT_INCHES: 28.023 },
      ]),
    );
    expect(cmj.concentricImpulse!.toFixed(1)).toBe("262.2");
    expect(Math.round(cmj.eccentricDurationMs!)).toBe(413);
    expect(cmj.eccentricPeakForceBm!.toFixed(1)).toBe("24.2");
    expect(cmj.concentricPeakForceBm!.toFixed(1)).toBe("33.8");
    expect(cmj.jumpHeightIn!.toFixed(1)).toBe("27.4");
  });

  it("returns null for a metric no trial has", () => {
    expect(trialMean(trials([{ JUMP_HEIGHT_INCHES: 20 }]), "CONCENTRIC_IMPULSE")).toBeNull();
  });
});

describe("summarizeDj", () => {
  it("reports imp-mom height in cm, RSI in m/s and contact time in ms", () => {
    const dj = summarizeDj(
      "2026-12-15T16:41:04Z",
      trials([
        { JUMP_HEIGHT_IMP_MOM: 64.556, RSI: 273.674, CONTACT_TIME: 0.256 },
        { JUMP_HEIGHT_IMP_MOM: 74.134, RSI: 289.068, CONTACT_TIME: 0.266 },
        { JUMP_HEIGHT_IMP_MOM: 73.559, RSI: 307.223, CONTACT_TIME: 0.244 },
      ]),
    );
    expect(dj.jumpHeightCm!.toFixed(1)).toBe("70.7");
    expect(dj.rsi!.toFixed(2)).toBe("2.90");
    expect(Math.round(dj.contactTimeMs!)).toBe(255);
  });
});

describe("summarizeNordic", () => {
  it("uses max force and the fastest time to peak force", () => {
    const test = { testDateUtc: "2026-12-15T16:44:39Z", leftMaxForce: 350.5, rightMaxForce: 406.75 } as ValdNordBordTest;
    const n = summarizeNordic(test, {
      leftMinTimeToMaxForceSeconds: 2.3,
      rightMinTimeToMaxForceSeconds: 2.27,
      leftMaxRFDNewtonsPerSecond: null,
      rightMaxRFDNewtonsPerSecond: null,
    });
    expect([Math.round(n.output.left!), Math.round(n.output.right!)]).toEqual([351, 407]);
    expect([n.timeToPeak.left!.toFixed(2), n.timeToPeak.right!.toFixed(2)]).toEqual(["2.30", "2.27"]);
  });

  it("leaves time to peak empty when metrics are missing", () => {
    const n = summarizeNordic({ testDateUtc: "x", leftMaxForce: 300, rightMaxForce: 0 } as ValdNordBordTest, null);
    expect(n.output).toEqual({ left: 300, right: null });
    expect(n.timeToPeak).toEqual({ left: null, right: null });
  });
});

describe("summarizeHip", () => {
  const test = {
    testDateUtc: "2026-12-15T16:48:23Z",
    testPositionName: "Hip AD/AB - Supine (Ankle)",
    innerLeftMaxForce: 126.75,
    innerRightMaxForce: 136.25,
    outerLeftMaxForce: 157.25,
    outerRightMaxForce: 164.25,
  } as ValdForceFrameTest;
  const metrics = {
    innerLeftMinTimeToMaxForceSeconds: 0.63,
    innerRightMinTimeToMaxForceSeconds: 0.66,
    outerLeftMinTimeToMaxForceSeconds: 0.58,
    outerRightMinTimeToMaxForceSeconds: 0.66,
    innerLeftMaxRFDNewtonsPerSecond: 1841.18,
    innerRightMaxRFDNewtonsPerSecond: 1794.12,
    outerLeftMaxRFDNewtonsPerSecond: 2217.65,
    outerRightMaxRFDNewtonsPerSecond: 3535.29,
  };

  it("maps inner pads to adduction and outer pads to abduction", () => {
    const h = summarizeHip(test, metrics);
    expect(h.adduction.output).toEqual({ left: 126.75, right: 136.25 });
    expect(h.abduction.timeToPeak).toEqual({ left: 0.58, right: 0.66 });
    expect([Math.round(h.abduction.rfd.left!), Math.round(h.adduction.rfd.left!)]).toEqual([2218, 1841]);
  });

  it("computes the adduction:abduction ratio overall and per side", () => {
    const { addAbdRatio } = summarizeHip(test, metrics);
    expect(addAbdRatio.left!.toFixed(2)).toBe("0.81");
    expect(addAbdRatio.right!.toFixed(2)).toBe("0.83");
    expect(addAbdRatio.both!.toFixed(2)).toBe("0.82");
  });
});

describe("latest", () => {
  it("picks the newest date", () => {
    expect(latest(["2026-01-02", "2026-03-01", "2025-12-31"], (d) => d)).toBe("2026-03-01");
    expect(latest([], (d: string) => d)).toBeNull();
  });
});
