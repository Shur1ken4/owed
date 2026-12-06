import { describe, expect, it } from "vitest";
import { computeBid, DEFAULT_ASSUMPTIONS, type BidInputs } from "./bid";
import { dexExit, marketPrice, parsePools, type PoolDepth } from "./dexExit";

const base: BidInputs = {
  verifiedLossUsd: 10_000,
  totalHackLossUsd: 100_000_000,
  recoveredUsd: 1_000_000,
  pledgedUsd: 40_000_000,
  frozenUsd: 0,
  stolenFundsNowUsd: 100_000_000,
  marketRate: null,
  capUsd: 50_000,
};

describe("instant bid", () => {
  it("follows the formula exactly (no market)", () => {
    // expected = (1M + 0.5·40M + 0.05·100M) / 100M = 0.26 ; bid = 0.26 · 0.6 = 0.156
    const b = computeBid(base);
    expect(b.expectedRate).toBeCloseTo(0.26, 12);
    expect(b.fairRate).toBeCloseTo(0.26, 12);
    expect(b.bidUsd).toBe(1560);
    expect(b.limitedBy).toBe("model");
    expect(b.holdRange.lowRate).toBeCloseTo(0.01, 12);
    expect(b.holdRange.highRate).toBeCloseTo(1, 12);
  });

  it("never bids above the market price per $1 (arbitrage guard)", () => {
    // fair = 0.5·0.02 + 0.5·0.26 = 0.14 → model bid 0.084, but market·0.9 = 0.018 → bid 0.018
    const b = computeBid({ ...base, marketRate: 0.02 });
    expect(b.fairRate).toBeCloseTo(0.14, 12);
    expect(b.bidRate).toBeCloseTo(0.018, 12);
    expect(b.bidUsd).toBe(180);
    expect(b.limitedBy).toBe("market");
  });

  it("is capped by the per-claim limit / treasury, rounded down to the cent", () => {
    const b = computeBid({ ...base, verifiedLossUsd: 10_000_000, capUsd: 1234.567 });
    expect(b.bidUsd).toBe(1234.56);
    expect(b.limitedBy).toBe("cap");
  });

  it("treats unavailable stolen-funds data as $0 and says so", () => {
    const b = computeBid({ ...base, stolenFundsNowUsd: null });
    expect(b.expectedRate).toBeCloseTo(0.21, 12);
    expect(b.warnings.join()).toMatch(/unavailable/);
  });

  it("clamps rates to 100% even if attacker wallets hold more than the loss", () => {
    expect(computeBid({ ...base, stolenFundsNowUsd: 1e13 }).expectedRate).toBe(1);
  });

  it("rejects bad inputs and unsafe assumptions", () => {
    expect(() => computeBid({ ...base, verifiedLossUsd: -1 })).toThrow();
    expect(() => computeBid({ ...base, verifiedLossUsd: NaN })).toThrow();
    expect(() => computeBid({ ...base, totalHackLossUsd: 0 })).toThrow();
    expect(() => computeBid(base, { ...DEFAULT_ASSUMPTIONS, pFunds: 1.5 })).toThrow();
    expect(() => computeBid(base, { ...DEFAULT_ASSUMPTIONS, riskDiscount: 0 })).toThrow();
  });
});

