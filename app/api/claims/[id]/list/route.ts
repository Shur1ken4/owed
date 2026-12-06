import type { NextRequest } from "next/server";
import { z } from "zod";
import { stillSellable } from "@/lib/claims/create";
import { getClaim, updateClaim } from "@/lib/claims/store";
import { getHack } from "@/lib/hacks";
import { SaleError } from "@/lib/solana/atomicSale";
import { buildListTransaction, LISTING_MS, reconcileListing, validateAsk } from "@/lib/solana/market";
import { ProofError, verifyWalletProof } from "@/lib/solana/walletProof";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { BASE58, CLAIM_ID, fail, json, readJson } from "@/lib/http/respond";

const Body = z
  .object({
    wallet: z.string().min(32).max(44).regex(BASE58),
    message: z.string().max(300),
    signature: z.string().min(64).max(90).regex(BASE58),
    askUsd: z.number().finite(),
  })
  .strict();

/**
 * POST /api/claims/:id/list  { wallet, message, signature, askUsd }
 * Seller proves ownership ("list" proof), picks an ask. Returns an UNSIGNED tx moving the claim NFT into Owed's
 * escrow; the seller signs + sends it, then calls /list/confirm. Treasury signs nothing here.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/claims/[id]/list">) {
  const { id } = await ctx.params;
  if (!CLAIM_ID.test(id)) return fail(404, "Claim not found.");
  if (!(await rateLimit(`list:ip:${clientIp(req)}`, 10, 60_000))) return fail(429, "Too many requests. Try again in a minute.");
  let b: z.infer<typeof Body>;
  try {
    b = Body.parse(await readJson(req));
  } catch {
    return fail(400, "Send { wallet, message, signature, askUsd } as JSON.");
  }
  try {
    await verifyWalletProof({ action: "list", claimId: id, wallet: b.wallet, message: b.message, signature: b.signature });
  } catch (e) {
    if (e instanceof ProofError) return fail(401, "Please sign the request with your wallet again.");
    throw e;
  }
  let claim = await getClaim(id);
  if (!claim) return fail(404, "Claim not found.");
  if (claim.owner !== b.wallet) return fail(403, "This wallet does not own this claim.");
  claim = await reconcileListing(claim);
  if (claim.status === "listed") return fail(409, "This claim is already listed.");
  let ask: bigint;
  try {
    ask = validateAsk(b.askUsd, claim);
  } catch (e) {
    return fail(400, e instanceof SaleError ? e.publicMessage : "Invalid asking price.");
  }
  const hack = getHack(claim.hackId);
  if (hack && !(await stillSellable(claim, hack))) {
    return fail(409, `The ${hack.recovery_token?.symbol ?? "recovery"} tokens behind this claim have moved since it was created, so it can't be listed.`);
  }

  const now = Date.now();
  const reserved = await updateClaim<"busy" | "unavailable">(id, (c) => {
    if ((c.status === "listing" || c.status === "pending") && (c.pendingUntil ?? 0) > now) return "busy";
    if (c.status !== "open" && c.status !== "listing" && c.status !== "pending") return "unavailable"; // sold / listed / bought
    return { ...c, status: "listing", pendingUntil: now + LISTING_MS, listing: { askUsdcBaseUnits: ask.toString(), listedAt: new Date(now).toISOString(), escrowSignature: null } };
  });
  if (reserved === "busy") return fail(409, "A sale or listing for this claim is already in progress. Try again in a couple of minutes.");
  if (reserved === "unavailable" || reserved === "not_found") return fail(409, "This claim can't be listed (already sold or in a sale).");

  try {
    const built = await buildListTransaction(reserved, b.wallet);
    return json({ claimId: id, askUsd: b.askUsd, ...built, expiresAt: now + LISTING_MS });
  } catch (e) {
    await updateClaim(id, (c) => (c.status === "listing" ? { ...c, status: "open", pendingUntil: null, listing: null } : c));
    if (e instanceof SaleError) return fail(400, e.publicMessage);
    console.error(`[list ${id}]`, e instanceof Error ? e.message : e);
    return fail(500, "Something went wrong. Please try again.");
  }
}
