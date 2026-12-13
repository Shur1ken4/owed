/**
 * Recovery Outlook for one incident: "what is a claim on this hack worth?"
 * Every number carries its source (registry URL or CoinGecko endpoint) and a timestamp.
 *   1. Stolen funds now — published attacker wallets valued live (stolenFunds.ts)
 *   2. Recovery progress — recovered / pledged / frozen, from the sourced registry
 *   3. Protocol token health — price, market cap, change since the hack (CoinGecko)
 *   4. Recovery-token market — price per $1 of claim, liquidity, volume, pools (GeckoTerminal via CoinGecko)
 * Plus quote(): Owed's instant bid vs DEX exit vs redeem-now vs hold, for a given claim size.
 */
import { getHack } from "../hacks";
import type { Hack } from "../hacks/schema";
import { coinMarkets, hasProKey, historicalPrice, poolTrades, tokenInfo, tokenPools, topHolders } from "../coingecko";
import { computeBid, DEFAULT_ASSUMPTIONS, type Bid, type BidAssumptions } from "./bid";
import { dexExit, marketPrice, parsePools, type DexExit, type PoolDepth } from "./dexExit";
import { concentration, flow, type Concentration, type Flow } from "./marketRisk";
import { stolenFunds, type StolenFunds } from "./stolenFunds";

export interface Src {
  label: string;
  url?: string; // registry source
  endpoint?: string; // CoinGecko endpoint (no key)
  fetchedAt?: string;
}

export interface Outlook {
  hack: { id: string; name: string; dateUtc: string; totalLossUsd: number; sources: string[] };
  stolenFunds: StolenFunds;
  /** Stolen funds the model counts: wallet value, capped at the reported attacker take (if any). */
  stolenCountedUsd: number | null;
  /** Set when the wallets hold more than the attacker reportedly kept. */
  stolenCap: null | { takeUsd: number; source: string; note?: string };
  recovery: {
    recoveredUsd: number;
    pledgedUsd: number;
    frozenUsd: number;
    items: Hack["recovery_progress"]["items"];
  };
  protocolToken: null | {
    symbol: string;
    role: string; // e.g. "Protocol token", "Hylo's stablecoin"
    coingeckoId: string;
    priceUsd: number | null;
    marketCapUsd: number | null;
    priceAtHackUsd: number | null;
    changeSinceHackPct: number | null;
    sparkline7d: number[];
    image: string | null;
    error?: string;
  };
  recoveryToken: null | {
    symbol: string;
    mint: string;
    claimUsdPerToken: number;
    priceUsd: number | null; // lowest price among ACTIVE pools (conservative, pump-resistant)
    marketRate: number | null; // price per $1 of claim
    redemptionPerToken: number | null;
    liquidityUsd: number; // active pools only
    volume24hUsd: number;
    pools: PoolDepth[];
    holders: number | null;
    gtScore: number | null;
    /** Share of supply held by the biggest wallets (CoinGecko top_holders). */
    concentration: Concentration | null;
    /** Last-24h buys vs sells on the deepest active pool (CoinGecko pool trades). */
    flow: (Flow & { pool: string; poolName: string }) | null;
    error?: string;
  };
  sources: Src[];
  generatedAt: string;
}

const num = (v: unknown) => (Number.isFinite(Number(v)) && v !== null && v !== undefined ? Number(v) : null);

