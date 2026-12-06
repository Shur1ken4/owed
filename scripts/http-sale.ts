/**
 * Drives the sale through the HTTP API exactly like the browser will:
 *   sign proof → POST /sell → wallet signs tx → send → POST /confirm
 * plus replay/forgery attacks on the proof. Usage: tsx scripts/http-sale.ts <baseUrl> <claimId>
 */
import { readFileSync } from "node:fs";
import { loadEnv } from "./env-file";
loadEnv();
import { createSignerFromKeypair } from "@metaplex-foundation/umi";
import { base58, base64 } from "@metaplex-foundation/umi/serializers";
import { treasuryUmi } from "../lib/solana/config";
import { proofMessage } from "../lib/solana/walletProof";

const [base, claimId] = process.argv.slice(2);
const post = async (path: string, body: unknown) => {
  const r = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, body: (await r.json()) as Record<string, unknown> };
};

async function main() {
  const umi = treasuryUmi();
  const kp = umi.eddsa.createKeypairFromSecretKey(Uint8Array.from(JSON.parse(readFileSync(process.env.OWED_DEMO_KEY_FILE || ".keys/demo-claimant.json", "utf8"))));
  const wallet = kp.publicKey.toString();
  const signMsg = (m: string, k = kp) => base58.deserialize(umi.eddsa.sign(new TextEncoder().encode(m), k))[0];

  // attack: someone else's signature for the owner's wallet
  const thief = umi.eddsa.generateKeypair();
  const m0 = proofMessage("sell", claimId, wallet, Date.now());
  console.log("A. forged proof (thief signs for owner):", (await post(`/api/claims/${claimId}/sell`, { wallet, message: m0, signature: signMsg(m0, thief) })).status, "(expect 401)");

  const message = proofMessage("sell", claimId, wallet, Date.now());
  const signature = signMsg(message);
  const sell = await post(`/api/claims/${claimId}/sell`, { wallet, message, signature });
  console.log("B. sell with owner proof:", sell.status, sell.status === 200 ? `bid ${sell.body.amountUsdc} test USDC` : sell.body);
  if (sell.status !== 200) process.exit(1);
  console.log("C. replay same proof:", (await post(`/api/claims/${claimId}/sell`, { wallet, message, signature })).status, "(expect 401 or 409)");

  const tx = umi.transactions.deserialize(base64.serialize(sell.body.transactionBase64 as string));
  const signed = await createSignerFromKeypair(umi, kp).signTransaction(tx);
  const sig = await umi.rpc.sendTransaction(signed);
  await umi.rpc.confirmTransaction(sig, { strategy: { type: "blockhash", blockhash: sell.body.blockhash as string, lastValidBlockHeight: sell.body.lastValidBlockHeight as number } });
  const sigStr = base58.deserialize(sig)[0];
  if (process.argv.includes("--skip-confirm")) {
    console.log("D. (browser closed before confirm — not calling /confirm)");
  } else {
    const conf = await post(`/api/claims/${claimId}/confirm`, { signature: sigStr });
    console.log("D. confirm:", conf.status, conf.body.status);
  }
  const m2 = proofMessage("sell", claimId, wallet, Date.now());
  console.log("E. sell again after sold:", (await post(`/api/claims/${claimId}/sell`, { wallet, message: m2, signature: signMsg(m2) })).status, "(expect 409)");
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
