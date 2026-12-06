/** Prints the Recovery Outlook + quotes for $10k / $100k / $1M claims. Usage: npx tsx scripts/outlook-check.ts drift */
import { loadEnv } from "./env-file";
loadEnv();
(async () => {
const { getOutlook, quote } = await import("../lib/pricing/outlook");
const { LIMITS } = await import("../lib/solana/config");
const id = process.argv[2] ?? "drift";
const o = await getOutlook(id);
if (!o) throw new Error("unknown hack");
const $ = (x: number | null | undefined) => (x == null ? "unavailable" : "$" + x.toLocaleString("en-US", { maximumFractionDigits: 2 }));
console.log(`\n${o.hack.name} — loss ${$(o.hack.totalLossUsd)}`);
console.log(`Stolen funds now: ${$(o.stolenFunds.totalUsd)} [${o.stolenFunds.coverage}]`);
for (const w of o.stolenFunds.wallets) console.log(`  ${w.network.padEnd(7)} ${w.address.slice(0, 10)}…  ${$(w.valueUsd).padStart(18)}  ${w.coverage}  last move: ${w.lastMovementUtc ?? "unknown"}`);
console.log(`Recovered ${$(o.recovery.recoveredUsd)} · pledged ${$(o.recovery.pledgedUsd)} · frozen ${$(o.recovery.frozenUsd)}`);
const pt = o.protocolToken;
if (pt) console.log(`${pt.symbol}: ${$(pt.priceUsd)} (at hack ${$(pt.priceAtHackUsd)}, ${pt.changeSinceHackPct?.toFixed(1)}%), mcap ${$(pt.marketCapUsd)}`);
const rt = o.recoveryToken;
if (rt) console.log(`${rt.symbol}: ${$(rt.priceUsd)} per $1 claim · liquidity ${$(rt.liquidityUsd)} in ${rt.pools.length} pools · 24h vol ${$(rt.volume24hUsd)} · holders ${rt.holders ?? "?"} · GT score ${rt.gtScore ?? "?"}`);
for (const size of [10_000, 100_000, 1_000_000]) {
  const q = quote(o, size, LIMITS.maxBidUsdc);
  console.log(`\nClaim ${$(size)}:`);
  console.log(`  Owed instant bid : ${$(q.owed.bidUsd)}  (limited by ${q.owed.limitedBy}; fair value ${$(q.owed.fairValueUsd)}; expected recovery ${(q.owed.expectedRate * 100).toFixed(2)}%)`);
  console.log(`  DEX exit (est.)  : ${$(q.dex?.proceedsUsd)}  (screen value ${$(q.dex?.spotValueUsd)}, price impact ${q.dex?.priceImpactPct.toFixed(1)}%)`);
  console.log(`  Redeem now       : ${$(q.redeemNowUsd)}`);
  console.log(`  Hold (range)     : ${$(q.hold.lowUsd)} – ${$(q.hold.highUsd)}`);
}
console.log("\nSources:"); for (const s of o.sources) console.log(`  - ${s.label}: ${s.endpoint ?? s.url}`);

})();
