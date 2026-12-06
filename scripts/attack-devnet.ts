/**
 * Live attack on devnet: the seller adds a BurnDelegate (accomplice can burn the NFT after Owed
 * pays) to their claim, then tries to sell. Owed must refuse before signing anything.
 */
import { readFileSync } from "node:fs";
import { loadEnv } from "./env-file";
loadEnv();
import { addPlugin, fetchAsset, fetchCollection } from "@metaplex-foundation/mpl-core";
import { createSignerFromKeypair, generateSigner, publicKey } from "@metaplex-foundation/umi";
import { getClaim, nextClaimId, putClaim } from "../lib/claims/store";
import { buildSaleTransaction } from "../lib/solana/atomicSale";
import { mintClaimToken } from "../lib/solana/claimToken";
import { requiredPublicKey, treasuryUmi } from "../lib/solana/config";

async function main() {
  const umi = treasuryUmi();
  const kp = umi.eddsa.createKeypairFromSecretKey(Uint8Array.from(JSON.parse(readFileSync(".keys/demo-claimant.json", "utf8"))));
  const seller = createSignerFromKeypair(umi, kp);
  const id = await nextClaimId();
  const m = await mintClaimToken({ claimId: id, owner: seller.publicKey.toString(), hackId: "drift", verifiedLossUsd: 1000, passportHash: null });
  await putClaim({ id, hackId: "drift", owner: seller.publicKey.toString(), asset: m.asset, verifiedLossUsd: 1000, bidUsdcBaseUnits: "10000000",
    passportHash: null, status: "open", pendingUntil: null, saleSignature: null, mintSignature: m.signature, createdAt: new Date().toISOString(), demo: true });
  const accomplice = generateSigner(umi).publicKey;
  const collection = await fetchCollection(umi, requiredPublicKey("OWED_CLAIM_COLLECTION"));
  await addPlugin(umi, {
    asset: publicKey(m.asset), collection: collection.publicKey, authority: seller, payer: seller,
    plugin: { type: "BurnDelegate", authority: { type: "Address", address: accomplice } },
  }).sendAndConfirm(umi);
  const a = await fetchAsset(umi, publicKey(m.asset));
  console.log(`Seller added a BurnDelegate for ${accomplice} to ${id}: ${a.burnDelegate ? "yes" : "no"}`);
  try {
    await buildSaleTransaction((await getClaim(id))!, seller.publicKey.toString());
    console.log("!!! Owed built and signed the sale (BAD)");
  } catch (e) {
    console.log(`Owed refused before signing: ${(e as Error).message} ✓`);
  }
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
