/**
 * "Where is the stolen money now, and what is it worth?" — live, per published attacker wallet.
 *
 * Primary (CoinGecko Analyst plan): /onchain/wallets/{address}/balances → every token, valued by CoinGecko.
 * Fallback (no Analyst key, e.g. a judge running locally on a free key): native coin balance only
 * (Solana RPC getBalance / Ethereum eth_getBalance), priced with CoinGecko /simple/price — and labelled
 * "native coin only" so it is never mistaken for the full picture.
 * Last movement: newest Solana signature (RPC) or newest token transfer (CoinGecko, Analyst).
 */
import type { AttackerWallet, Hack } from "../hacks/schema";
import { hasProKey, simplePrice, walletBalances, walletTransfers } from "../coingecko";
import { rpc } from "../loss/rpcRead";
import { ethBalanceWei } from "./evmRead";

export interface Holding {
  symbol: string;
  amount: string;
  priceUsd: number | null;
  valueUsd: number | null;
}

export interface WalletValue {
  address: string;
  network: string;
  role: string;
  sourceUrl: string; // who published this address
  valueUsd: number | null;
  coverage: "all_tokens" | "native_only" | "unavailable";
  holdings: Holding[]; // top 5 by value
  lastMovementUtc: string | null;
  dataSource: string; // endpoint(s) behind the number
  error?: string;
}

export interface StolenFunds {
  totalUsd: number | null; // sum of wallets we could value
  coverage: "all_tokens" | "partial" | "native_only" | "unavailable";
  walletsValued: number;
  wallets: WalletValue[];
  note: string;
}

const NATIVE: Record<string, { coinId: string; symbol: string; decimals: number }> = {
  solana: { coinId: "solana", symbol: "SOL", decimals: 9 },
  eth: { coinId: "ethereum", symbol: "ETH", decimals: 18 },
};

const n = (v: unknown) => (v === null || v === undefined ? null : Number.isFinite(Number(v)) ? Number(v) : null);

/** Pure: CoinGecko balances response → WalletValue fields (+ whether it included the native coin at all). */
export function parseBalances(attrs: Record<string, unknown>): { valueUsd: number | null; holdings: Holding[]; hasNative: boolean } {
  const rows = (Array.isArray(attrs.balances) ? attrs.balances : []) as Record<string, unknown>[];
  const holdings = rows
    .map((b) => ({
      symbol: String(b.symbol ?? "?").slice(0, 16),
      amount: String(b.balance ?? b.balance_raw ?? "0"),
      priceUsd: n(b.price_usd),
      valueUsd: n(b.value_usd),
    }))
    .sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1))
    .slice(0, 5);
  return { valueUsd: n(attrs.total_value_usd), holdings, hasNative: rows.some((b) => b.token_type === "native") };
}

/**
 * Pure: CoinGecko's wallet endpoint sometimes returns a wallet's tokens without its native coin (seen Dec 13, 2026:
 * a Drift holding wallet with ~56,600 ETH came back as $0.11 of dust). When that happens, the native balance read
 * from the chain (priced by CoinGecko) is added, so the total is never silently 99% short.
 */
export function addNative(p: { valueUsd: number | null; holdings: Holding[] }, native: Holding | null): { valueUsd: number | null; holdings: Holding[] } {
  if (!native || native.valueUsd === null || !(native.valueUsd > 0)) return p;
  return {
    valueUsd: (p.valueUsd ?? 0) + native.valueUsd,
    holdings: [native, ...p.holdings].sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1)).slice(0, 5),
  };
}

async function lastMovement(w: AttackerWallet): Promise<string | null> {
  try {
    if (w.network === "solana") {
      const s = await rpc<{ blockTime: number | null }[]>("getSignaturesForAddress", [w.address, { limit: 1 }]);
      return s[0]?.blockTime ? new Date(s[0].blockTime * 1000).toISOString() : null;
    }
    if (hasProKey()) {
      const to = Math.floor(Date.now() / 1000);
      const t = await walletTransfers(w.network, w.address, { from: to - 30 * 86400, to });
      const times = t.data.data.map((x) => Date.parse(String(x.attributes.block_timestamp))).filter(Number.isFinite);
      return times.length ? new Date(Math.max(...times)).toISOString() : null; // null = no token transfer in 30 days
    }
  } catch {
    /* unknown, not invented */
  }
  return null;
}

