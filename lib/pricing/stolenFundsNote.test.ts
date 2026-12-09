import { describe, expect, it } from "vitest";
import { stolenFundsNote } from "./stolenFunds";

describe("stolenFundsNote", () => {
  it("blames the plan only when there is no key", () => {
    expect(stolenFundsNote("native_only", false, [])).toMatch(/Analyst plan/);
    expect(stolenFundsNote("partial", true, ["sui"])).not.toMatch(/Analyst plan/);
  });
  it("names the uncovered network", () => {
    expect(stolenFundsNote("partial", true, ["sui"])).toMatch(/SUI wallets aren't covered/);
  });
  it("full coverage note", () => {
    expect(stolenFundsNote("all_tokens", true, [])).toMatch(/^All token balances of the published attacker wallets/);
  });
});
