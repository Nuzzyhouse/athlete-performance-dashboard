import { describe, expect, it } from "vitest";
import { forceBalance } from "./force-balance";

describe("forceBalance", () => {
  it("gives the percent difference relative to eccentric", () => {
    expect(forceBalance(26.5, 23.5)?.diffPct).toBe(12.8);
    expect(forceBalance(23.5, 26.5)?.diffPct).toBe(-11.3);
  });

  it("is low only when both values are 22.0 or lower", () => {
    expect(forceBalance(22, 22)?.status).toBe("low");
    expect(forceBalance(22.04, 21)?.status).toBe("low"); // shown as 22.0
    expect(forceBalance(22.1, 21)?.status).toBe("middle");
    expect(forceBalance(21, 22.1)?.status).toBe("middle");
  });

  it("is high only when both values are above 28.0", () => {
    expect(forceBalance(28.1, 28.1)?.status).toBe("high");
    expect(forceBalance(30, 28)?.status).toBe("middle");
    expect(forceBalance(28.04, 30)?.status).toBe("middle"); // shown as 28.0
  });

  it("returns null without two usable values", () => {
    expect(forceBalance(0, 25)).toBeNull();
    expect(forceBalance(25, NaN)).toBeNull();
  });
});