export async function buildOutlook(hack: Hack): Promise<Outlook> {
  const sources: Src[] = [{ label: "Incident facts (loss, recovery, attacker addresses)", url: hack.sources[0] }];
  const sum = (kind: string) => hack.recovery_progress.items.filter((i) => i.kind === kind).reduce((a, i) => a + (i.amount_usd ?? 0), 0);

  const [funds, protocolToken, recoveryToken] = await Promise.all([
    stolenFunds(hack),
    (async (): Promise<Outlook["protocolToken"]> => {
      const pt = hack.protocol_token;
      if (!pt) return null;
      const out: NonNullable<Outlook["protocolToken"]> = { symbol: pt.symbol, role: pt.role ?? "Protocol token", coingeckoId: pt.coingecko_id, priceUsd: null, marketCapUsd: null, priceAtHackUsd: null, changeSinceHackPct: null, sparkline7d: [], image: null };
      try {
        const m = await coinMarkets([pt.coingecko_id]);
        const row = m.data[0] ?? {};
        out.priceUsd = num(row.current_price);
        out.marketCapUsd = num(row.market_cap);
        out.image = typeof row.image === "string" && row.image.startsWith("https://") ? row.image : null;
        out.sparkline7d = ((row.sparkline_in_7d as { price?: number[] } | undefined)?.price ?? []).filter(Number.isFinite);
        sources.push({ label: `${pt.symbol} price, market cap, 7-day sparkline`, endpoint: m.endpoint, fetchedAt: m.fetchedAt });
      } catch (e) {
        out.error = "CoinGecko market data unavailable right now.";
        console.error("[outlook] protocol token", (e as Error).message);
        return out;
      }
      try {
        const h = await historicalPrice(pt.coingecko_id, new Date(hack.date_utc.value));
        out.priceAtHackUsd = h.data.priceUsd;
        sources.push({ label: `${pt.symbol} price at the hack (${h.data.pointTime})`, endpoint: h.endpoint, fetchedAt: h.fetchedAt });
        if (out.priceUsd !== null && out.priceAtHackUsd) out.changeSinceHackPct = (out.priceUsd / out.priceAtHackUsd - 1) * 100;
      } catch (e) {
        out.error = hasProKey() ? "Price at the hack unavailable from CoinGecko right now." : "Price at the hack needs CoinGecko's paid plan for dates over 365 days ago (no key configured on this server).";
        console.warn("[outlook] protocol token history", (e as Error).message);
      }
      return out;
    })(),
    (async (): Promise<Outlook["recoveryToken"]> => {
      const rt = hack.recovery_token;
      if (!rt) return null;
      const out: NonNullable<Outlook["recoveryToken"]> = {
        symbol: rt.symbol,
        mint: rt.mint,
        claimUsdPerToken: rt.claim_usd_per_token.value,
        priceUsd: null,
        marketRate: null,
        redemptionPerToken: rt.redemption_per_token?.value ?? null,
        liquidityUsd: 0,
        volume24hUsd: 0,
        pools: [],
        holders: null,
        gtScore: null,
        concentration: null,
        flow: null,
      };
      if (rt.redemption_per_token) sources.push({ label: `${rt.symbol} redemption value`, url: rt.redemption_per_token.sources[0] });
      try {
        const p = await tokenPools(rt.network, rt.mint);
        out.pools = parsePools(p.data.data, rt.network, rt.mint).sort((a, b) => b.reserveUsd - a.reserveUsd);
        sources.push({ label: `${rt.symbol} pools, prices, liquidity, volume`, endpoint: p.endpoint, fetchedAt: p.fetchedAt });
        out.priceUsd = marketPrice(out.pools);
        out.marketRate = out.priceUsd === null ? null : out.priceUsd / rt.claim_usd_per_token.value;
        const active = out.pools.filter((x) => x.active);
        out.liquidityUsd = active.reduce((a, x) => a + x.reserveUsd, 0);
        out.volume24hUsd = out.pools.reduce((a, x) => a + x.volume24hUsd, 0);
      } catch (e) {
        out.error = "On-chain market data unavailable right now.";
        console.error("[outlook] pools", (e as Error).message);
      }
      try {
        const i = await tokenInfo(rt.network, rt.mint);
        const a = i.data.data.attributes;
        out.holders = num((a.holders as { count?: unknown } | undefined)?.count);
        out.gtScore = num(a.gt_score);
        sources.push({ label: `${rt.symbol} holders, GT Score`, endpoint: i.endpoint, fetchedAt: i.fetchedAt });
      } catch {
        /* optional */
      }
      // Market-risk signals (optional: shown when CoinGecko returns them, never estimated).
      const deepest = out.pools.find((x) => x.active);
      const [h, t] = await Promise.allSettled([
        topHolders(rt.network, rt.mint, 10),
        deepest ? poolTrades(rt.network, deepest.pool) : Promise.reject(new Error("no active pool")),
      ]);
      if (h.status === "fulfilled") {
        const a = h.value.data.data.attributes;
        out.concentration = concentration(a.holders ?? [], a.last_updated_at ?? null);
        if (out.concentration) sources.push({ label: `${rt.symbol} top holders (concentration)`, endpoint: h.value.endpoint, fetchedAt: h.value.fetchedAt });
      }
      if (t.status === "fulfilled" && deepest) {
        const f = flow(t.value.data.data.map((x) => x.attributes), rt.mint);
        out.flow = f && { ...f, pool: deepest.pool, poolName: deepest.name };
        if (f) sources.push({ label: `${rt.symbol} last-24h trades on ${deepest.name}`, endpoint: t.value.endpoint, fetchedAt: t.value.fetchedAt });
      }
      return out;
    })(),
  ]);

  for (const w of funds.wallets) sources.push({ label: `Attacker wallet ${w.address.slice(0, 6)}… (published by)`, url: w.sourceUrl });

  return {
    hack: { id: hack.id, name: hack.name, dateUtc: hack.date_utc.value, totalLossUsd: hack.total_loss_usd.value, sources: hack.total_loss_usd.sources },
    stolenFunds: funds,
    stolenCountedUsd: funds.totalUsd === null ? null : hack.attacker_take_usd ? Math.min(funds.totalUsd, hack.attacker_take_usd.value) : funds.totalUsd,
    stolenCap:
      hack.attacker_take_usd && funds.totalUsd !== null && funds.totalUsd > hack.attacker_take_usd.value
        ? { takeUsd: hack.attacker_take_usd.value, source: hack.attacker_take_usd.sources[0], note: hack.attacker_take_usd.note }
        : null,
    recovery: {
      recoveredUsd: hack.recovery_progress.recovered_so_far_usd?.value ?? sum("recovered"),
      pledgedUsd: hack.recovery_progress.pledged_not_paid_usd?.value ?? sum("pledged"),
      frozenUsd: sum("frozen"),
      items: hack.recovery_progress.items,
    },
    protocolToken,
    recoveryToken,
    sources,
    generatedAt: new Date().toISOString(),
  };
}

