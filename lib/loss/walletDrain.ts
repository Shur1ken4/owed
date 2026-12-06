/**
 * wallet_drain mode — for hacks/scams that emptied victims' own wallets.
 * 1. Read the wallet's transactions inside the hack window (Solana RPC, read-only).
 * 2. Keep only value that left the wallet AND arrived at a published attacker address (registry,
 *    every address has a source URL). Anything else is ignored — we never guess what was "stolen".
 * 3. Price every asset at the transfer's own timestamp with CoinGecko:
 *    coin price history → or, for long-tail tokens, the token's top pool OHLCV (GeckoTerminal).
 *    Unpriceable → listed in warnings, never invented.
 */
import type { Hack } from "../hacks/schema";
import { hasProKey, historicalPrice, poolOhlcv, tokenInfo, tokenPools } from "../coingecko";
import { add, fromRaw, mul, round, toDecimalString } from "./decimal";
import { getTransaction, isBase58Address, signaturesSince, type ParsedTx } from "./rpcRead";
import { solscanTx, type LossAsset, type LossReport } from "./types";

export const NATIVE_SOL = "native:SOL";
const KNOWN_COINS: Record<string, string> = {
  [NATIVE_SOL]: "solana",
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: "usd-coin",
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: "tether",
};

export interface DrainTransfer {
  signature: string;
  blockTime: number;
  mint: string; // token mint or NATIVE_SOL
  raw: bigint;
  decimals: number;
  to: string; // attacker address
}

/** Pure: value that left `wallet` and landed at an attacker address in this transaction. */
export function extractDrainTransfers(tx: ParsedTx, signature: string, wallet: string, attackers: Set<string>): DrainTransfer[] {
  if (!tx.meta || tx.meta.err || tx.blockTime === null) return [];
  const keys = tx.transaction.message.accountKeys.map((k) => k.pubkey);
  const out: DrainTransfer[] = [];

  // Native SOL
  const wi = keys.indexOf(wallet);
  if (wi >= 0) {
    const fee = wi === 0 ? BigInt(tx.meta.fee) : 0n; // fee payer is account 0 — fees aren't "stolen"
    const walletOut = BigInt(tx.meta.preBalances[wi]) - BigInt(tx.meta.postBalances[wi]) - fee;
    for (const [i, k] of keys.entries()) {
      if (!attackers.has(k)) continue;
      const gain = BigInt(tx.meta.postBalances[i]) - BigInt(tx.meta.preBalances[i]);
      const amt = walletOut < gain ? walletOut : gain;
      if (amt > 0n) out.push({ signature, blockTime: tx.blockTime, mint: NATIVE_SOL, raw: amt, decimals: 9, to: k });
    }
  }

  // SPL tokens, per mint: min(wallet decrease, attacker increase)
  const delta = (owner: string, mint: string) => {
    let d = 0n;
    const pre = new Map(tx.meta!.preTokenBalances.filter((b) => b.owner === owner && b.mint === mint).map((b) => [b.accountIndex, BigInt(b.uiTokenAmount.amount)]));
    const seen = new Set<number>();
    for (const b of tx.meta!.postTokenBalances.filter((b) => b.owner === owner && b.mint === mint)) {
      d += BigInt(b.uiTokenAmount.amount) - (pre.get(b.accountIndex) ?? 0n);
      seen.add(b.accountIndex);
    }
    for (const [i, v] of pre) if (!seen.has(i)) d -= v; // account closed
    return d;
  };
  const mints = new Map<string, number>();
  for (const b of [...tx.meta.preTokenBalances, ...tx.meta.postTokenBalances]) mints.set(b.mint, b.uiTokenAmount.decimals);
  for (const [mint, decimals] of mints) {
    const lost = -delta(wallet, mint);
    if (lost <= 0n) continue;
    for (const a of attackers) {
      const gained = delta(a, mint);
      const amt = lost < gained ? lost : gained;
      if (amt > 0n) out.push({ signature, blockTime: tx.blockTime, mint, raw: amt, decimals, to: a });
    }
  }
  return out;
}

export type Pricer = (mint: string, at: Date) => Promise<{ price: string; time: string; source: string } | null>;

