import type { NextRequest } from "next/server";
import { publicKey } from "@metaplex-foundation/umi";
import { base58 } from "@metaplex-foundation/umi/serializers";
import { z } from "zod";
import { getClaim, markSold } from "@/lib/claims/store";
import { isClaimSettled } from "@/lib/solana/atomicSale";
import { explorerTx, treasuryUmi } from "@/lib/solana/config";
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
  if (!rateLimit(`confirm:ip:${clientIp(req)}`, 20, 60_000)) return fail(429, "Too many requests.");

  let signature: string;
  try {
    signature = Body.parse(await readJson(req)).signature;
  } catch {
    return fail(400, "Send { signature } as JSON.");
  }

  const claim = await getClaim(id);
  if (!claim) return fail(404, "Claim not found.");
  if (claim.status === "sold") return json({ status: "sold", signature: claim.saleSignature, explorer: explorerTx(claim.saleSignature!) });

  try {
    const umi = treasuryUmi();
    const tx = await umi.rpc.getTransaction(base58.serialize(signature), { commitment: "confirmed" });
    if (!tx || tx.meta.err) return fail(409, "That transaction did not succeed (yet). Try again in a few seconds.");
    const keys = tx.message.accounts.map(String);
    if (!keys.includes(claim.asset) || !keys.includes(umi.identity.publicKey.toString()) || !keys.includes(publicKey(claim.owner).toString())) {
      return fail(400, "That transaction is not the sale of this claim.");
    }
    if (!(await isClaimSettled(claim))) return fail(409, "The claim token has not reached Owed yet.");
    await markSold(id, signature);
    return json({ status: "sold", signature, explorer: explorerTx(signature) });
  } catch (e) {
    console.error(`[confirm ${id}]`, e instanceof Error ? e.message : e);
    return fail(500, "Could not check the transaction. Please try again.");
  }
}
