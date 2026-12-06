/**
 * Owed claim token = one Metaplex Core NFT per claim, inside the "Owed Claims" collection.
 * The collection's update authority is the Owed treasury, so only Owed can mint claims or
 * change their attributes (a holder cannot inflate their own loss).
 */
import { create, fetchCollection } from "@metaplex-foundation/mpl-core";
import { generateSigner, publicKey } from "@metaplex-foundation/umi";
import { base58 } from "@metaplex-foundation/umi/serializers";
import { ensureDevnetChain, requiredPublicKey, treasuryUmi } from "./config";
import { assertDevnet } from "./devnetGuard";

export interface MintClaimInput {
  claimId: string; // OWED-0001
  owner: string; // claimant wallet
  hackId: string;
  verifiedLossUsd: number;
  passportHash: string | null;
}

export function claimMetadataUri(claimId: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${base}/api/claims/${claimId}/metadata`;
}

export async function mintClaimToken(input: MintClaimInput): Promise<{ asset: string; signature: string }> {
  assertDevnet();
  if (!/^OWED-\d{4,}$/.test(input.claimId)) throw new Error("bad claim id");
  if (!(input.verifiedLossUsd >= 0 && Number.isFinite(input.verifiedLossUsd))) throw new Error("bad loss amount");
  const umi = treasuryUmi();
  await ensureDevnetChain(umi);
  const collection = await fetchCollection(umi, requiredPublicKey("OWED_CLAIM_COLLECTION"));
  const asset = generateSigner(umi);

  const res = await create(umi, {
    asset,
    collection,
    owner: publicKey(input.owner),
    name: `Owed Claim #${input.claimId.replace("OWED-", "")}`,
    uri: claimMetadataUri(input.claimId),
    plugins: [
      {
        type: "Attributes",
        attributeList: [
          { key: "claim_id", value: input.claimId },
          { key: "hack_id", value: input.hackId },
          { key: "total_usd", value: input.verifiedLossUsd.toFixed(2) },
          { key: "passport_hash", value: input.passportHash ?? "pending" },
        ],
      },
    ],
  }).sendAndConfirm(umi);

  return { asset: asset.publicKey.toString(), signature: base58.deserialize(res.signature)[0] };
}
