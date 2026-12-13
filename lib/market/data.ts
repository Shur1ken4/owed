/**
 * Live data for an incident's claim market: listings (asks), Owed pool's firm bid ladder, recent fills with their
 * on-chain times, and a price history. Every price is CoinGecko/GeckoTerminal data or a real devnet trade.
 */
import { listClaims, type Claim } from "@/lib/claims/store";
import { publicClaim, type PublicClaim } from "@/lib/claims/public";
import { poolOhlcv } from "@/lib/coingecko";
import { claimsSupported, getHack } from "@/lib/hacks";
import { getOutlook, quote, type Outlook } from "@/lib/pricing/outlook";
import { reconcileListing } from "@/lib/solana/market";
import { LIMITS, rpcUrl } from "@/lib/solana/config";
import { BID_LADDER_USD, buildBook, fillsFrom, type Book, type Fill } from "./book";

// The public devnet RPC rate-limits hard (429 + multi-second retries). A listing's on-chain check is remembered for
// 20 s per claim and status, and a check slower than 3 s falls back to the stored status for this page view.
// The page is a view: the buy itself always re-verifies on chain. The store is read fresh every time, so a sale or
// a new listing shows at once.
const RECONCILE_TTL_MS = 20_000;
const RECONCILE_WAIT_MS = 3_000;
const reconciled = new Map<string, { at: number; p: Promise<Claim> }>();

function reconcileCached(c: Claim): Promise<Claim> {
  const key = `${c.id}:${c.status}`;
  const hit = reconciled.get(key);
  if (hit && Date.now() - hit.at < RECONCILE_TTL_MS) return hit.p;
  const p = reconcileListing(c).catch(() => c);
  reconciled.set(key, { at: Date.now(), p });
  return Promise.race([p, new Promise<Claim>((r) => setTimeout(() => r(c), RECONCILE_WAIT_MS))]);
}

/** Listed claims, re-checked against the chain (a listing bought elsewhere drops out). */
export async function activeListings(): Promise<{ all: Claim[]; listed: PublicClaim[] }> {
  const all = await listClaims();
  const active = await Promise.all(all.filter((c) => c.status === "listing" || c.status === "listed").map(reconcileCached));
  return { all, listed: await Promise.all(active.filter((c) => c.status === "listed").map(publicClaim)) };
}

/** Owed pool's firm instant bid at each ladder size: the same model and per-claim cap as the real offer. */
export function bidLadder(o: Outlook, hackId: string) {
  const hack = getHack(hackId);
  if (!hack || !claimsSupported(hack)) return [];
  return BID_LADDER_USD.map((sizeUsd) => {
    const q = quote(o, sizeUsd, LIMITS.maxBidUsdc).owed;
    return { sizeUsd, bidUsd: q.bidUsd, limitedBy: q.limitedBy };
  });
}

export function bookFor(o: Outlook | null, hackId: string, listed: PublicClaim[]): Book {
  const asks = listed.filter((r) => r.hackId === hackId && r.askUsd !== null).map((r) => ({ claimId: r.id, claimUsd: r.claimUsd, askUsd: r.askUsd! }));
  return buildBook(asks, o ? bidLadder(o, hackId) : []);
}

// ---- fills, timed by the chain itself (devnet) ----
const blockTimeCache = new Map<string, number>();
const blockTimeMiss = new Map<string, number>(); // failed lookups: don't retry for a minute (devnet rate limits)

async function blockTime(signature: string): Promise<number | null> {
  if (blockTimeCache.has(signature)) return blockTimeCache.get(signature)!;
  if (Date.now() - (blockTimeMiss.get(signature) ?? 0) < 60_000) return null;
  try {
    const res = await fetch(rpcUrl(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction", params: [signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0, encoding: "json" }] }),
      signal: AbortSignal.timeout(4_000),
      cache: "no-store",
    });
    const j = (await res.json()) as { result?: { blockTime?: number | null } | null };
    const t = j.result?.blockTime ? j.result.blockTime * 1000 : null;
    if (t !== null) blockTimeCache.set(signature, t); // final once confirmed: cache forever
    else blockTimeMiss.set(signature, Date.now());
    return t;
  } catch {
    blockTimeMiss.set(signature, Date.now());
    return null;
  }
}

export interface TimedFill extends Fill {
  at: number | null; // ms, from the block time on devnet
}

export async function recentFills(all: Claim[], hackId: string, limit = 8): Promise<TimedFill[]> {
  const mine = all
    .filter((c) => c.hackId === hackId)
    .map((c) => ({ ...c, askUsdcBaseUnits: c.listing?.askUsdcBaseUnits ?? null }));
  const fills = fillsFrom(mine).slice(-limit);
  const timed = await Promise.all(fills.map(async (f) => ({ ...f, at: await blockTime(f.signature) })));
  return timed.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
}

// ---- price history ----
export interface PriceHistory {
  kind: "claim" | "token";
  label: string; // what the line is
  unit: "rate" | "usd"; // rate = US$ per $1 of claim
  points: [number, number][]; // [ms, value]
  source: string;
  fetchedAt: string;
}

/**
 * With a recovery token: its daily close on the deepest active pool, per $1 of claim (= the market price of a claim).
 * Without one: the protocol's token over the last 7 days (e.g. Hylo's hyUSD depeg), from /coins/markets.
 */
export async function priceHistory(o: Outlook, hackId: string): Promise<PriceHistory | null> {
  const hack = getHack(hackId);
  const rt = o.recoveryToken;
  const pool = rt?.pools.find((p) => p.active);
  if (hack?.recovery_token && rt && pool) {
    try {
      const r = await poolOhlcv(hack.recovery_token.network, pool.pool, "day", { limit: 60, currency: "usd", token: rt.mint });
      const pts = r.data.data.attributes.ohlcv_list
        .map(([t, , , , close]) => [t * 1000, close / rt.claimUsdPerToken] as [number, number])
        .filter(([, v]) => Number.isFinite(v) && v > 0)
        .sort((a, b) => a[0] - b[0]);
      if (pts.length >= 2) return { kind: "claim", label: `${rt.symbol} price per $1 of claim (${pool.name}, daily close)`, unit: "rate", points: pts, source: "geckoterminal", fetchedAt: r.fetchedAt };
    } catch {
      /* fall through to the protocol token */
    }
  }
  const pt = o.protocolToken;
  if (pt && pt.sparkline7d.length >= 2) {
    const end = Date.parse(o.generatedAt);
    const step = (7 * 24 * 3600_000) / (pt.sparkline7d.length - 1);
    return {
      kind: "token",
      label: `${pt.symbol} (${pt.role}), last 7 days`,
      unit: "usd",
      points: pt.sparkline7d.map((v, i) => [end - (pt.sparkline7d.length - 1 - i) * step, v] as [number, number]),
      source: "coingecko",
      fetchedAt: o.generatedAt,
    };
  }
  return null;
}

export async function outlookOrNull(hackId: string): Promise<Outlook | null> {
  try {
    return (await getOutlook(hackId)) ?? null;
  } catch {
    return null;
  }
}