// 60-second memo per hack: the outlook is the same for everyone, so it shouldn't cost quota per visitor.
const memo = new Map<string, { at: number; p: Promise<Outlook> }>();
export function getOutlook(hackId: string): Promise<Outlook> | null {
  const hack = getHack(hackId);
  if (!hack) return null;
  const hit = memo.get(hack.id);
  if (hit && Date.now() - hit.at < 60_000) return hit.p;
  const p = buildOutlook(hack);
  memo.set(hack.id, { at: Date.now(), p });
  p.catch(() => memo.delete(hack.id));
  return p;
}

export interface Quote {
  claimUsd: number;
  owed: Bid;
  dex: DexExit | null; // selling the recovery tokens on DEX now
  redeemNowUsd: number | null; // burning recovery tokens for the pool's current payout
  hold: { lowUsd: number; highUsd: number }; // range if you keep the claim (no time value)
  notes: string[];
}

/** Pure given an outlook: the four ways out for a claim of `claimUsd`. */
export function quote(o: Outlook, claimUsd: number, capUsd: number, a: BidAssumptions = DEFAULT_ASSUMPTIONS): Quote {
  const rt = o.recoveryToken;
  const owed = computeBid(
    {
      verifiedLossUsd: claimUsd,
      totalHackLossUsd: o.hack.totalLossUsd,
      recoveredUsd: o.recovery.recoveredUsd,
      pledgedUsd: o.recovery.pledgedUsd,
      frozenUsd: o.recovery.frozenUsd,
      stolenFundsNowUsd: o.stolenCountedUsd,
      marketRate: rt?.marketRate ?? null,
      capUsd,
    },
    a,
  );
  const tokens = rt ? claimUsd / rt.claimUsdPerToken : 0;
  const notes = [
    "Selling (to Owed or on a DEX) or redeeming gives up any future recovery payouts on this claim.",
    "Estimates, not financial advice. Probabilities are Owed's assumptions — change them and the numbers change.",
  ];
  if (o.stolenFunds.coverage !== "all_tokens") notes.push("Stolen-funds value covers native coins only (or is unavailable) — the recovery model is conservative.");
  return {
    claimUsd,
    owed,
    dex: rt ? dexExit(tokens, rt.pools) : null,
    redeemNowUsd: rt?.redemptionPerToken != null ? tokens * rt.redemptionPerToken : null,
    hold: { lowUsd: claimUsd * owed.holdRange.lowRate, highUsd: claimUsd * owed.holdRange.highRate },
    notes,
  };
}
