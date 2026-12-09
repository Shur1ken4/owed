/**
 * README "finding": for a claim backed by a recovery token, at what size does Owed's instant bid beat selling
 * that token on DEX? Live CoinGecko/GeckoTerminal data. Usage: tsx scripts/finding.ts [hackId]
 */
import { loadEnv } from "./env-file";
loadEnv();
(async () => {
  const { getOutlook, quote } = await import("../lib/pricing/outlook");
  const id = process.argv[2] ?? "drift";
  const o = (await getOutlook(id))!;
  const rt = o.recoveryToken;
  console.log(`${o.hack.name} · data at ${o.generatedAt} · ${rt?.symbol} market ${rt?.marketRate} per $1 of claim · active DEX liquidity ${rt?.liquidityUsd?.toFixed(0)} USD`);
  console.log("claim USD | Owed instant bid | DEX exit proceeds | DEX price impact | better");
  for (const claimUsd of [6_192, 69_644, 250_000, 500_000, 1_000_000, 2_000_000, 5_000_000]) {
    const q = quote(o, claimUsd, Number.MAX_SAFE_INTEGER);
    const dex = q.dex ? q.dex.proceedsUsd : null;
    const better = dex === null ? "-" : q.owed.bidUsd > dex ? "Owed" : "DEX";
    console.log([claimUsd, q.owed.bidUsd.toFixed(2), dex?.toFixed(2) ?? "-", q.dex ? `${q.dex.priceImpactPct.toFixed(1)}%` : "-", better].join(" | "));
  }
})();
