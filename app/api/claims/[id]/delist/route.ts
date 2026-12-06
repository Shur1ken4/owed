import type { NextRequest } from "next/server";
import { z } from "zod";
import { getClaim, updateClaim } from "@/lib/claims/store";
import { SaleError } from "@/lib/solana/atomicSale";
import { reconcileListing, returnFromEscrow } from "@/lib/solana/market";
import { explorerTx } from "@/lib/solana/config";
import { ProofError, verifyWalletProof } from "@/lib/solana/walletProof";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { BASE58, CLAIM_ID, fail, json, readJson } from "@/lib/http/respond";

const Body = z
  .object({ wallet: z.string().min(32).max(44).regex(BASE58), message: z.string().max(300), signature: z.string().min(64).max(90).regex(BASE58) })
  .strict();

const inFlight = new Set<string>();

/** POST /api/claims/:id/delist { wallet, message, signature } — seller-only; Owed's escrow returns the claim token. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/claims/[id]/delist">) {
  const { id } = await ctx.params;
  if (!CLAIM_ID.test(id)) return fail(404, "Claim not found.");
  if (!(await rateLimit(`delist:ip:${clientIp(req)}`, 5, 60_000))) return fail(429, "Too many requests. Try again in a minute.");
  let b: z.infer<typeof Body>;
  try {
    b = Body.parse(await readJson(req));
  } catch {
    return fail(400, "Send { wallet, message, signature } as JSON.");
  }
  try {
    await verifyWalletProof({ action: "delist", claimId: id, wallet: b.wallet, message: b.message, signature: b.signature });
  } catch (e) {
    if (e instanceof ProofError) return fail(401, "Please sign the request with your wallet again.");
    throw e;
  }
  const found = await getClaim(id);
  if (!found) return fail(404, "Claim not found.");
  if (found.owner !== b.wallet) return fail(403, "Only the seller can take this claim off the board.");
  const claim = await reconcileListing(found);
  if (claim.status === "bought") return fail(409, "Too late — someone just bought this claim.");
  if (claim.status !== "listed") return fail(409, "This claim isn't listed.");
  if (inFlight.has(id)) return fail(409, "Already being taken off the board.");
  inFlight.add(id);
  try {
    const sig = await returnFromEscrow(claim);
    await updateClaim(id, (c) => ({ ...c, status: "open", pendingUntil: null, listing: null }));
    return json({ status: "open", signature: sig, explorer: explorerTx(sig) });
  } catch (e) {
    await reconcileListing(claim).catch(() => undefined); // maybe it was bought in between
    if (e instanceof SaleError) return fail(409, e.publicMessage);
    console.error(`[delist ${id}]`, e instanceof Error ? e.message : e);
    return fail(500, "Could not take the claim off the board. Please try again.");
  } finally {
    inFlight.delete(id);
  }
}
