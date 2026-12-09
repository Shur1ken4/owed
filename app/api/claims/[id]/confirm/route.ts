import type { NextRequest } from "next/server";
import { publicKey } from "@metaplex-foundation/umi";
import { base58 } from "@metaplex-foundation/umi/serializers";
import { z } from "zod";
import { getClaim, markSold } from "@/lib/claims/store";
import { isClaimSettled } from "@/lib/solana/atomicSale";
import { tokenDelta } from "@/lib/solana/tokenDelta";
import { findAssociatedTokenPda } from "@metaplex-foundation/mpl-toolbox";
import { explorerTx, requiredPublicKey, treasuryUmi } from "@/lib/solana/config";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { BASE58, CLAIM_ID, fail, json, readJson } from "@/lib/http/respond";

const Body = z.object({ signature: z.string().min(64).max(90).regex(BASE58) }).strict();

/**
 * POST /api/claims/:id/confirm  { signature }
 * Marks a claim sold ONLY if the chain shows: that transaction succeeded, it touched this
 * claim NFT, and the treasury now owns the NFT. The client's word is never enough.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/claims/[id]/confirm">) {
  const { id } = await ctx.params;
  if (!CLAIM_ID.test(id)) return fail(404, "Claim not found.");
  if (!(await rateLimit(`confirm:ip:${clientIp(req)}`, 20, 60_000))) return fail(429, "Too many requests.");

  let signature: string;
  try {
    signature = Body.parse(await readJson(req)).signature;
  } catch {
    return fail(400, "Send { signature } as JSON.");
  }

  const claim = await getClaim(id);
  if (!claim) return fail(404, "Claim not found.");
  if (claim.status === "sold") return json({ status: "sold", signature: claim.saleSignature, explorer: explorerTx(claim.saleSignature!) });
  // Only an instant sale that was actually started can be confirmed here. A LISTED claim also sits with the
  // treasury (escrow) — without this check, its escrow tx could be passed off as a "sale to Owed".
  if (claim.status !== "pending" && claim.status !== "open") return fail(409, "This claim is not being sold to Owed.");

  try {
    const umi = treasuryUmi();
    const tx = await umi.rpc.getTransaction(base58.serialize(signature), { commitment: "confirmed" });
    if (!tx || tx.meta.err) return fail(409, "That transaction did not succeed (yet). Try again in a few seconds.");
    const keys = tx.message.accounts.map(String);
    const [treasuryUsdc] = findAssociatedTokenPda(umi, { mint: requiredPublicKey("TEST_USDC_MINT"), owner: umi.identity.publicKey });
    if (!keys.includes(claim.asset) || !keys.includes(umi.identity.publicKey.toString()) || !keys.includes(publicKey(claim.owner).toString()) || !keys.includes(treasuryUsdc.toString())) {
      return fail(400, "That transaction is not the sale of this claim."); // a sale always moves treasury USDC
    }
    // The money must actually have moved: the claimant's test-USDC account went up by exactly the stored bid.
    const [claimantUsdc] = findAssociatedTokenPda(umi, { mint: requiredPublicKey("TEST_USDC_MINT"), owner: publicKey(claim.owner) });
    if (tokenDelta(keys, tx.meta.preTokenBalances, tx.meta.postTokenBalances, claimantUsdc.toString()) !== BigInt(claim.bidUsdcBaseUnits)) {
      return fail(400, "That transaction did not pay this claim's offer.");
    }
    if (!(await isClaimSettled(claim))) return fail(409, "The claim token has not reached Owed yet.");
    await markSold(id, signature);
    return json({ status: "sold", signature, explorer: explorerTx(signature) });
  } catch (e) {
    console.error(`[confirm ${id}]`, e instanceof Error ? e.message : e);
    return fail(500, "Could not check the transaction. Please try again.");
  }
}
