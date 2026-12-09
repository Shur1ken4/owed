import { describe, expect, it } from "vitest";
import { tokenDelta } from "./tokenDelta";

const b = (accountIndex: number, n: bigint) => ({ accountIndex, amount: { basisPoints: n } });

describe("tokenDelta (confirm checks the USDC that actually moved)", () => {
  const keys = ["payer", "treasuryAta", "sellerAta"];
  it("measures post - pre for the right account", () => {
    expect(tokenDelta(keys, [b(1, 500n), b(2, 10n)], [b(1, 400n), b(2, 110n)], "sellerAta")).toBe(100n);
    expect(tokenDelta(keys, [b(1, 500n), b(2, 10n)], [b(1, 400n), b(2, 110n)], "treasuryAta")).toBe(-100n);
  });
  it("treats an account created in the tx as starting at 0, and an absent account as no change", () => {
    expect(tokenDelta(keys, [], [b(2, 75n)], "sellerAta")).toBe(75n);
    expect(tokenDelta(keys, [], [], "someoneElse")).toBe(0n);
  });
});
