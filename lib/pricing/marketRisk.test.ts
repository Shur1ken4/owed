import { describe, expect, it } from "vitest";
import { concentration, flow } from "./marketRisk";

describe("holder concentration", () => {
  it("flags a token where the top 10 wallets hold most of the supply (live DFX shape)", () => {
    const holders = [19.67, 13.38, 8.79, 6.48, 5.89, 5.27, 3.72, 2.79, 2.24, 1.9, 1.5].map((p, i) => ({ rank: i + 1, percentage: String(p) }));
    const c = concentration(holders, "2026-12-13T01:48:44Z")!;
    expect(c.top1Pct).toBeCloseTo(19.67);
    expect(c.top10Pct).toBeCloseTo(70.13, 1); // only the top 10 count
    expect(c.level).toBe("high");
  });

  it("rates spread-out holders low, ignores junk rows, and returns null with no data", () => {
    const spread = Array.from({ length: 10 }, (_, i) => ({ rank: i + 1, percentage: "2" }));
    expect(concentration(spread)!.level).toBe("low");
    expect(concentration([{ rank: 1, percentage: "35" }])!.level).toBe("high");
    expect(concentration([{ rank: 1, percentage: "abc" }, { rank: 2, percentage: "250" }])).toBeNull();
    expect(concentration([])).toBeNull();
  });
});

describe("24h flow", () => {
  it("sums buys and sells, skips anomalous trades, keeps the largest sell and the time window", () => {
    const M = "dfx", SOL = "sol";
    const f = flow(
      [
        { kind: "sell", from_token_address: M, to_token_address: SOL, volume_in_usd: "120", block_timestamp: "2026-12-13T01:00:00Z" },
        // pool label says "buy" (of its base token SOL) but DFX went in: that's a DFX sell
        { kind: "buy", from_token_address: M, to_token_address: SOL, volume_in_usd: "30", block_timestamp: "2026-12-12T02:00:00Z" },
        { kind: "buy", from_token_address: SOL, to_token_address: M, volume_in_usd: "50", block_timestamp: "2026-12-12T12:00:00Z" },
        { kind: "buy", from_token_address: SOL, to_token_address: M, volume_in_usd: "99999", is_anomalous: true, block_timestamp: "2026-12-12T13:00:00Z" },
        { kind: "buy", from_token_address: "x", to_token_address: "y", volume_in_usd: "5", block_timestamp: "2026-12-12T13:00:00Z" },
      ],
      M,
    )!;
    expect(f).toMatchObject({ buysUsd: 50, sellsUsd: 150, netUsd: -100, trades: 3, largestSellUsd: 120 });
    expect(f.fromUtc).toBe("2026-12-12T02:00:00Z");
    expect(f.toUtc).toBe("2026-12-13T01:00:00Z");
    expect(flow([], "dfx")).toBeNull();
  });
});
