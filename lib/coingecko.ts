/**
 * The one CoinGecko client for Owed (server-side only: it reads the API key).
 *
 * - Pro API (Analyst plan) when COINGECKO_API_KEY is set:
 *     base https://pro-api.coingecko.com/api/v3, header x-cg-pro-api-key
 *     (docs.coingecko.com/reference/authentication)
 * - Without a key it falls back to the free public endpoints so we can develop:
 *     coins/simple -> https://api.coingecko.com/api/v3
 *     onchain      -> https://api.geckoterminal.com/api/v2 (same paths without "/onchain")
 *   Analyst-only endpoints (wallets, top holders, holders chart) need the key.
 * - Cache: in-memory + file (.cache/coingecko). Historical windows are cached forever.
 * - Retries with exponential backoff on 429 / 5xx, within a 12 s budget per call; on failure serves the last good
 *   value (with its original timestamp) for up to 24 h. Counts every network call.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const PRO_BASE = "https://pro-api.coingecko.com/api/v3";
const PUBLIC_BASE = "https://api.coingecko.com/api/v3";
const GT_PUBLIC_BASE = "https://api.geckoterminal.com/api/v2";
// Vercel functions can only write to /tmp (per instance); locally the cache lives in the repo (git-ignored).
const CACHE_DIR = process.env.VERCEL ? path.join("/tmp", "owed-cache", "coingecko") : path.join(process.cwd(), ".cache", "coingecko");

export type Ttl = number; // milliseconds; Infinity = never expires
export const TTL = {
  live: 60_000, // prices, balances
  short: 5 * 60_000, // pools, trades, holders
  day: 24 * 60 * 60_000, // token info, coin metadata
  forever: Infinity, // fixed historical windows
} as const;

export class CoinGeckoError extends Error {
  constructor(
    message: string,
    public status: number,
    public path: string,
  ) {
    super(message);
    this.name = "CoinGeckoError";
  }
}

/** Every value we return carries where and when it came from, so the UI can attribute it. */
export interface Sourced<T> {
  data: T;
  source: "coingecko" | "geckoterminal";
  endpoint: string; // path without key, e.g. /simple/price?ids=solana
  fetchedAt: string; // ISO time of the original network fetch
  cached: boolean;
}

interface CacheEntry {
  fetchedAt: number;
  ttl: Ttl;
  source: Sourced<unknown>["source"];
  data: unknown;
}

export const stats = { network: 0, memoryHits: 0, fileHits: 0, retries: 0, staleServed: 0 };

// ---------------------------------------------------------------------------
// Input validation. Every caller-supplied id/address goes into a URL path, so it is
// checked against a strict allow-list first: no "/", "?", "#", "%", "..", spaces.
// This stops anyone steering our paid key to another endpoint or adding params.
// ---------------------------------------------------------------------------
const RE = {
  network: /^[a-z0-9][a-z0-9_-]{0,39}$/, // CoinGecko onchain network ids: solana, eth, polygon_pos, world-chain
  coinId: /^[a-z0-9][a-z0-9-]{0,99}$/, // CoinGecko coin ids: drift-protocol, usd-coin
  solana: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/, // base58 public key
  evm: /^0x[0-9a-fA-F]{40}$/,
};

export function invalid(what: string, v: unknown): never {
  throw new CoinGeckoError(`Invalid ${what}: ${JSON.stringify(String(v).slice(0, 60))}`, 400, "input");
}
function vNetwork(n: string): string {
  return typeof n === "string" && RE.network.test(n) ? n : invalid("network", n);
}
function vCoinId(id: string): string {
  return typeof id === "string" && RE.coinId.test(id) ? id : invalid("coin id", id);
}
/** A token, pool or wallet address: Solana base58 or EVM hex. */
function vAddress(a: string): string {
  return typeof a === "string" && (RE.solana.test(a) || RE.evm.test(a)) ? a : invalid("address", a);
}
function vList<T>(xs: T[], each: (x: T) => T, max = 30): T[] {
  if (!Array.isArray(xs) || xs.length === 0 || xs.length > max) invalid("list", xs);
  return xs.map(each);
}
const SOLANA_VM = new Set(["solana"]);

export const MEMORY_CACHE_MAX = 2000;
const memory = new Map<string, CacheEntry>(); // insertion-ordered → simple LRU
export const memoryCacheSize = () => memory.size;
function remember(key: string, e: CacheEntry) {
  memory.delete(key);
  memory.set(key, e);
  while (memory.size > MEMORY_CACHE_MAX) memory.delete(memory.keys().next().value as string);
}
const FETCH_TIMEOUT_MS = 8_000;
/** A page must never hang on a rate-limited API: one call (all retries) gets at most this long. */
const CALL_BUDGET_MS = 12_000;
/** When CoinGecko is unreachable or rate-limited, the last good answer (with its own timestamp) is served for up to a day. */
const STALE_MAX_MS = 24 * 60 * 60 * 1000;

