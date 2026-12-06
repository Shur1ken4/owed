/**
 * Drives claim creation through the HTTP API like the browser will, from a FRESH devnet wallet (0 SOL):
 *   sign "create-claim" proof → POST /api/claims (demo victim) → claim NFT minted with the server's bid
 * plus attacks. Saves the fresh key to .keys/judge-test.json so scripts/http-sale.ts can sell the claim.
 * Usage: tsx scripts/http-claim.ts <baseUrl> [demoVictim]
 */
import { writeFileSync } from "node:fs";
import { loadEnv } from "./env-file";
loadEnv();
import { base58 } from "@metaplex-foundation/umi/serializers";
import { treasuryUmi } from "../lib/solana/config";
import { proofMessage } from "../lib/solana/walletProof";

const [base, victim = "6Kbv9MESKtKPwmGZZ98jEzxTpfdiZaTmJJDKPgFi4kGu"] = process.argv.slice(2);
type Res = { status: number; body: Record<string, unknown> & { claim?: Record<string, unknown> & { bid: { limitedBy: string } } } };
const post = async (body: unknown): Promise<Res> => {
  const r = await fetch(base + "/api/claims", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const umi = treasuryUmi();
  const kp = umi.eddsa.generateKeypair();
  writeFileSync(".keys/judge-test.json", JSON.stringify(Array.from(kp.secretKey)));
  const wallet = kp.publicKey.toString();
  const proof = (w = wallet, k = kp) => {
    const message = proofMessage("create-claim", "new", w, Date.now());
    return { message, signature: base58.deserialize(umi.eddsa.sign(new TextEncoder().encode(message), k))[0] };
  };
  console.log(`Fresh judge wallet ${wallet}\n`);

  console.log("A. claim the victim's loss as if I were the victim (wrong key):", (await post({ hackId: "drift", wallet: victim, ...proof(victim, kp) })).status, "(expect 401)");
  console.log("B. demo with a wallet that isn't a published demo victim:", (await post({ hackId: "drift", wallet, ...proof(), demoVictim: wallet })).status, "(expect 400)");
  console.log("C. incident without loss proof (cetus):", (await post({ hackId: "cetus", wallet, ...proof() })).status, "(expect 422)");
  console.log("D. smuggle an amount:", (await post({ hackId: "drift", wallet, ...proof(), demoVictim: victim, bidUsd: 999999 })).status, "(expect 400)");
  await pause(61_000); // per-wallet rate limit (3/min)
  console.log("E. real claim for my own never-hacked wallet:", (await post({ hackId: "drift", wallet, ...proof() })).status, "(expect 422: no loss)");

  const t0 = Date.now();
  const r = await post({ hackId: "drift", wallet, ...proof(), demoVictim: victim });
  console.log(`\nF. demo claim: ${r.status} in ${((Date.now() - t0) / 1000).toFixed(1)}s`, r.status === 200 ? "" : r.body);
  if (r.status !== 200 || !r.body.claim) process.exit(1);
  const c = r.body.claim;
  console.log(`   ${c.id} · demo=${c.demo} · loss wallet ${String(c.lossWallet).slice(0, 6)}… · claim $${c.verifiedLossUsd} · bid $${c.bidUsd} (${c.bid.limitedBy}) · passport ${c.passportId}`);
  console.log(`   mint: ${c.mintExplorer}`);
  const again = await post({ hackId: "drift", wallet, ...proof(), demoVictim: victim });
  console.log(`G. same demo again: ${again.status} existing=${again.body.existing} id=${again.body.claim?.id} (expect same id)`);
  const bal = await umi.rpc.getBalance(kp.publicKey);
  console.log(`H. fee top-up: judge wallet has ${Number(bal.basisPoints) / 1e9} SOL`);
  console.log(`\nNext: OWED_DEMO_KEY_FILE=.keys/judge-test.json npx tsx scripts/http-sale.ts ${base} ${c.id}`);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
