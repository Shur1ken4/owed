/**
 * The order book of one incident's claim market, from what really exists:
 *   asks = victims' listings (each a whole claim at a fixed price),
 *   bids = Owed pool's firm instant bid, which depends on the claim size (same model and cap as the real offer).
 * Prices are "rates": US$ paid per $1 of verified loss. Pure, unit-tested.
 */

export interface Listing {
  claimId: string;
  claimUsd: number;
  askUsd: number;
}

export interface BookAsk extends Listing {
  rate: number; // ask / claim
}

export interface BookBid {
  sizeUsd: number; // claim size this bid applies to
  bidUsd: number;
  rate: number; // bid / size
  limitedBy: string; // why the bid is this number ("model", "market", "cap")
}

export interface Book {
  asks: BookAsk[]; // cheapest first
  bids: BookBid[]; // best rate first
  bestAsk: BookAsk | null;
  bestBid: BookBid | null;
  /** best ask − best bid, in rate (¢ per $1 ÷ 100). Null when a side is empty. */
  spreadRate: number | null;
  askDepthUsd: number; // sum of claim sizes on offer
}

/** Claim sizes Owed shows a firm bid for. */
export const BID_LADDER_USD = [1_000, 10_000, 100_000, 1_000_000] as const;

export function buildBook(listings: Listing[], bids: Omit<BookBid, "rate">[]): Book {
  const asks = listings
    .filter((l) => l.claimUsd > 0 && l.askUsd > 0)
    .map((l) => ({ ...l, rate: l.askUsd / l.claimUsd }))
    .sort((a, b) => a.rate - b.rate || b.claimUsd - a.claimUsd);
  const bidRows = bids
    .filter((b) => b.sizeUsd > 0 && b.bidUsd > 0)
    .map((b) => ({ ...b, rate: b.bidUsd / b.sizeUsd }))
    .sort((a, b) => b.rate - a.rate || a.sizeUsd - b.sizeUsd);
  const bestAsk = asks[0] ?? null;
  const bestBid = bidRows[0] ?? null;
  return {
    asks,
    bids: bidRows,
    bestAsk,
    bestBid,
    spreadRate: bestAsk && bestBid ? bestAsk.rate - bestBid.rate : null,
    askDepthUsd: asks.reduce((s, a) => s + a.claimUsd, 0),
  };
}

export interface Fill {
  claimId: string;
  kind: "pool" | "p2p"; // sold to Owed's pool, or bought from another victim on the board
  claimUsd: number;
  paidUsd: number;
  rate: number;
  signature: string;
}

/** Trades that happened: claims sold to Owed's pool and claims bought on the board (devnet). */
export function fillsFrom(
  claims: { id: string; status: string; verifiedLossUsd: number; bidUsdcBaseUnits: string; saleSignature: string | null; buySignature?: string | null; askUsdcBaseUnits?: string | null }[],
): Fill[] {
  const out: Fill[] = [];
  for (const c of claims) {
    if (!(c.verifiedLossUsd > 0)) continue;
    if (c.status === "sold" && c.saleSignature && c.saleSignature !== "reconciled-from-chain") {
      const paid = Number(c.bidUsdcBaseUnits) / 1e6;
      out.push({ claimId: c.id, kind: "pool", claimUsd: c.verifiedLossUsd, paidUsd: paid, rate: paid / c.verifiedLossUsd, signature: c.saleSignature });
    } else if (c.status === "bought" && c.buySignature && c.askUsdcBaseUnits) {
      const paid = Number(c.askUsdcBaseUnits) / 1e6;
      out.push({ claimId: c.id, kind: "p2p", claimUsd: c.verifiedLossUsd, paidUsd: paid, rate: paid / c.verifiedLossUsd, signature: c.buySignature });
    }
  }
  return out;
}

export interface LossSegment {
  key: "recovered" | "frozen" | "pledged" | "attacker" | "untraced";
  label: string;
  usd: number;
  share: number; // of total loss, 0..1
}

/**
 * Where the money lost in a hack is now, as shares of the total loss: paid back, frozen, pledged, still in the
 * published attacker wallets (capped at the attacker's take), and the rest not traced. Segments are filled in that
 * order and never add up to more than the loss. Pure, unit-tested.
 */
export function lossBreakdown(totalLossUsd: number, parts: { recoveredUsd: number; frozenUsd: number; pledgedUsd: number; attackerUsd: number | null }): LossSegment[] {
  if (!(totalLossUsd > 0)) return [];
  let left = totalLossUsd;
  const take = (v: number | null) => {
    const x = Math.max(0, Math.min(v ?? 0, left));
    left -= x;
    return x;
  };
  const rows: Omit<LossSegment, "share">[] = [
    { key: "recovered", label: "Paid back", usd: take(parts.recoveredUsd) },
    { key: "frozen", label: "Frozen", usd: take(parts.frozenUsd) },
    { key: "pledged", label: "Pledged, not paid", usd: take(parts.pledgedUsd) },
    { key: "attacker", label: "Still in attacker wallets", usd: take(parts.attackerUsd) },
  ];
  rows.push({ key: "untraced", label: "Not traced", usd: left });
  return rows.filter((r) => r.usd > 0).map((r) => ({ ...r, share: r.usd / totalLossUsd }));
}
