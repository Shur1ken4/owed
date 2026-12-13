import { describe, expect, it } from "vitest";
import { buildBook, fillsFrom, lossBreakdown } from "./book";

describe("claim order book", () => {
  it("sorts asks cheapest-per-$1 first and bids best-rate first, with the spread between them", () => {
    const b = buildBook(
      [
        { claimId: "A", claimUsd: 6_192, askUsd: 154.8 }, // 2.50¢
        { claimId: "B", claimUsd: 69_644, askUsd: 1_010 }, // 1.45¢
        { claimId: "C", claimUsd: 6_192, askUsd: 91.64 }, // 1.48¢
      ],
      [
        { sizeUsd: 1_000, bidUsd: 13, limitedBy: "market" }, // 1.30¢
        { sizeUsd: 1_000_000, bidUsd: 12_000, limitedBy: "cap" }, // 1.20¢
        { sizeUsd: 10_000, bidUsd: 140, limitedBy: "market" }, // 1.40¢
      ],
    );
    expect(b.asks.map((a) => a.claimId)).toEqual(["B", "C", "A"]);
    expect(b.bestAsk?.rate).toBeCloseTo(1_010 / 69_644, 8);
    expect(b.bids.map((x) => x.sizeUsd)).toEqual([10_000, 1_000, 1_000_000]); // best rate first
    expect(b.spreadRate).toBeCloseTo(1_010 / 69_644 - 0.014, 8);
    expect(b.askDepthUsd).toBe(6_192 + 69_644 + 6_192);
  });
  it("an empty side gives no spread; zero or negative prices are ignored", () => {
    const b = buildBook([{ claimId: "X", claimUsd: 0, askUsd: 5 }], [{ sizeUsd: 1_000, bidUsd: 0, limitedBy: "cap" }]);
    expect(b.asks).toEqual([]);
    expect(b.bids).toEqual([]);
    expect(b.spreadRate).toBeNull();
  });
});

describe("fills", () => {
  it("pool sales and board purchases become fills at the price actually paid; unconfirmed ones are skipped", () => {
    const f = fillsFrom([
      { id: "OWED-0038", status: "sold", verifiedLossUsd: 6_192, bidUsdcBaseUnits: "107040000", saleSignature: "sigA" },
      { id: "OWED-0032", status: "bought", verifiedLossUsd: 6_192, bidUsdcBaseUnits: "107040000", saleSignature: null, buySignature: "sigB", askUsdcBaseUnits: "42500000" },
      { id: "OWED-0004", status: "sold", verifiedLossUsd: 6_192, bidUsdcBaseUnits: "1", saleSignature: "reconciled-from-chain" },
      { id: "OWED-0039", status: "listed", verifiedLossUsd: 69_644, bidUsdcBaseUnits: "1", saleSignature: null },
    ]);
    expect(f.map((x) => [x.claimId, x.kind, x.paidUsd])).toEqual([
      ["OWED-0038", "pool", 107.04],
      ["OWED-0032", "p2p", 42.5],
    ]);
    expect(f[1].rate).toBeCloseTo(42.5 / 6_192, 8);
  });
});

describe("loss breakdown", () => {
  it("splits the loss into paid back / frozen / pledged / attacker / not traced, summing to the loss", () => {
    const s = lossBreakdown(295_000_000, { recoveredUsd: 3_100_000, frozenUsd: 0, pledgedUsd: 0, attackerUsd: 83_600_000 });
    expect(s.map((x) => x.key)).toEqual(["recovered", "attacker", "untraced"]);
    expect(s.reduce((a, x) => a + x.usd, 0)).toBeCloseTo(295_000_000, 2);
    expect(s.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1, 10);
  });
  it("never shows more than 100%: later parts are cut to what's left", () => {
    const s = lossBreakdown(100, { recoveredUsd: 80, frozenUsd: 0, pledgedUsd: 0, attackerUsd: 50 });
    expect(s).toEqual([
      { key: "recovered", label: "Paid back", usd: 80, share: 0.8 },
      { key: "attacker", label: "Still in attacker wallets", usd: 20, share: 0.2 },
    ]);
  });
  it("unknown attacker value counts as not traced, never guessed", () => {
    const s = lossBreakdown(100, { recoveredUsd: 0, frozenUsd: 0, pledgedUsd: 0, attackerUsd: null });
    expect(s).toEqual([{ key: "untraced", label: "Not traced", usd: 100, share: 1 }]);
  });
});
