/**
 * Two market-risk signals for a recovery token, from CoinGecko on-chain (GeckoTerminal) data. Pure functions.
 *  - Concentration: how much of the supply the biggest wallets hold (/tokens/{t}/top_holders). If a few wallets
 *    hold most of it, one of them selling can crash the price a claim is marked at.
 *  - Flow: last-24h buys vs sells on the deepest active pool (/pools/{p}/trades). Persistent net selling is
 *    pressure on the market-implied recovery rate.
 */

export type RiskLevel = "low" | "medium" | "high";

export interface Concentration {
  top1Pct: number;
  top10Pct: number;
  holdersCounted: number;
  level: RiskLevel;
  updatedAt: string | null;
}

export interface Flow {
  buysUsd: number;
  sellsUsd: number;
  netUsd: number; // buys − sells
  trades: number;
  largestSellUsd: number;
  fromUtc: string | null;
  toUtc: string | null;
}

const n = (v: unknown) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

/** High if the largest wallet holds ≥ 20% or the top 10 hold ≥ 50%; medium if the top 10 hold ≥ 30%. */
export function concentration(holders: Array<Record<string, unknown>>, updatedAt: string | null = null): Concentration | null {
  const pcts = holders
    .map((h) => ({ rank: n(h.rank), pct: n(h.percentage) }))
    .filter((h) => h.pct > 0 && h.pct <= 100)
    .sort((a, b) => a.rank - b.rank)
    .map((h) => h.pct);
  if (pcts.length === 0) return null;
  const top1Pct = Math.max(...pcts);
  const top10Pct = Math.min(100, pcts.slice(0, 10).reduce((a, b) => a + b, 0));
  const level: RiskLevel = top1Pct >= 20 || top10Pct >= 50 ? "high" : top10Pct >= 30 ? "medium" : "low";
  return { top1Pct, top10Pct, holdersCounted: Math.min(10, pcts.length), level, updatedAt };
}

/**
 * Sums trades of `mint` (anomalous trades excluded). Direction comes from the token addresses (sold = the token
 * went into the pool), because a pool's own "buy/sell" label is relative to its base token, which may be the other side.
 */
export function flow(trades: Array<Record<string, unknown>>, mint: string): Flow | null {
  const side = (t: Record<string, unknown>) => (t.from_token_address === mint ? "sell" : t.to_token_address === mint ? "buy" : null);
  const ok = trades.filter((t) => t.is_anomalous !== true && side(t) !== null).map((t): Record<string, unknown> => ({ ...t, kind: side(t) }));
  if (ok.length === 0) return null;
  let buysUsd = 0,
    sellsUsd = 0,
    largestSellUsd = 0;
  const times: string[] = [];
  for (const t of ok) {
    const v = n(t.volume_in_usd);
    if (t.kind === "buy") buysUsd += v;
    else {
      sellsUsd += v;
      largestSellUsd = Math.max(largestSellUsd, v);
    }
    if (typeof t.block_timestamp === "string") times.push(t.block_timestamp);
  }
  times.sort();
  return { buysUsd, sellsUsd, netUsd: buysUsd - sellsUsd, trades: ok.length, largestSellUsd, fromUtc: times[0] ?? null, toUtc: times.at(-1) ?? null };
}
