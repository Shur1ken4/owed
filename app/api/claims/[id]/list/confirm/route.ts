import type { NextRequest } from "next/server";
import { base58 } from "@metaplex-foundation/umi/serializers";
import { z } from "zod";
import { getClaim, updateClaim } from "@/lib/claims/store";
import { reconcileListing } from "@/lib/solana/market";
import { explorerTx, treasuryUmi } from "@/lib/solana/config";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { BASE58, CLAIM_ID, fail, json, readJson } from "@/lib/http/respond";

const Body = z.object({ signature: z.string().min(64).max(90).regex(BASE58) }).strict();

/** POST /api/claims/:id/list/confirm { signature } — listed only if the chain shows the NFT in Owed's escrow. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/claims/[id]/list/confirm">) {
  const { id } = await ctx.params;
  if (!CLAIM_ID.test(id)) return fail(404, "Claim not found.");
  if (!(await rateLimit(`listconfirm:ip:${clientIp(req)}`, 20, 60_000))) return fail(429, "Too many requests.");
  let signature: string;
  try {
    signature = Body.parse(await readJson(req)).signature;
  } catch {
    return fail(400, "Send { signature } as JSON.");
  }
  const claim = await getClaim(id);
  if (!claim) return fail(404, "Claim not found.");
  try {
    const umi = treasuryUmi();
    const tx = await umi.rpc.getTransaction(base58.serialize(signature), { commitment: "confirmed" });
    if (!tx || tx.meta.err) return fail(409, "That transaction did not succeed (yet). Try again in a few seconds.");
    const keys = tx.message.accounts.map(String);
    if (!keys.includes(claim.asset) || !keys.includes(claim.owner)) return fail(400, "That transaction is not the listing of this claim.");
    const r = await reconcileListing(claim);
    if (r.status !== "listed") return fail(409, "The claim token hasn't reached escrow yet.");
    await updateClaim(id, (c) => (c.listing && !c.listing.escrowSignature ? { ...c, listing: { ...c.listing, escrowSignature: signature } } : c));
    return json({ status: "listed", signature, explorer: explorerTx(signature) });
  } catch (e) {
    console.error(`[list-confirm ${id}]`, e instanceof Error ? e.message : e);
    return fail(500, "Could not check the transaction. Please try again.");
  }
}
