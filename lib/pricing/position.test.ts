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
    expect(r.verdict).toMatch(/3\.00¢/);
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
    expect(claimRisk({ ...base, costUsd: 150 }).verdict).toMatch(/at or below the market, and the DEX could absorb it/);
  });
  it("never says 'exit near cost' when the DEX would return less than the cost (thin pools)", () => {
    const v = claimRisk({ ...base, costUsd: 190, dexExitUsd: 180 }).verdict; // below the $200 mark, but DEX pays $180
    expect(v).toMatch(/would return \$180\.00, less than your \$190\.00 cost/);
    expect(v).toMatch(/hold for the recovery, not to flip/);
    expect(v).not.toMatch(/exit near cost/);
  });
  it("unpriced claim has no P&L", () => {
    const r = claimRisk({ ...base, costUsd: null });
    expect(r.pnlAtModelUsd).toBeNull();
    expect(r.breakEvenRate).toBeNull();
  });
});

describe("market vs model belief", () => {
  it("solves what share of the outstanding money the market price implies, vs the model's assumption (Drift shape)", async () => {
    const { impliedRecovery } = await import("./position");
    const b = impliedRecovery({ marketRate: 0.0154, totalLossUsd: 295_400_000, recoveredUsd: 3_100_000, pledgedUsd: 147_500_000, frozenUsd: 12_560_000, stolenNowUsd: 157_000_000 })!;
    expect(b.outstandingUsd).toBe(317_060_000);
    expect(b.marketShare).toBeCloseTo((0.0154 * 295_400_000 - 3_100_000) / 317_060_000, 6); // ≈ 0.46%
    expect(b.modelShare).toBeCloseTo((0.5 * 147_500_000 + 0.5 * 12_560_000 + 0.05 * 157_000_000) / 317_060_000, 6); // ≈ 27.7%
  });
  it("clamps to 0 when the market prices below what's already paid back, and returns null with nothing outstanding", async () => {
    const { impliedRecovery } = await import("./position");
    expect(impliedRecovery({ marketRate: 0.005, totalLossUsd: 100, recoveredUsd: 1, pledgedUsd: 50, frozenUsd: 0, stolenNowUsd: 0 })!.marketShare).toBe(0);
    expect(impliedRecovery({ marketRate: null, totalLossUsd: 100, recoveredUsd: 1, pledgedUsd: 50, frozenUsd: 0, stolenNowUsd: 0 })!.marketShare).toBeNull();
    expect(impliedRecovery({ marketRate: 0.1, totalLossUsd: 100, recoveredUsd: 1, pledgedUsd: 0, frozenUsd: 0, stolenNowUsd: 0 })).toBeNull();
  });
});
