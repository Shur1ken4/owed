/**
 * DEX exit estimate: "if you sold this many recovery tokens on the DEX right now, what would you get?"
 * Inputs are CoinGecko/GeckoTerminal pool data (price + reserve_in_usd per pool).
 *
 * Model (an ESTIMATE, labelled as such in the UI): each pool is treated as a constant-product pool
 * holding half its reserve in the token and half in USD value, with a swap fee. The sale is split
 * across pools greedily in small chunks, always into the pool that pays most for the next chunk —
 * this is the optimal split for concave pool curves. Concentrated-liquidity pools (e.g. Meteora DLMM)
 * can be deeper near the price and thinner further out; we say so on screen.
 */

export interface PoolDepth {
  pool: string;
  name: string;
  dex: string;
  priceUsd: number; // price of the recovery token in this pool
  reserveUsd: number; // total pool liquidity (both sides)
  volume24hUsd: number;
  trades24h: number;
  /** Counts for price + depth only if it really trades (see ACTIVE_MIN_TRADES_24H / ACTIVE_MIN_RESERVE_USD). Stale pools show a stale price. */
  active: boolean;
}

/**
 * A pool counts only if it really trades: ≥ 5 trades in 24h and ≥ $1,000 liquidity.
 * Found on live DFX data: the largest pool by listed liquidity had 0 trades and a price ~3× the real market.
 */
export const ACTIVE_MIN_TRADES_24H = 5;
export const ACTIVE_MIN_RESERVE_USD = 1_000;

/**
 * Market price used by Owed = the LOWEST price among active pools. Conservative, and pumping one thin
 * pool can't raise Owed's bid (an attacker would have to move every active pool).
 */
export function marketPrice(pools: PoolDepth[]): number | null {
  const act = pools.filter((p) => p.active);
  return act.length ? Math.min(...act.map((p) => p.priceUsd)) : null;
}

type RawPool = { id?: string; attributes: Record<string, unknown>; relationships?: Record<string, unknown> };
const num = (v: unknown) => (typeof v === "string" || typeof v === "number" ? Number(v) : NaN);
const relId = (p: RawPool, k: string) => ((p.relationships?.[k] as { data?: { id?: string } } | undefined)?.data?.id ?? "") as string;

/** Pure: GeckoTerminal pools response → depth list for `mint`. Skips pools with missing/invalid numbers. */
export function parsePools(raw: RawPool[], network: string, mint: string): PoolDepth[] {
  const id = `${network}_${mint}`;
  const out: PoolDepth[] = [];
  for (const p of raw) {
    const a = p.attributes;
    const price = relId(p, "base_token") === id ? num(a.base_token_price_usd) : relId(p, "quote_token") === id ? num(a.quote_token_price_usd) : NaN;
    const reserve = num(a.reserve_in_usd);
    if (!(price > 0) || !(reserve > 0) || !Number.isFinite(price) || !Number.isFinite(reserve)) continue;
    const vol = num((a.volume_usd as Record<string, unknown> | undefined)?.h24);
    const tx = (a.transactions as Record<string, { buys?: unknown; sells?: unknown }> | undefined)?.h24;
    const trades = (Number(tx?.buys) || 0) + (Number(tx?.sells) || 0);
    out.push({
      pool: String(a.address),
      name: String(a.name ?? "").slice(0, 40),
      dex: relId(p, "dex"),
      priceUsd: price,
      reserveUsd: reserve,
      volume24hUsd: Number.isFinite(vol) ? vol : 0,
      trades24h: trades,
      active: trades >= ACTIVE_MIN_TRADES_24H && reserve >= ACTIVE_MIN_RESERVE_USD,
    });
  }
  return out;
}

export interface DexExit {
  tokens: number;
  spotValueUsd: number; // tokens × best pool price (what the screen price suggests)
  proceedsUsd: number; // estimated USD actually received
  avgPriceUsd: number;
  priceImpactPct: number; // 1 − proceeds / spot
  perPool: { pool: string; name: string; tokensSold: number; usdOut: number }[];
  model: string;
}

/** Only active pools are used (stale pools' liquidity may be out of range / unsellable). */
export function dexExit(tokens: number, allPools: PoolDepth[], feeBps = 30, steps = 500): DexExit | null {
  const pools = allPools.filter((p) => p.active);
  if (!(tokens > 0) || pools.length === 0) return null;
  const fee = 1 - feeBps / 10_000;
  const st = pools.map((p) => ({ p, x: p.reserveUsd / 2 / p.priceUsd, y: p.reserveUsd / 2, sold: 0, out: 0 }));
  const chunk = tokens / steps;
  const quote = (s: (typeof st)[number], dx: number) => (s.y * dx * fee) / (s.x + dx * fee);
  for (let i = 0; i < steps; i++) {
    let best = st[0];
    let bestOut = quote(best, chunk);
    for (const s of st.slice(1)) {
      const o = quote(s, chunk);
      if (o > bestOut) [best, bestOut] = [s, o];
    }
    best.x += chunk;
    best.y -= bestOut;
    best.sold += chunk;
    best.out += bestOut;
  }
  const proceeds = st.reduce((a, s) => a + s.out, 0);
  const spot = tokens * Math.max(...pools.map((p) => p.priceUsd)); // best screen price among active pools
  return {
    tokens,
    spotValueUsd: spot,
    proceedsUsd: proceeds,
    avgPriceUsd: proceeds / tokens,
    priceImpactPct: spot > 0 ? (1 - proceeds / spot) * 100 : 0,
    perPool: st.filter((s) => s.sold > 0).map((s) => ({ pool: s.p.pool, name: s.p.name, tokensSold: s.sold, usdOut: s.out })),
    model: `Constant-product estimate across ${pools.length} active pool(s), ${feeBps / 100}% fee, optimal split. Estimate — real fills vary.`,
  };
}
