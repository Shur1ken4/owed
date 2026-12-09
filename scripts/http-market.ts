/**
 * Day 7 end-to-end over HTTP, like the browser and a Blink client would, with FRESH devnet wallets:
 *   seller: create demo claim → list (escrow) → delist → list again
 *   buyer:  faucet → Blink GET → Blink POST (buy tx) → sign + send → action-chain "done" callback
 * plus attacks. Usage: tsx scripts/http-market.ts <baseUrl> [demoVictim]
 */
import { loadEnv } from "./env-file";
loadEnv();
import { fetchAsset } from "@metaplex-foundation/mpl-core";
import { fetchToken, findAssociatedTokenPda } from "@metaplex-foundation/mpl-toolbox";
import { createSignerFromKeypair, publicKey, type Keypair } from "@metaplex-foundation/umi";
import { base58, base64 } from "@metaplex-foundation/umi/serializers";
import { requiredPublicKey, treasuryUmi } from "../lib/solana/config";
import { proofMessage, type ProofAction } from "../lib/solana/walletProof";

const [base, victim = "6Kbv9MESKtKPwmGZZ98jEzxTpfdiZaTmJJDKPgFi4kGu"] = process.argv.slice(2);
const umi = treasuryUmi();
type J = Record<string, unknown>;
const call = async (path: string, body?: unknown) => {
  const r = await fetch(base + path, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, body: (await r.json().catch(() => ({}))) as J };
};
const proof = (kp: Keypair, action: ProofAction, id: string) => {
  const wallet = kp.publicKey.toString();
  const message = proofMessage(action, id, wallet, Date.now());
  return { wallet, message, signature: base58.deserialize(umi.eddsa.sign(new TextEncoder().encode(message), kp))[0] };
};
async function signAndSend(b64: string, kp: Keypair): Promise<string> {
  const tx = umi.transactions.deserialize(base64.serialize(b64));
  const signed = await createSignerFromKeypair(umi, kp).signTransaction(tx);
  const sig = await umi.rpc.sendTransaction(signed, { skipPreflight: false });
  const s = base58.deserialize(sig)[0];
  const { blockhash, lastValidBlockHeight } = await umi.rpc.getLatestBlockhash();
  await umi.rpc.confirmTransaction(sig, { strategy: { type: "blockhash", blockhash, lastValidBlockHeight }, commitment: "confirmed" });
  return s;
}
const usdcOf = async (owner: string) => {
  const [ata] = findAssociatedTokenPda(umi, { mint: requiredPublicKey("TEST_USDC_MINT"), owner: publicKey(owner) });
  return fetchToken(umi, ata).then((t) => Number(t.amount) / 1e6).catch(() => 0);
};
const expect = (label: string, got: number, want: number | number[]) => {
  const ok = Array.isArray(want) ? want.includes(got) : got === want;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}: ${got} (expect ${want})`);
  if (!ok) process.exitCode = 1;
};

async function main() {
  const seller = umi.eddsa.generateKeypair();
  const buyer = umi.eddsa.generateKeypair();
  const thief = umi.eddsa.generateKeypair();
  const S = seller.publicKey.toString(), B = buyer.publicKey.toString();
  console.log(`seller ${S}\nbuyer  ${B}\n`);

  const cr = await call("/api/claims", { hackId: "drift", ...proof(seller, "create-claim", "new"), demoVictim: victim });
  if (cr.status !== 200) throw new Error(`create claim ${cr.status} ${JSON.stringify(cr.body)}`);
  const claim = cr.body.claim as J;
  const id = String(claim.id);
  const loss = Number(claim.verifiedLossUsd);
  console.log(`claim ${id}: verified $${loss}, Owed bid $${claim.bidUsd}`);

  // ---- listing attacks ----
  expect("A. list someone else's claim", (await call(`/api/claims/${id}/list`, { ...proof(thief, "list", id), askUsd: 10 })).status, 403);
  expect("B. list with a proof for another action (sell)", (await call(`/api/claims/${id}/list`, { ...proof(seller, "sell", id), askUsd: 10 })).status, 401);
  expect("C. ask above the verified claim", (await call(`/api/claims/${id}/list`, { ...proof(seller, "list", id), askUsd: loss + 1 })).status, 400);
  expect("D. ask as a string / extra field", (await call(`/api/claims/${id}/list`, { ...proof(seller, "list", id), askUsd: "5", owner: B })).status, 400);
  expect("E. ask with sub-cent precision", (await call(`/api/claims/${id}/list`, { ...proof(seller, "list", id), askUsd: 12.345 })).status, 400);

  // ---- list → delist → list ----
  const ASK = 42.5;
  const l1 = await call(`/api/claims/${id}/list`, { ...proof(seller, "list", id), askUsd: ASK });
  expect("F. list (build escrow tx)", l1.status, 200);
  expect("G. instant-sell while listing", (await call(`/api/claims/${id}/sell`, proof(seller, "sell", id))).status, 409);
  const esc1 = await signAndSend(String(l1.body.transactionBase64), seller);
  expect("H. confirm listing", (await call(`/api/claims/${id}/list/confirm`, { signature: esc1 })).status, 200);
  expect("I. delist by a stranger", (await call(`/api/claims/${id}/delist`, proof(thief, "delist", id))).status, 403);
  expect("J. delist by seller", (await call(`/api/claims/${id}/delist`, proof(seller, "delist", id))).status, 200);
  expect("K. Blink after delist is disabled", (await call(`/api/actions/claim/${id}`)).body.disabled === true ? 1 : 0, 1);
  const l2 = await call(`/api/claims/${id}/list`, { ...proof(seller, "list", id), askUsd: ASK });
  expect("L. list again", l2.status, 200);
  await call(`/api/claims/${id}/list/confirm`, { signature: await signAndSend(String(l2.body.transactionBase64), seller) });
  expect("L2. pass the escrow tx off as an instant sale to Owed (/confirm)", (await call(`/api/claims/${id}/confirm`, { signature: esc1 })).status, 409);
  const owner1 = (await fetchAsset(umi, publicKey(String(claim.asset)))).owner.toString();
  expect("M. NFT now in Owed escrow", owner1 === umi.identity.publicKey.toString() ? 1 : 0, 1);

  // ---- Blink buy ----
  const g = await call(`/api/actions/claim/${id}`);
  expect("N. Blink GET enabled with 2 actions", (g.body.links as { actions: unknown[] } | undefined)?.actions.length ?? 0, 2);
  expect("O. buy without test USDC", (await call(`/api/actions/claim/${id}`, { account: B })).status, 400);
  expect("P. faucet", (await call("/api/actions/faucet", { account: B })).status, 200);
  expect("Q. faucet again same day", (await call("/api/actions/faucet", { account: B })).status, 429);
  expect("R. seller tries to buy own listing", (await call(`/api/actions/claim/${id}`, { account: S })).status, 400);
  expect("S. junk account", (await call(`/api/actions/claim/${id}`, { account: "not-a-wallet" })).status, 400);

  const T = umi.identity.publicKey.toString();
  const sellerBefore = await usdcOf(S), buyerBefore = await usdcOf(B), treasuryBefore = await usdcOf(T);
  const buy = await call(`/api/actions/claim/${id}`, { account: B });
  expect("T. Blink POST returns a transaction", buy.body.type === "transaction" ? 1 : 0, 1);
  const buy2 = await call(`/api/actions/claim/${id}`, { account: B }); // a second, outstanding buy tx
  const sig = await signAndSend(String(buy.body.transaction), buyer);
  const done = await call(`/api/actions/claim/${id}/done`, { account: B, signature: sig });
  expect("U. action-chain callback says completed", done.body.type === "completed" ? 1 : 0, 1);
  const owner2 = (await fetchAsset(umi, publicKey(String(claim.asset)))).owner.toString();
  expect("V. NFT now with the buyer", owner2 === B ? 1 : 0, 1);
  expect("W. seller got exactly the ask", Math.round(((await usdcOf(S)) - sellerBefore) * 100), Math.round(ASK * 100));
  const FEE = (ASK * 2) / 100; // Owed's 2% buyer fee
  expect("X. buyer paid exactly ask + 2% fee", Math.round((buyerBefore - (await usdcOf(B))) * 10_000), Math.round((ASK + FEE) * 10_000));
  expect("X2. Owed treasury got exactly the 2% fee", Math.round(((await usdcOf(T)) - treasuryBefore) * 10_000), Math.round(FEE * 10_000));
  let replay = 0;
  try {
    await signAndSend(String(buy2.body.transaction), buyer);
  } catch {
    replay = 1;
  }
  expect("Y. second outstanding buy tx fails on-chain (NFT already gone)", replay, 1);
  expect("Z. buy after sold", (await call(`/api/actions/claim/${id}`, { account: B })).status, 409);
  expect("AA. seller delists after sale", (await call(`/api/claims/${id}/delist`, proof(seller, "delist", id))).status, 409);
  expect("AB. instant-sell after P2P sale", (await call(`/api/claims/${id}/sell`, proof(seller, "sell", id))).status, 409);
  const fake = await call(`/api/actions/claim/${id}/done`, { account: S, signature: sig });
  expect("AC. callback can't credit someone else", fake.status, 409);
  console.log(`\nclaim page: ${base}/claim/${id}`);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
