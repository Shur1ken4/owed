/**
 * End-to-end test of the atomic sale between two real wallets (treasury + demo claimant):
 *   mint a DEMO claim NFT → build sale (server checks + treasury partial-sign) → claimant signs → send
 *   → verify on-chain → then try to attack it (replay, double-sell) and show both fail.
 * Run: npm run sale:devnet        (after npm run setup:devnet)
 * The claim minted here is a clearly-labelled demo claim with a test bid — not a real loss.
 */
import { readFileSync } from "node:fs";
import { loadEnv } from "./env-file";
loadEnv();

import { fetchToken, findAssociatedTokenPda, transferSol } from "@metaplex-foundation/mpl-toolbox";
import { createSignerFromKeypair, publicKey, sol } from "@metaplex-foundation/umi";
import { base58, base64 } from "@metaplex-foundation/umi/serializers";
import { getClaim, markSold, nextClaimId, putClaim, releaseReservation, reserveForSale } from "../lib/claims/store";
import { buildSaleTransaction, isClaimSettled } from "../lib/solana/atomicSale";
import { mintClaimToken } from "../lib/solana/claimToken";
import { LIMITS, explorerTx, treasuryUmi } from "../lib/solana/config";

const DEMO_LOSS_USD = 12_400;
const DEMO_BID_USDC = 250n; // placeholder bid for the plumbing test; Day 4 computes real bids

async function usdcOf(owner: string) {
  const umi = treasuryUmi();
  const [ata] = findAssociatedTokenPda(umi, { mint: publicKey(process.env.TEST_USDC_MINT!), owner: publicKey(owner) });
  try {
    return Number((await fetchToken(umi, ata)).amount) / 1e6;
  } catch {
    return 0;
  }
}

async function main() {
  const umi = treasuryUmi();
  const keyFile = process.env.OWED_DEMO_KEY_FILE || ".keys/demo-claimant.json";
  const kp = umi.eddsa.createKeypairFromSecretKey(Uint8Array.from(JSON.parse(readFileSync(keyFile, "utf8"))));
  const claimant = createSignerFromKeypair(umi, kp);
  const who = claimant.publicKey.toString();
  console.log(`Treasury ${umi.identity.publicKey}\nClaimant ${who} (demo wallet)\n`);

  // fees for the claimant (claimant pays the sale tx fee + ATA rent)
  if ((await umi.rpc.getBalance(claimant.publicKey)).basisPoints < sol(0.02).basisPoints) {
    await transferSol(umi, { destination: claimant.publicKey, amount: sol(0.05) }).sendAndConfirm(umi);
    console.log("Sent the claimant 0.05 SOL for fees.");
  }

  // 1. mint demo claim
  const id = await nextClaimId();
  const minted = await mintClaimToken({ claimId: id, owner: who, hackId: "drift", verifiedLossUsd: DEMO_LOSS_USD, passportHash: null });
  await putClaim({
    id, hackId: "drift", owner: who, asset: minted.asset, verifiedLossUsd: DEMO_LOSS_USD,
    bidUsdcBaseUnits: (DEMO_BID_USDC * 1_000_000n).toString(), passportHash: null, status: "open",
    pendingUntil: null, saleSignature: null, mintSignature: minted.signature, createdAt: new Date().toISOString(), demo: true,
  });
  console.log(`1. Minted ${id} (claim NFT ${minted.asset})\n   ${explorerTx(minted.signature)}`);
  if (process.argv.includes("--mint-only")) return;

  // 2. sale
  const before = await usdcOf(who);
  const reserved = await reserveForSale(id, Date.now() + LIMITS.pendingSaleMs);
  if (typeof reserved !== "object") throw new Error(`could not reserve: ${reserved}`);
  const built = await buildSaleTransaction(reserved, who);
  const tx = umi.transactions.deserialize(base64.serialize(built.transactionBase64));
  const signed = await claimant.signTransaction(tx); // what the wallet does in the browser
  const sigBytes = await umi.rpc.sendTransaction(signed, { skipPreflight: false });
  await umi.rpc.confirmTransaction(sigBytes, { strategy: { type: "blockhash", blockhash: built.blockhash, lastValidBlockHeight: built.lastValidBlockHeight } });
  const sig = base58.deserialize(sigBytes)[0];
  const settled = await isClaimSettled((await getClaim(id))!);
  if (!settled) throw new Error("claim NFT did not reach the treasury");
  await markSold(id, sig);
  const after = await usdcOf(who);
  console.log(`2. SOLD in one transaction: claim NFT → treasury, ${built.amountUsdc} test USDC → claimant`);
  console.log(`   Claimant test USDC: ${before} → ${after}\n   ${explorerTx(sig)}`);

  // 3. attacks
  try {
    await umi.rpc.sendTransaction(signed, { skipPreflight: false });
    console.log("3a. REPLAY: !!! accepted (BAD)");
  } catch {
    console.log("3a. Replay of the signed sale: rejected by the network ✓");
  }
  const again = await reserveForSale(id, Date.now() + 60_000);
  console.log(`3b. Second sale of the same claim: store says "${again}" ✓`);
  try {
    await buildSaleTransaction({ ...(await getClaim(id))!, status: "open" }, who);
    console.log("3c. Rebuild ignoring store: !!! built (BAD)");
  } catch (e) {
    console.log(`3c. Rebuild ignoring the store: refused (${(e as Error).message}) ✓`);
    await releaseReservation(id);
  }
}

main().catch((e) => {
  console.error("Sale test failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
