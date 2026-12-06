/**
 * One-time: copy local .data/*.json (claims, passports, indexes, counter, faucet) into the hosted Redis,
 * so the live site continues the same claim numbers, listings and signed passports.
 * Refuses to overwrite a key that already exists in Redis unless you pass --force.
 * Run (with KV_REST_API_URL + KV_REST_API_TOKEN in .env.local): npx tsx scripts/migrate-to-kv.ts
 */
import { readdirSync, readFileSync } from "node:fs";
import { loadEnv } from "./env-file";
loadEnv();

const DOCS = ["claims", "counter", "claim-index", "passports", "passport-index", "faucet"];

async function main() {
  const kv = await import("../lib/storage/kv");
  if (!kv.usingRedis) throw new Error("KV_REST_API_URL / KV_REST_API_TOKEN not set — nothing to migrate to.");
  const force = process.argv.includes("--force");
  const files = new Set(readdirSync(".data"));
  for (const name of DOCS) {
    if (!files.has(`${name}.json`)) continue;
    const local = JSON.parse(readFileSync(`.data/${name}.json`, "utf8"));
    const remote = await kv.getDoc(name);
    if (remote !== undefined && !force) {
      console.log(`skip ${name}: already in Redis (use --force to overwrite)`);
      continue;
    }
    await kv.setDoc(name, local);
    console.log(`copied ${name} (${typeof local === "object" ? Object.keys(local).length : 1} entries)`);
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