function apiKey(): string | undefined {
  const k = process.env.COINGECKO_API_KEY?.trim();
  if (!k || k.startsWith("your-")) return undefined;
  return k;
}

export function hasProKey(): boolean {
  return apiKey() !== undefined;
}

function isFresh(e: CacheEntry): boolean {
  return e.ttl === Infinity || Date.now() - e.fetchedAt < e.ttl;
}

function cacheFile(key: string): string {
  return path.join(CACHE_DIR, createHash("sha256").update(key).digest("hex").slice(0, 32) + ".json");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function buildPath(p: string, params?: Record<string, string | number | boolean | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) if (v !== undefined) qs.set(k, String(v));
  const s = qs.toString();
  return s ? `${p}?${s}` : p;
}

/**
 * Low-level GET. `p` is the Pro API path (e.g. "/onchain/networks/solana/pools/..").
 * `opts.analystOnly` makes it fail clearly when no Pro key is configured.
 */
export async function cgGet<T = unknown>(
  p: string,
  params?: Record<string, string | number | boolean | undefined>,
  opts: { ttl?: Ttl; analystOnly?: boolean } = {},
): Promise<Sourced<T>> {
  if (!/^\/[A-Za-z0-9_\-./,]+$/.test(p) || p.includes("..")) invalid("path", p);
  const ttl = opts.ttl ?? TTL.short;
  const endpoint = buildPath(p, params);
  const key = apiKey();
  const isOnchain = p.startsWith("/onchain/");
  const source: Sourced<T>["source"] = isOnchain ? "geckoterminal" : "coingecko";

  if (!key && opts.analystOnly) {
    throw new CoinGeckoError(`${p} needs the CoinGecko Analyst key (COINGECKO_API_KEY)`, 401, p);
  }

  const cacheKey = `${key ? "pro" : "public"}:${endpoint}`;
  const mem = memory.get(cacheKey);
  let stale: CacheEntry | undefined = mem; // kept even if expired: served (with its old timestamp) if the API fails
  if (mem && isFresh(mem)) {
    stats.memoryHits++;
    return { data: mem.data as T, source, endpoint, fetchedAt: new Date(mem.fetchedAt).toISOString(), cached: true };
  }
  try {
    const disk = JSON.parse(await readFile(cacheFile(cacheKey), "utf8")) as CacheEntry;
    if (disk.ttl === null) disk.ttl = Infinity; // JSON can't store Infinity
    if (isFresh(disk)) {
      remember(cacheKey, disk);
      stats.fileHits++;
      return { data: disk.data as T, source, endpoint, fetchedAt: new Date(disk.fetchedAt).toISOString(), cached: true };
    }
    if (!stale || disk.fetchedAt > stale.fetchedAt) stale = disk;
  } catch {
    /* no file cache yet */
  }

  let url: string;
  const headers: Record<string, string> = { accept: "application/json" };
  if (key) {
    url = PRO_BASE + endpoint;
    headers["x-cg-pro-api-key"] = key;
  } else if (isOnchain) {
    url = GT_PUBLIC_BASE + endpoint.replace(/^\/onchain/, "");
  } else {
    url = PUBLIC_BASE + endpoint;
  }

  // Last resort on failure: the previous answer, honestly timestamped (every number on screen shows its time).
  const staleOr = (err: Error): Sourced<T> => {
    if (stale && Date.now() - stale.fetchedAt < STALE_MAX_MS) {
      stats.staleServed++;
      return { data: stale.data as T, source, endpoint, fetchedAt: new Date(stale.fetchedAt).toISOString(), cached: true };
    }
    throw err;
  };

  const started = Date.now();
  const maxAttempts = 5;
  for (let attempt = 1; ; attempt++) {
    stats.network++;
    let res: Response;
    try {
      res = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    } catch (e) {
      return staleOr(e instanceof Error ? e : new Error(String(e)));
    }
    if (res.ok) {
      const data = (await res.json()) as T;
      const entry: CacheEntry = { fetchedAt: Date.now(), ttl, source, data };
      remember(cacheKey, entry);
      try {
        await mkdir(CACHE_DIR, { recursive: true });
        await writeFile(cacheFile(cacheKey), JSON.stringify({ ...entry, ttl: ttl === Infinity ? null : ttl }));
      } catch {
        /* read-only FS (e.g. serverless) — memory cache still works */
      }
      return { data, source, endpoint, fetchedAt: new Date(entry.fetchedAt).toISOString(), cached: false };
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= maxAttempts) {
      const body = (await res.text()).slice(0, 300);
      return staleOr(new CoinGeckoError(`CoinGecko ${res.status} on ${endpoint}: ${body}`, res.status, p));
    }
    const retryAfter = Number(res.headers.get("retry-after"));
    const wait = retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** (attempt - 1) + Math.random() * 250;
    if (Date.now() - started + wait > CALL_BUDGET_MS) {
      // Waiting longer would hang the page: give up now and let the UI say "unavailable" (or serve the last good value).
      return staleOr(new CoinGeckoError(`CoinGecko ${res.status} on ${endpoint}: still rate-limited after ${attempt} tries`, res.status, p));
    }
    stats.retries++;
    await sleep(wait);
  }
}