/** CoinGecko pricer: coin history first, then the token's deepest pool's minute candles. */
export const coingeckoPricer: Pricer = async (mint, at) => {
  let coinId: string | undefined = KNOWN_COINS[mint];
  if (!coinId && mint !== NATIVE_SOL) {
    try {
      const info = await tokenInfo("solana", mint);
      coinId = (info.data.data.attributes.coingecko_coin_id as string | null) ?? undefined;
    } catch {
      /* fall through to pools */
    }
  }
  if (coinId) {
    try {
      const p = await historicalPrice(coinId, at);
      return { price: toDecimalString(p.data.priceUsd), time: p.data.pointTime, source: `CoinGecko ${coinId} · ${p.endpoint.split("?")[0]}` };
    } catch {
      /* fall through */
    }
  }
  if (mint === NATIVE_SOL) return null;
  try {
    const pools = (await tokenPools("solana", mint)).data.data;
    const best = pools.sort((a, b) => Number(b.attributes.reserve_in_usd) - Number(a.attributes.reserve_in_usd))[0];
    if (!best) return null;
    const pool = String(best.attributes.address);
    const t = Math.floor(at.getTime() / 1000);
    const o = await poolOhlcv("solana", pool, "minute", { beforeTimestamp: t + 60, limit: 10, token: mint });
    const c = o.data.data.attributes.ohlcv_list.reduce<[number, number, number, number, number, number] | undefined>(
      (best, x) => (!best || Math.abs(x[0] - t) < Math.abs(best[0] - t) ? x : best),
      undefined,
    );
    if (!c || Math.abs(c[0] - t) > 3600) return null; // no candle within an hour → don't pretend
    return { price: toDecimalString(c[4]), time: new Date(c[0] * 1000).toISOString(), source: `GeckoTerminal pool ${pool} minute OHLCV close` };
  } catch {
    return null;
  }
};

export async function priceTransfers(transfers: DrainTransfer[], pricer: Pricer): Promise<{ assets: LossAsset[]; total: string | null; warnings: string[] }> {
  const assets: LossAsset[] = [];
  const warnings: string[] = [];
  let total = "0";
  let anyPriced = false;
  for (const t of transfers) {
    const amount = fromRaw(t.raw, t.decimals);
    const at = new Date(t.blockTime * 1000);
    const p = await pricer(t.mint, at);
    const symbol = t.mint === NATIVE_SOL ? "SOL" : t.mint.slice(0, 4) + "…";
    if (!p) {
      const tooOldForFreeApi = !hasProKey() && Date.now() - at.getTime() > 365 * 86_400_000;
      warnings.push(
        `Could not price ${amount} of ${t.mint} at ${at.toISOString()} — excluded from the total, not guessed.` +
          (tooOldForFreeApi ? " (CoinGecko's keyless API only reaches back 365 days; this server has no paid key configured.)" : ""),
      );
      assets.push({ symbol, mint: t.mint, amount, priceUsdAtHack: null, priceTime: null, priceSource: "unavailable", valueUsd: null });
      continue;
    }
    const value = round(mul(amount, p.price), 2);
    total = add(total, value);
    anyPriced = true;
    assets.push({ symbol, mint: t.mint, amount, priceUsdAtHack: p.price, priceTime: p.time, priceSource: p.source, valueUsd: value });
  }
  return { assets, total: anyPriced ? round(total, 2) : null, warnings };
}

export async function walletDrainLoss(hack: Hack, wallet: string, pricer: Pricer = coingeckoPricer): Promise<LossReport> {
  if (!isBase58Address(wallet)) throw new Error("invalid wallet");
  const attackers = new Set(hack.attacker_wallets.filter((w) => w.network === "solana" && w.verified).map((w) => w.address));
  const warnings: string[] = [];
  if (attackers.size === 0) warnings.push("No published Solana attacker addresses for this incident — losses can't be traced on-chain.");
  const start = Math.floor(Date.parse(hack.date_utc.value) / 1000) - 3600;
  const end = hack.hack_window_end_utc ? Math.floor(Date.parse(hack.hack_window_end_utc.value) / 1000) + 3600 : start + 7 * 86400;

  const MAX_TX = 100;
  let sigs: { signature: string }[] = [];
  if (attackers.size) {
    const r = await signaturesSince(wallet, start, end);
    const ok = r.sigs.filter((s) => !s.err);
    if (!r.complete) warnings.push("This wallet has too much later activity to scan back to the hack in one go — the loss shown may be incomplete (it can only be lower than the truth, never higher).");
    if (ok.length > MAX_TX) warnings.push(`Only the first ${MAX_TX} of ${ok.length} transactions in the hack window were checked — the loss shown may be incomplete.`);
    sigs = ok.slice(-MAX_TX); // oldest first: drains happen at the start of the window
  }
  const transfers: DrainTransfer[] = [];
  for (const s of sigs) {
    const tx = await getTransaction(s.signature);
    if (tx) transfers.push(...extractDrainTransfers(tx, s.signature, wallet, attackers));
  }
  if (attackers.size && transfers.length === 0) warnings.push("No transfers from this wallet to a published attacker address during the hack window.");
  const priced = await priceTransfers(transfers, pricer);

  return {
    hackId: hack.id,
    wallet,
    method: "wallet_drain",
    evidenceTier: "onchain_traced",
    assets: priced.assets,
    totalUsd: priced.total,
    sourceTxs: [...new Set(transfers.map((t) => t.signature))].map((s) => ({ signature: s, network: "solana", explorer: solscanTx(s), note: "Transfer to a published attacker address" })),
    warnings: [...warnings, ...priced.warnings],
    computedAt: new Date().toISOString(),
  };
}
