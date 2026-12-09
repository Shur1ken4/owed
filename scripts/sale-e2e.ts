/**
 * Instant-sale end to end with a FRESH devnet wallet: create demo claim → /sell → sign + send → /confirm,
 * plus the confirm-forgery attack (passing off an unrelated tx). Usage: tsx scripts/sale-e2e.ts [baseUrl] [demoVictim]
 */
import { loadEnv } from "./env-file";
loadEnv();
import { createSignerFromKeypair } from "@metaplex-foundation/umi";
import { base58, base64 } from "@metaplex-foundation/umi/serializers";
import { treasuryUmi } from "../lib/solana/config";
import { proofMessage, type ProofAction } from "../lib/solana/walletProof";
import { DEMO_VICTIMS } from "../lib/claims/demo";

const [base = "http://localhost:3000", victim = "6Kbv9MESKtKPwmGZZ98jEzxTpfdiZaTmJJDKPgFi4kGu"] = process.argv.slice(2);
const hackId = DEMO_VICTIMS.find((d) => d.wallet === victim)?.hackId ?? "drift";
const umi = treasuryUmi(), kp = umi.eddsa.generateKeypair(), w = kp.publicKey.toString();
const proof = (a: ProofAction, id: string) => { const message = proofMessage(a, id, w, Date.now()); return { wallet: w, message, signature: base58.deserialize(umi.eddsa.sign(new TextEncoder().encode(message), kp))[0] }; };
const post = async (p: string, b: unknown) => { const r = await fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
const expect = (label: string, got: unknown, want: unknown) => console.log(`${got === want ? "ok  " : "FAIL"} ${label}: ${got} (expect ${want})`);

(async () => {
  const c = (await post("/api/claims", { hackId, ...proof("create-claim", "new"), demoVictim: victim })).body.claim;
  if (!c) throw new Error("create failed");
  console.log(`${c.id}: verified loss $${c.verifiedLossUsd}, Owed bid $${c.bidUsd}`);
  // Attack: confirm with the MINT tx (touches the asset and the treasury, but pays nothing)
  expect("A. confirm with an unrelated tx (the mint)", (await post(`/api/claims/${c.id}/confirm`, { signature: c.mintSignature })).status, 400);
  const sell = await post(`/api/claims/${c.id}/sell`, proof("sell", c.id));
  expect("B. sell builds a treasury-signed tx", sell.status, 200);
  const tx = await createSignerFromKeypair(umi, kp).signTransaction(umi.transactions.deserialize(base64.serialize(sell.body.transactionBase64)));
  const sig = base58.deserialize(await umi.rpc.sendTransaction(tx))[0];
  await umi.rpc.confirmTransaction(base58.serialize(sig), { strategy: { type: "blockhash", ...(await umi.rpc.getLatestBlockhash()) }, commitment: "confirmed" });
  expect("C. confirm the real sale", (await post(`/api/claims/${c.id}/confirm`, { signature: sig })).status, 200);
})();
