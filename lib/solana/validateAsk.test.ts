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