async function valueWallet(w: AttackerWallet, nativePrices: Record<string, number>): Promise<WalletValue> {
  const base = { address: w.address, network: w.network, role: w.role, sourceUrl: w.source_url };
  const last = await lastMovement(w);
  const nat = NATIVE[w.network];
  const price = nat ? nativePrices[nat.coinId] : undefined;
  const readNative = async (): Promise<Holding | null> => {
    if (!nat || price === undefined) return null;
    const raw = w.network === "solana" ? BigInt((await rpc<{ value: number }>("getBalance", [w.address])).value) : await ethBalanceWei(w.address);
    const amount = Number(raw) / 10 ** nat.decimals;
    return { symbol: nat.symbol, amount: String(amount), priceUsd: price, valueUsd: amount * price };
  };
  const rpcName = w.network === "solana" ? "Solana RPC getBalance" : "Ethereum RPC eth_getBalance";
  if (hasProKey()) {
    try {
      const r = await walletBalances(w.address, [w.network]);
      const { hasNative, ...parsed } = parseBalances(r.data.data.attributes);
      if (hasNative) return { ...base, ...parsed, coverage: "all_tokens", lastMovementUtc: last, dataSource: `CoinGecko ${r.endpoint}` };
      const native = await readNative().catch(() => null);
      const merged = addNative(parsed, native);
      const added = merged !== parsed;
      return {
        ...base,
        ...merged,
        coverage: "all_tokens",
        lastMovementUtc: last,
        dataSource: `CoinGecko ${r.endpoint}${added ? ` + ${nat!.symbol} from ${rpcName} × CoinGecko /simple/price (CoinGecko's wallet data had no ${nat!.symbol} row)` : ""}`,
      };
    } catch {
      /* fall back to native-only below */
    }
  }
  if (!nat || price === undefined) return { ...base, valueUsd: null, coverage: "unavailable", holdings: [], lastMovementUtc: last, dataSource: "—", error: hasProKey() ? `No live balance source for ${w.network} wallets yet.` : "No data source for this network without the CoinGecko Analyst key." };
  try {
    const h = (await readNative())!;
    return {
      ...base,
      valueUsd: h.valueUsd,
      coverage: "native_only",
      holdings: [h],
      lastMovementUtc: last,
      dataSource: `${rpcName} × CoinGecko /simple/price (${nat.coinId})`,
    };
  } catch (e) {
    return { ...base, valueUsd: null, coverage: "unavailable", holdings: [], lastMovementUtc: last, dataSource: "—", error: (e as Error).message.slice(0, 120) };
  }
}

/** Honest coverage note: says exactly why a wallet isn't valued (no key vs. network not covered). */
export function stolenFundsNote(coverage: StolenFunds["coverage"], proKey: boolean, uncovered: string[]): string {
  const moved = " Funds already moved to unpublished addresses are not counted.";
  if (coverage === "all_tokens") return "All token balances of the published attacker wallets, valued live by CoinGecko." + moved;
  if (!proKey) return "Native coin balances only (ETH/SOL) priced by CoinGecko. Full token balances need the CoinGecko Analyst plan wallet endpoint." + moved;
  const nets = uncovered.length ? uncovered.map((n) => n.toUpperCase()).join(", ") : "some";
  return `All token balances valued live by CoinGecko where its wallet data reaches. ${nets} wallets aren't covered yet, so they show Unavailable rather than a guess.` + moved;
}

export async function stolenFunds(hack: Hack): Promise<StolenFunds> {
  const wallets = hack.attacker_wallets.filter((w) => w.verified);
  let nativePrices: Record<string, number> = {};
  try {
    // needed for the fallback path (also if the Analyst endpoint errors); one cached call
    const p = await simplePrice(["solana", "ethereum"]);
    nativePrices = Object.fromEntries(Object.entries(p.data).map(([k, v]) => [k, v.usd]));
  } catch {
    /* fallback wallets become "unavailable" — never guessed */
  }
  const values = await Promise.all(wallets.map((w) => valueWallet(w, nativePrices)));
  const valued = values.filter((v) => v.valueUsd !== null);
  const kinds = new Set(values.map((v) => v.coverage));
  const coverage: StolenFunds["coverage"] =
    valued.length === 0 ? "unavailable" : kinds.size === 1 ? (values[0].coverage as StolenFunds["coverage"]) : "partial";
  return {
    totalUsd: valued.length ? valued.reduce((a, v) => a + (v.valueUsd ?? 0), 0) : null,
    coverage,
    walletsValued: valued.length,
    wallets: values,
    note: stolenFundsNote(coverage, hasProKey(), [...new Set(values.filter((v) => v.coverage === "unavailable").map((v) => v.network))]),
  };
}