// ---------------------------------------------------------------------------
// Typed methods. Paths checked against docs.coingecko.com (Dec 2026).
// ---------------------------------------------------------------------------

const unix = (t: Date | number) => Math.floor((t instanceof Date ? t.getTime() : t) / 1000);

/** /coins/{id}/market_chart/range — prices between two unix times (sec). Cached forever if fully in the past. */
export async function marketChartRange(coinId: string, from: Date | number, to: Date | number) {
  const f = unix(from);
  const t = unix(to);
  // CoinGecko may revise values for up to 2 days after the date — only cache "forever" once settled.
  const settled = t * 1000 < Date.now() - 3 * 86_400_000;
  return cgGet<{ prices: [number, number][]; market_caps: [number, number][]; total_volumes: [number, number][] }>(
    `/coins/${vCoinId(coinId)}/market_chart/range`,
    { vs_currency: "usd", from: f, to: t },
    { ttl: settled ? TTL.forever : TTL.short },
  );
}

/**
 * USD price of a coin at an exact past moment: fetches a ±1h window and picks the
 * closest data point (CoinGecko auto-granularity: hourly for a past ±1h window; 5-minutely only within
 * the last day; the keyless public API only reaches back 365 days). Returns the point used,
 * so the UI can show "price at 14:05 UTC" honestly. Never guesses: throws if no point.
 */
export async function historicalPrice(coinId: string, at: Date) {
  const res = await marketChartRange(coinId, at.getTime() - 3600_000, at.getTime() + 3600_000);
  const point = closestPoint(res.data.prices, at.getTime());
  if (!point) throw new CoinGeckoError(`No price data for ${coinId} near ${at.toISOString()}`, 404, res.endpoint);
  return { ...res, data: { priceUsd: point[1], pointTime: new Date(point[0]).toISOString(), requested: at.toISOString() } };
}

export function closestPoint(points: [number, number][], targetMs: number): [number, number] | undefined {
  let best: [number, number] | undefined;
  for (const p of points) if (!best || Math.abs(p[0] - targetMs) < Math.abs(best[0] - targetMs)) best = p;
  return best;
}

/** /simple/price — current USD prices (+24h change, market cap). */
export async function simplePrice(ids: string[]) {
  return cgGet<Record<string, { usd: number; usd_24h_change?: number; usd_market_cap?: number; last_updated_at?: number }>>(
    "/simple/price",
    { ids: vList(ids, vCoinId).join(","), vs_currencies: "usd", include_24hr_change: true, include_market_cap: true, include_last_updated_at: true },
    { ttl: TTL.live },
  );
}

/** /coins/markets — market-table rows (icon, price, % changes, mcap, volume, sparkline). */
export async function coinMarkets(ids: string[]) {
  return cgGet<Array<Record<string, unknown>>>(
    "/coins/markets",
    { vs_currency: "usd", ids: vList(ids, vCoinId).join(","), sparkline: true, price_change_percentage: "1h,24h,7d" },
    { ttl: TTL.live },
  );
}

/** /onchain/simple/networks/{network}/token_price/{addresses} */
export async function onchainTokenPrice(network: string, addresses: string[]) {
  return cgGet<{ data: { attributes: { token_prices: Record<string, string | null> } } }>(
    `/onchain/simple/networks/${vNetwork(network)}/token_price/${vList(addresses, vAddress).join(",")}`,
    undefined,
    { ttl: TTL.live },
  );
}

/** /onchain/networks/{network}/tokens/{token}/pools — top pools for a token. */
export async function tokenPools(network: string, token: string) {
  return cgGet<{ data: Array<{ id: string; attributes: Record<string, unknown>; relationships?: Record<string, unknown> }> }>(
    `/onchain/networks/${vNetwork(network)}/tokens/${vAddress(token)}/pools`,
    undefined,
    { ttl: TTL.short },
  );
}

