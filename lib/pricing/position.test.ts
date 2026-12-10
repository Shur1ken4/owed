import { describe, expect, it } from "vitest";
import { claimRisk, type RiskInputs } from "./position";

const base: RiskInputs = {
  claimUsd: 10_000,
  costUsd: 300,
  marketRate: 0.02,
  fairRate: 0.15,
  lowRate: 0.01,
  highRate: 0.4,
  recoveredRate: 0.01,
  dexExitUsd: 180,
  priceImpactPct: 5,
  liquidityUsd: 35_000,
};

describe("claim risk (buyer side)", () => {
  it("marks to market, model and scenarios from the claim size", () => {
    const r = claimRisk(base);
    expect(r.markUsd).toBe(200);
    expect(r.modelUsd).toBe(1500);
    expect(r.lowUsd).toBe(100);
    expect(r.highUsd).toBe(4000);
  });
  it("P&L and break-even follow the cost", () => {
    const r = claimRisk(base);
    expect(r.pnlAtMarketUsd).toBe(-100);
    expect(r.pnlAtModelUsd).toBe(1200);
    expect(r.pnlRangeUsd).toEqual({ low: -200, high: 3700 });
    expect(r.breakEvenRate).toBeCloseTo(0.03);
    expect(r.verdict).toMatch(/3\.0¢/);
  });
  it("no recovery token: no mark, no DEX exit", () => {
    const r = claimRisk({ ...base, marketRate: null, dexExitUsd: null, priceImpactPct: null, liquidityUsd: null });
    expect(r.markUsd).toBeNull();
    expect(r.pnlAtMarketUsd).toBeNull();
    expect(r.exitDepth).toBe("none");
    expect(r.verdict).toMatch(/no market/);
  });
  it("flags thin exits and overpriced claims", () => {
    expect(claimRisk({ ...base, priceImpactPct: 25 }).exitDepth).toBe("thin");
    expect(claimRisk({ ...base, costUsd: 5000 }).verdict).toMatch(/more than even a full recovery/);
    expect(claimRisk({ ...base, costUsd: 2000 }).verdict).toMatch(/model value/);
    expect(claimRisk({ ...base, costUsd: 150 }).verdict).toMatch(/at or below the market/);
  });
  it("unpriced claim has no P&L", () => {
    const r = claimRisk({ ...base, costUsd: null });
    expect(r.pnlAtModelUsd).toBeNull();
    expect(r.breakEvenRate).toBeNull();
  });
});
