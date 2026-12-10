import { describe, expect, it } from "vitest";
import { claimRisk } from "../pricing/position";
import { costOf, selectPositions, sumBook, type Position } from "./positions";
import type { Claim } from "./store";

const claim = (over: Partial<Claim>): Claim => ({
  id: "OWED-0001",
  hackId: "drift",
  owner: "Seller111",
  asset: "Asset111",
  verifiedLossUsd: 10_000,
  bidUsdcBaseUnits: "170000000",
  passportHash: null,
  status: "open",
  pendingUntil: null,
  saleSignature: null,
  mintSignature: null,
  createdAt: "2026-12-01T00:00:00Z",
  demo: true,
  passportId: null,
  lossWallet: null,
  bid: null,
  listing: null,
  buyer: null,
  buySignature: null,
  ...over,
});

const risk = (claimUsd: number, cost: number, marketRate: number | null) =>
  claimRisk({ claimUsd, costUsd: cost, marketRate, fairRate: 0.15, lowRate: 0.01, highRate: 0.4, recoveredRate: 0.01, dexExitUsd: null, priceImpactPct: null, liquidityUsd: null });

describe("positions book", () => {
  const claims = [
    claim({ id: "OWED-0001", status: "bought", buyer: "Me", listing: { askUsdcBaseUnits: "300000000", listedAt: "x", escrowSignature: null } }),
    claim({ id: "OWED-0002", status: "bought", buyer: "Someone" }),
    claim({ id: "OWED-0003", status: "sold" }),
    claim({ id: "OWED-0004", status: "listed", buyer: null }),
  ];
  it("a wallet sees only claims it bought; Owed's book is the instant sales", () => {
    expect(selectPositions(claims, { wallet: "Me" }).map((c) => c.id)).toEqual(["OWED-0001"]);
    expect(selectPositions(claims, "owed").map((c) => c.id)).toEqual(["OWED-0003"]);
  });
  it("cost = ask + 2% fee for board buys, the paid bid for instant sales", () => {
    expect(costOf(claims[0])).toBe(306);
    expect(costOf(claims[2])).toBe(170);
  });
  it("totals add up; market total is withheld if any position has no market", () => {
    const ps: Position[] = [
      { id: "A", hackId: "drift", hackName: "Drift", demo: true, acquiredVia: "board", risk: risk(10_000, 306, 0.02) },
      { id: "B", hackId: "drift", hackName: "Drift", demo: true, acquiredVia: "instant", risk: risk(5_000, 85, 0.02) },
    ];
    const b = sumBook(ps);
    expect(b.totals).toMatchObject({ count: 2, claimUsd: 15_000, costUsd: 391, marketUsd: 300, modelUsd: 2250, unpriced: 0 });
    const withNoMarket = sumBook([...ps, { id: "C", hackId: "slope", hackName: "Slope", demo: true, acquiredVia: "board", risk: risk(1_000, 50, null) }]);
    expect(withNoMarket.totals.marketUsd).toBeNull();
    const unpriced = sumBook([...ps, { id: "D", hackId: "x", hackName: "X", demo: true, acquiredVia: "board", risk: null }]);
    expect(unpriced.totals.unpriced).toBe(1);
    expect(unpriced.totals.costUsd).toBe(391);
  });
});