describe("DEX exit", () => {
  const pool = (priceUsd: number, reserveUsd: number, id = "P", active = true): PoolDepth => ({ pool: id, name: id, dex: "x", priceUsd, reserveUsd, volume24hUsd: 0, trades24h: active ? 50 : 0, active });

  it("matches the constant-product formula for a single pool", () => {
    // x = 5000/0.01 = 500k tokens, y = $5000. Sell 500k tokens, no fee → 5000·500k/1M = $2500
    const r = dexExit(500_000, [pool(0.01, 10_000)], 0, 1)!;
    expect(r.proceedsUsd).toBeCloseTo(2500, 6);
    expect(r.spotValueUsd).toBeCloseTo(5000, 6);
    expect(r.priceImpactPct).toBeCloseTo(50, 6);
  });

  it("small sales lose little; big sales lose a lot", () => {
    const small = dexExit(1_000, [pool(0.01, 10_000)])!;
    const big = dexExit(10_000_000, [pool(0.01, 10_000)])!;
    expect(small.priceImpactPct).toBeLessThan(1);
    expect(big.priceImpactPct).toBeGreaterThan(90);
  });

  it("splits across two equal pools evenly and beats using one", () => {
    const two = dexExit(500_000, [pool(0.01, 10_000, "A"), pool(0.01, 10_000, "B")], 0)!;
    const one = dexExit(500_000, [pool(0.01, 10_000, "A")], 0)!;
    expect(two.proceedsUsd).toBeGreaterThan(one.proceedsUsd);
    expect(two.perPool[0].tokensSold).toBeCloseTo(250_000, -3);
  });

  it("ignores stale pools for depth and price; market price = lowest active price (pump-resistant)", () => {
    const stale = pool(0.049, 169_536, "STALE", false); // real case: biggest pool, 0 trades, 3× price
    const pools = [stale, pool(0.017, 15_509, "A"), pool(0.019, 25_277, "B")];
    expect(marketPrice(pools)).toBe(0.017);
    expect(dexExit(1_000, pools)!.perPool.map((p) => p.pool)).not.toContain("STALE");
    expect(marketPrice([pool(0.02, 5000, "A"), pool(5, 1500, "PUMPED")])).toBe(0.02); // one pumped pool can't lift the price
    expect(marketPrice([stale])).toBeNull();
    expect(dexExit(1_000, [stale])).toBeNull();
  });

  it("returns null with no pools or no amount", () => {
    expect(dexExit(100, [])).toBeNull();
    expect(dexExit(0, [pool(1, 1)])).toBeNull();
  });

  it("parses GeckoTerminal pools whichever side the token is on, skipping bad rows", () => {
    const M = "dfxQsZjikuu5DGXPgX7yEpRog74HT5cJgytT3i5iLtw";
    const rel = (b: string, q: string) => ({ base_token: { data: { id: b } }, quote_token: { data: { id: q } }, dex: { data: { id: "meteora" } } });
    const p = parsePools(
      [
        { attributes: { address: "A", base_token_price_usd: "0.017", quote_token_price_usd: "59", reserve_in_usd: "15509", volume_usd: { h24: "5976" }, transactions: { h24: { buys: 21, sells: 35 } } }, relationships: rel(`solana_${M}`, "solana_SOL") },
        { attributes: { address: "B", base_token_price_usd: "1", quote_token_price_usd: "0.019", reserve_in_usd: "800" }, relationships: rel("solana_USDC", `solana_${M}`) },
        { attributes: { address: "C", base_token_price_usd: "0.017", reserve_in_usd: "0" }, relationships: rel(`solana_${M}`, "x") },
        { attributes: { address: "D", base_token_price_usd: "abc", reserve_in_usd: "10" }, relationships: rel(`solana_${M}`, "x") },
      ],
      "solana",
      M,
    );
    expect(p.map((x) => [x.pool, x.priceUsd, x.active])).toEqual([
      ["A", 0.017, true],
      ["B", 0.019, false], // no trades reported → not active
    ]);
  });
});

import { sellableClaimUsd } from "../loss/holdings";
describe("double-sell guard (recovery-token hacks)", () => {
  it("pays only for recovery tokens the wallet still holds", () => {
    expect(sellableClaimUsd(1000, { raw: 400_000_000n, decimals: 6 }, 1)).toBe(400); // sold 600 DFX already
    expect(sellableClaimUsd(1000, { raw: 5_000_000_000n, decimals: 6 }, 1)).toBe(1000); // bought extra DFX: still only the verified loss
    expect(sellableClaimUsd(1000, { raw: 0n, decimals: 6 }, 1)).toBe(0);
    expect(sellableClaimUsd(1000, null, 1)).toBe(1000); // hack without a recovery token
  });
});
