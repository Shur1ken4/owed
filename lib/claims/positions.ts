/**
 * Positions book (track verb: "manage positions"): every claim a wallet bought on the board, or every claim Owed's
 * pool (the treasury) bought instantly, marked to the live market and to Owed's model. Server-only.
 */
import { getHack } from "../hacks";
import { buyerTotalUsd } from "../pricing/fee";
import { getOutlook, type Outlook } from "../pricing/outlook";
import { riskFromOutlook, type ClaimRisk } from "../pricing/position";
import { usdcFromBase } from "../solana/market";
import type { Claim } from "./store";

export interface Position {
  id: string;
  hackId: string;
  hackName: string;
  demo: boolean;
  acquiredVia: "board" | "instant";
  risk: ClaimRisk | null; // null = live data unavailable for this incident (shown as "unavailable", never guessed)
}

export interface Book {
  positions: Position[];
  totals: {
    count: number;
    claimUsd: number;
    costUsd: number;
    marketUsd: number | null; // null if any position has no market (can't be summed honestly)
    modelUsd: number;
    lowUsd: number;
    highUsd: number;
    unpriced: number; // positions without live data
  };
  generatedAt: string;
}

/** Board purchases are held by `buyer`; instant sales are held by Owed's treasury. */
export function selectPositions(claims: Claim[], who: { wallet: string } | "owed"): Claim[] {
  return who === "owed" ? claims.filter((c) => c.status === "sold") : claims.filter((c) => c.status === "bought" && c.buyer === who.wallet);
}

export function costOf(c: Claim): number {
  if (c.status === "bought" && c.listing) return buyerTotalUsd(usdcFromBase(c.listing.askUsdcBaseUnits));
  return usdcFromBase(c.bidUsdcBaseUnits);
}

export function sumBook(positions: Position[], now = new Date()): Book {
  const priced = positions.filter((p) => p.risk);
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const sum = (f: (r: ClaimRisk) => number) => r2(priced.reduce((a, p) => a + f(p.risk!), 0));
  return {
    positions,
    totals: {
      count: positions.length,
      claimUsd: sum((r) => r.claimUsd),
      costUsd: sum((r) => r.costUsd ?? 0),
      marketUsd: priced.some((p) => p.risk!.markUsd === null) ? null : sum((r) => r.markUsd ?? 0),
      modelUsd: sum((r) => r.modelUsd),
      lowUsd: sum((r) => r.lowUsd),
      highUsd: sum((r) => r.highUsd),
      unpriced: positions.length - priced.length,
    },
    generatedAt: now.toISOString(),
  };
}

export async function buildBook(claims: Claim[], who: { wallet: string } | "owed"): Promise<Book> {
  const mine = selectPositions(claims, who);
  const outlooks = new Map<string, Outlook | null>();
  for (const id of new Set(mine.map((c) => c.hackId))) {
    const p = getOutlook(id);
    outlooks.set(id, p ? await p.catch(() => null) : null);
  }
  const positions = mine.map((c): Position => {
    const o = outlooks.get(c.hackId) ?? null;
    return {
      id: c.id,
      hackId: c.hackId,
      hackName: getHack(c.hackId)?.name ?? c.hackId,
      demo: c.demo,
      acquiredVia: c.status === "bought" ? "board" : "instant",
      risk: o ? riskFromOutlook(o, c.verifiedLossUsd, costOf(c)) : null,
    };
  });
  return sumBook(positions);
}