/** /onchain/networks/{network}/pools/{pool}/ohlcv/{timeframe} — timeframe: day | hour | minute (| second on paid). */
export async function poolOhlcv(
  network: string,
  pool: string,
  timeframe: "day" | "hour" | "minute" | "second",
  opts: { aggregate?: number; beforeTimestamp?: number; limit?: number; currency?: "usd" | "token"; token?: string } = {},
) {
  const past = opts.beforeTimestamp !== undefined && opts.beforeTimestamp * 1000 < Date.now() - 60 * 60_000;
  return cgGet<{ data: { attributes: { ohlcv_list: [number, number, number, number, number, number][] } }; meta?: unknown }>(
    `/onchain/networks/${vNetwork(network)}/pools/${vAddress(pool)}/ohlcv/${["day", "hour", "minute", "second"].includes(timeframe) ? timeframe : invalid("timeframe", timeframe)}`,
    {
      aggregate: opts.aggregate,
      before_timestamp: opts.beforeTimestamp,
      limit: opts.limit,
      currency: opts.currency ?? "usd",
      token: opts.token,
    },
    { ttl: past ? TTL.forever : TTL.short },
  );
}

/** /onchain/networks/{network}/pools/{pool}/trades — last trades (24h). */
export async function poolTrades(network: string, pool: string) {
  return cgGet<{ data: Array<{ attributes: Record<string, unknown> }> }>(
    `/onchain/networks/${vNetwork(network)}/pools/${vAddress(pool)}/trades`,
    undefined,
    { ttl: TTL.short },
  );
}

/** /onchain/networks/{network}/tokens/{token}/info — metadata, gt_score, authorities, holders. */
export async function tokenInfo(network: string, token: string) {
  return cgGet<{ data: { attributes: Record<string, unknown> } }>(
    `/onchain/networks/${vNetwork(network)}/tokens/${vAddress(token)}/info`,
    undefined,
    { ttl: TTL.day },
  );
}

/** /onchain/networks/{network}/tokens/{address}/top_holders — Analyst+, beta. Solana max 40 holders. */
export async function topHolders(network: string, token: string, holders: number | "max" = 20) {
  return cgGet<{ data: { attributes: { last_updated_at: string; holders: Array<Record<string, unknown>> } } }>(
    `/onchain/networks/${vNetwork(network)}/tokens/${vAddress(token)}/top_holders`,
    { holders },
    { ttl: TTL.short, analystOnly: true },
  );
}

/** /onchain/networks/{network}/tokens/{token_address}/holders_chart — Analyst+, beta. days: 7 | 30 | max. */
export async function holdersChart(network: string, token: string, days: "7" | "30" | "max" = "30") {
  return cgGet<{ data: { attributes: { token_holders_list: [string, number][] } } }>(
    `/onchain/networks/${vNetwork(network)}/tokens/${vAddress(token)}/holders_chart`,
    { days },
    { ttl: TTL.short, analystOnly: true },
  );
}

/**
 * /onchain/wallets/{address}/balances — Analyst+. `networks` must all be one VM family
 * (EVM list OR ["solana"]) or the API returns 400.
 */
export async function walletBalances(address: string, networks: string[]) {
  vAddress(address);
  const nets = vList(networks, vNetwork, 20);
  const solanaCount = nets.filter((n) => SOLANA_VM.has(n)).length;
  if (solanaCount !== 0 && solanaCount !== nets.length) invalid("networks (mix of VM families — query EVM and Solana separately)", nets);
  return cgGet<{ data: { attributes: Record<string, unknown> } }>(
    `/onchain/wallets/${address}/balances`,
    { networks: nets.join(","), per_page: 100 },
    { ttl: TTL.live, analystOnly: true },
  );
}

/**
 * /onchain/networks/{network}/wallets/{address}/transfers — Analyst+. Token transfers only
 * (native SOL/ETH not supported yet). from/to: unix sec, together, max 30-day window.
 */
export async function walletTransfers(
  network: string,
  address: string,
  opts: { from?: number; to?: number; direction?: "in" | "out"; token?: string; cursor?: string } = {},
) {
  return cgGet<{ data: Array<{ attributes: Record<string, unknown> }>; meta?: { next_cursor?: string | null } }>(
    `/onchain/networks/${vNetwork(network)}/wallets/${vAddress(address)}/transfers`,
    { from: opts.from, to: opts.to, direction: opts.direction, token: opts.token, cursor: opts.cursor, per_page: 300 },
    { ttl: TTL.short, analystOnly: true },
  );
}

/** /onchain/networks/{network}/wallets/{address}/trades — Analyst+. from/to: max 30-day window. */
export async function walletTrades(
  network: string,
  address: string,
  opts: { from?: number; to?: number; token?: string; cursor?: string } = {},
) {
  return cgGet<{ data: Array<{ attributes: Record<string, unknown> }>; meta?: { next_cursor?: string | null } }>(
    `/onchain/networks/${vNetwork(network)}/wallets/${vAddress(address)}/trades`,
    { from: opts.from, to: opts.to, token: opts.token, cursor: opts.cursor, per_page: 300 },
    { ttl: TTL.short, analystOnly: true },
  );
}
