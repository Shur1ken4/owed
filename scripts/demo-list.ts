/**
 * Seeds the claims board: a fresh devnet seller mints a demo claim (a real public victim's loss, any incident
 * in lib/claims/demo.ts) and lists it.
 * Usage: tsx scripts/demo-list.ts [baseUrl] [askUsd | <cents>c] [demoVictimWallet]   e.g. "3c" = 3¢ per $1 of verified loss
 * Ask realistically: above Owed's instant bid and near the incident's market/fair value, never a teaser price.
 */
import { loadEnv } from "./env-file";
loadEnv();
import { createSignerFromKeypair } from "@metaplex-foundation/umi";
import { base58, base64 } from "@metaplex-foundation/umi/serializers";
import { treasuryUmi } from "../lib/solana/config";
import { proofMessage, type ProofAction } from "../lib/solana/walletProof";
import { DEMO_VICTIMS } from "../lib/claims/demo";
const [base = "http://localhost:3000", askArg = "750", victim = "8k6eCbek7raLBjBCtNNtqyPDkurSS6XJPBY3r77fXMPz"] = process.argv.slice(2);
const perDollar = askArg.endsWith("c") ? Number(askArg.slice(0, -1)) / 100 : null;
const hackId = DEMO_VICTIMS.find((d) => d.wallet === victim)?.hackId ?? "drift"; // any incident with a demo victim
const umi = treasuryUmi(), kp = umi.eddsa.generateKeypair(), w = kp.publicKey.toString();
const proof = (a: ProofAction, id: string) => { const message = proofMessage(a, id, w, Date.now()); return { wallet: w, message, signature: base58.deserialize(umi.eddsa.sign(new TextEncoder().encode(message), kp))[0] }; };
const post = async (p: string, b: unknown) => (await fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json();
(async () => {
  const created = await post("/api/claims", { hackId, ...proof("create-claim", "new"), demoVictim: victim });
  const c = created.claim;
  if (!c) throw new Error(`create failed: ${JSON.stringify(created)}`);
  const ask = perDollar !== null ? Math.round(c.verifiedLossUsd * perDollar * 100) / 100 : Number(askArg);
  console.log(`${c.id} (${hackId}): verified loss $${c.verifiedLossUsd}, ask $${ask}`);
  const l = await post(`/api/claims/${c.id}/list`, { ...proof("list", c.id), askUsd: ask });
  if (!l.transactionBase64) throw new Error(`list failed: ${JSON.stringify(l)}`);
  const tx = await createSignerFromKeypair(umi, kp).signTransaction(umi.transactions.deserialize(base64.serialize(l.transactionBase64)));
  const sig = base58.deserialize(await umi.rpc.sendTransaction(tx))[0];
  await new Promise((r) => setTimeout(r, 6000));
  console.log(c.id, await post(`/api/claims/${c.id}/list/confirm`, { signature: sig }));
})();
