import type { NextRequest } from "next/server";
import { base58 } from "@metaplex-foundation/umi/serializers";
import { z } from "zod";
import { getClaim, updateClaim } from "@/lib/claims/store";
import { reconcileListing } from "@/lib/solana/market";
import { explorerTx, treasuryUmi } from "@/lib/solana/config";
import { actionError, actionJson, actionOptions, appUrl } from "@/lib/http/actions";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { BASE58, CLAIM_ID, readJson } from "@/lib/http/respond";

export const OPTIONS = actionOptions;

const Body = z.object({ account: z.string().min(32).max(44).regex(BASE58), signature: z.string().min(64).max(90).regex(BASE58) }).passthrough();

/**
 * Action-chaining callback (spec: NextActionPostRequest) after the buyer's transaction.
 * Records the purchase ONLY if the chain shows that tx succeeded, touched this claim, and the buyer now owns the NFT.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/actions/claim/[id]/done">) {
  const { id } = await ctx.params;
  if (!CLAIM_ID.test(id)) return actionError(404, "Claim not found.");
  if (!(await rateLimit(`buydone:ip:${clientIp(req)}`, 20, 60_000))) return actionError(429, "Too many requests.");
  let b: z.infer<typeof Body>;
  try {
    b = Body.parse(await readJson(req, 4096));
  } catch {
    return actionError(400, "Send { account, signature } as JSON.");
  }
  const found = await getClaim(id);
  if (!found) return actionError(404, "Claim not found.");
  try {
    const umi = treasuryUmi();
    const tx = await umi.rpc.getTransaction(base58.serialize(b.signature), { commitment: "confirmed" });
    if (!tx || tx.meta.err) return actionError(409, "That transaction did not succeed (yet). Refresh in a few seconds.");
    const keys = tx.message.accounts.map(String);
    if (!keys.includes(found.asset) || !keys.includes(b.account)) return actionError(400, "That transaction is not a purchase of this claim.");
    const c = await reconcileListing(found);
    if (c.status !== "bought" || c.buyer !== b.account) return actionError(409, "The claim token hasn't reached your wallet yet.");
    await updateClaim(id, (x) => (x.buySignature === "reconciled-from-chain" || !x.buySignature ? { ...x, buySignature: b.signature } : x));
    return actionJson({
      type: "completed",
      icon: `${appUrl(req)}/api/actions/claim/${id}/image`,
      title: `You bought ${id}`,
      description: `The claim token is in your wallet and the seller was paid in the same transaction. ${explorerTx(b.signature)}`,
      label: "Bought",
    });
  } catch (e) {
    console.error(`[buy-done ${id}]`, e instanceof Error ? e.message : e);
    return actionError(500, "Could not check the transaction. Please try again.");
  }
}
