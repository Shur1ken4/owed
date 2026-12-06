/**
 * Calls every CoinGecko client method once with real inputs and prints a short summary.
 * Run:  npm run probe
 * Uses the Pro (Analyst) API if COINGECKO_API_KEY is in .env.local, otherwise the free public API.
 */
try {
  process.loadEnvFile(".env.local");
} catch {
  /* no .env.local — public API */
}

import * as cg from "../lib/coingecko";

// Real inputs (sources in lib/hacks/drift.json once verified).
const DFX_MINT = "dfxQsZjikuu5DGXPgX7yEpRog74HT5cJgytT3i5iLtw"; // candidate, being verified
const DFX_SOL_POOL = "FXpsLuNoVKvMzLXmydqduE6xjcx8353GENwwdBcYvutM"; // GeckoTerminal DFX/SOL pool from BUILD_PLAN
const USDC_SOL = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"; // USDC on Solana
const SOLANA_WALLET = "HkGz4KmoZ7Zmk7HN6ndJ31UJ1qZ2qgwQxgVqQwovpZES"; // reported Drift exploiter address (being verified)
const EVM_WALLET = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"; // a well-known public ETH wallet, just to test the endpoint
const HACK_TIME = new Date("2026-04-01T12:00:00Z"); // probe only; exact time comes from the registry

type Row = { method: string; ok: boolean; summary: string };
const rows: Row[] = [];

async function probe(method: string, fn: () => Promise<string>) {
  try {
    rows.push({ method, ok: true, summary: await fn() });
  } catch (e) {
    rows.push({ method, ok: false, summary: (e as Error).message.slice(0, 160) });
  }
}

const fmt = (n: unknown) => (typeof n === "number" ? n.toLocaleString("en-US", { maximumFractionDigits: 6 }) : String(n));

async function main() {
  console.log(`Mode: ${cg.hasProKey() ? "PRO (Analyst key)" : "PUBLIC (no key — Analyst endpoints will be skipped)"}\n`);

  await probe("historicalPrice(solana, 2026-04-01 12:00Z)", async () => {
    const r = await cg.historicalPrice("solana", HACK_TIME);
    return `SOL $${fmt(r.data.priceUsd)} at ${r.data.pointTime}`;
  });
  await probe("historicalPrice(usd-coin, 2026-04-01 12:00Z)", async () => {
    const r = await cg.historicalPrice("usd-coin", HACK_TIME);
    return `USDC $${fmt(r.data.priceUsd)} at ${r.data.pointTime}`;
  });
  await probe("marketChartRange(drift-protocol, Mar 25 → Apr 8)", async () => {
    const r = await cg.marketChartRange("drift-protocol", new Date("2026-03-25T00:00:00Z"), new Date("2026-04-08T00:00:00Z"));
    const p = r.data.prices;
    return `${p.length} points, first $${fmt(p[0]?.[1])}, last $${fmt(p.at(-1)?.[1])}`;
  });
  await probe("simplePrice(solana, drift-protocol)", async () => {
    const r = await cg.simplePrice(["solana", "drift-protocol"]);
    return Object.entries(r.data).map(([k, v]) => `${k} $${fmt(v.usd)} (24h ${fmt(v.usd_24h_change)}%)`).join("; ");
  });
  await probe("coinMarkets(drift-protocol)", async () => {
    const r = await cg.coinMarkets(["drift-protocol"]);
    const c = r.data[0] ?? {};
    return `price $${fmt(c.current_price)}, mcap $${fmt(c.market_cap)}, ATH $${fmt(c.ath)}, sparkline pts ${(c.sparkline_in_7d as { price?: unknown[] })?.price?.length ?? 0}`;
  });
  await probe("onchainTokenPrice(solana, DFX + USDC)", async () => {
    const r = await cg.onchainTokenPrice("solana", [DFX_MINT, USDC_SOL]);
    return JSON.stringify(r.data.data.attributes.token_prices);
  });
  await probe("tokenPools(solana, DFX)", async () => {
    const r = await cg.tokenPools("solana", DFX_MINT);
    return `${r.data.data.length} pools: ` + r.data.data.slice(0, 4).map((p) => `${p.attributes.name} liq $${fmt(Number(p.attributes.reserve_in_usd))} vol24h $${fmt(Number((p.attributes.volume_usd as Record<string, string>)?.h24))}`).join(" | ");
  });
  await probe("poolOhlcv(DFX/SOL, day)", async () => {
    const r = await cg.poolOhlcv("solana", DFX_SOL_POOL, "day", { limit: 30 });
    const l = r.data.data.attributes.ohlcv_list;
    return `${l.length} daily candles; latest close $${fmt(l[0]?.[4])} on ${l[0] ? new Date(l[0][0] * 1000).toISOString().slice(0, 10) : "?"}`;
  });
  await probe("poolTrades(DFX/SOL)", async () => {
    const r = await cg.poolTrades("solana", DFX_SOL_POOL);
    const t = r.data.data[0]?.attributes;
    return `${r.data.data.length} trades; latest ${t?.kind} $${fmt(Number(t?.volume_in_usd))} at ${t?.block_timestamp}`;
  });
  await probe("tokenInfo(solana, DFX)", async () => {
    const r = await cg.tokenInfo("solana", DFX_MINT);
    const a = r.data.data.attributes;
    return `${a.name} (${a.symbol}), gt_score ${fmt(a.gt_score)}, mint_authority ${a.mint_authority}, freeze_authority ${a.freeze_authority}, holders ${JSON.stringify(a.holders)?.slice(0, 80)}`;
  });
  await probe("topHolders(solana, DFX)", async () => {
    const r = await cg.topHolders("solana", DFX_MINT, 10);
    const h = r.data.data.attributes.holders;
    return `${h.length} holders; #1 ${fmt(Number(h[0]?.percentage))}%`;
  });
  await probe("holdersChart(solana, DFX, 30)", async () => {
    const r = await cg.holdersChart("solana", DFX_MINT, "30");
    const l = r.data.data.attributes.token_holders_list;
    return `${l.length} points; latest ${JSON.stringify(l.at(-1))}`;
  });
  await probe("walletBalances(EVM wallet, eth)", async () => {
    const r = await cg.walletBalances(EVM_WALLET, ["eth"]);
    return `total $${fmt(Number(r.data.data.attributes.total_value_usd))}`;
  });
  await probe("walletBalances(Solana wallet, solana)", async () => {
    const r = await cg.walletBalances(SOLANA_WALLET, ["solana"]);
    return `total $${fmt(Number(r.data.data.attributes.total_value_usd))}`;
  });
  await probe("walletTransfers(solana, exploiter)", async () => {
    const r = await cg.walletTransfers("solana", SOLANA_WALLET);
    return `${r.data.data.length} transfers in last 7 days`;
  });
  await probe("walletTrades(solana, exploiter)", async () => {
    const r = await cg.walletTrades("solana", SOLANA_WALLET);
    return `${r.data.data.length} trades in last 7 days`;
  });

  for (const r of rows) console.log(`${r.ok ? "OK  " : "FAIL"} ${r.method}\n     ${r.summary}`);
  console.log(`\nCalls: ${cg.stats.network} network, ${cg.stats.memoryHits + cg.stats.fileHits} cached, ${cg.stats.retries} retries`);
}

main();
