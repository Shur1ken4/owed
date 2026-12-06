/**
 * Backfill: Falcon-sign + devnet-anchor every stored passport that is missing either. Safe to re-run.
 * Run: npm run passports:seal
 */
import { loadEnv } from "./env-file";
loadEnv();

async function main() {
  const { passports } = await import("../lib/passport/store");
  const { sealPassport } = await import("../lib/passport/seal");
  const { explorerTx } = await import("../lib/solana/config");
  const all = await passports.all();
  let done = 0;
  for (const p of all) {
    if (p.pq && p.anchor) continue;
    try {
      const r = await sealPassport(p.id);
      done++;
      console.log(`${r.id}  signed (${r.pq?.scheme})  anchored ${r.anchor ? explorerTx(r.anchor.signature) : "—"}`);
    } catch (e) {
      console.log(`${p.id}  FAILED: ${e instanceof Error ? e.message : e}`);
    }
  }
  console.log(`${all.length} passports, ${done} sealed now, ${all.length - done} already sealed or failed.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
