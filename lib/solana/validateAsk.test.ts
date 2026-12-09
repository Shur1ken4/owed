import { describe, expect, it } from "vitest";
import { validateAsk } from "./market";
import type { Claim } from "../claims/store";

const claim = { verifiedLossUsd: 6192 } as Claim;

describe("validateAsk", () => {
  it("accepts 2-decimal prices that are inexact in floating point", () => {
    expect(validateAsk(619.2, claim)).toBe(619_200_000n);
    expect(validateAsk(804.96, claim)).toBe(804_960_000n);
    expect(validateAsk(0.29 + 1, claim)).toBe(1_290_000n);
  });
  it("rejects more than 2 decimals, too low, or above the claim", () => {
    expect(() => validateAsk(619.205, claim)).toThrow();
    expect(() => validateAsk(0.5, claim)).toThrow();
    expect(() => validateAsk(7000, claim)).toThrow();
  });
});

import { marketFee } from "./config";
describe("marketFee (2% buyer fee)", () => {
  it("is 2% of the ask in USDC base units, rounded down", () => {
    expect(marketFee(619_200_000n)).toBe(12_384_000n);
    expect(marketFee(1_000_000n)).toBe(20_000n);
  });
});

import { MARKET_FEE_PCT, buyerFeeUsd } from "../pricing/fee";
import { MARKET_FEE_BPS } from "./config";
describe("display fee matches the on-chain fee", () => {
  it("same percentage, same amount", () => {
    expect(BigInt(MARKET_FEE_PCT * 100)).toBe(MARKET_FEE_BPS);
    expect(buyerFeeUsd(619.2)).toBeCloseTo(Number(marketFee(619_200_000n)) / 1e6, 6);
  });
});
