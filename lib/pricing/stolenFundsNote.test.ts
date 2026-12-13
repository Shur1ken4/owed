import { describe, expect, it } from "vitest";
import { addNative, parseBalances, stolenFundsNote } from "./stolenFunds";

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

describe("native coin missing from CoinGecko's wallet data", () => {
  const dust = { balances: [{ symbol: "USDT", token_type: "erc20", balance: "0.10", price_usd: "1", value_usd: "0.10" }], total_value_usd: "0.10" };
  it("parseBalances says whether the native coin was in the response", () => {
    expect(parseBalances(dust).hasNative).toBe(false);
    expect(parseBalances({ balances: [{ symbol: "ETH", token_type: "native", balance: "1", value_usd: "1466" }], total_value_usd: "1466" }).hasNative).toBe(true);
  });
  it("adds the on-chain native balance so a 56,600 ETH wallet isn't shown as $0.10", () => {
    const eth = { symbol: "ETH", amount: "56600", priceUsd: 1466.82, valueUsd: 56_600 * 1466.82 };
    const m = addNative(parseBalances(dust), eth);
    expect(m.valueUsd).toBeCloseTo(0.1 + 56_600 * 1466.82, 2);
    expect(m.holdings[0].symbol).toBe("ETH");
  });
  it("leaves the result alone when the chain read failed or is empty", () => {
    const p = parseBalances(dust);
    expect(addNative(p, null)).toBe(p);
    expect(addNative(p, { symbol: "ETH", amount: "0", priceUsd: 1466, valueUsd: 0 })).toBe(p);
  });
});
