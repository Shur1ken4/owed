import type { NextRequest } from "next/server";
import { z } from "zod";
import { stillSellable } from "@/lib/claims/create";
import { markSold, releaseReservation, reserveForSale } from "@/lib/claims/store";
import { getHack } from "@/lib/hacks";
import { AlreadySettledError, SaleError, buildSaleTransaction } from "@/lib/solana/atomicSale";
import { LIMITS } from "@/lib/solana/config";
import { UnsafeTransactionError } from "@/lib/solana/verifySaleTx";
import { ProofError, verifyWalletProof } from "@/lib/solana/walletProof";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { withinDailyCap } from "@/lib/http/dailyCap";
import { BASE58, CLAIM_ID, fail, json, readJson } from "@/lib/http/respond";

const Body = z
  .object({
    wallet: z.string().min(32).max(44).regex(BASE58),
    message: z.string().max(300),
    signature: z.string().min(64).max(90).regex(BASE58),
  })
  .strict();

/**
 * POST /api/claims/:id/sell  { wallet, message, signature }
 * `message`/`signature` = a fresh single-use wallet signature proving the caller owns `wallet`
 * (see lib/solana/walletProof.ts) — without it anyone could lock a claim with a public address.
 * Returns a sale transaction already signed by the treasury; the wallet signs + sends it.
 * Amount, mints and accounts all come from our store and the chain — never from this request.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/claims/[id]/sell">) {
  const { id } = await ctx.params;
  if (!CLAIM_ID.test(id)) return fail(404, "Claim not found.");
  if (!(await rateLimit(`sell:ip:${clientIp(req)}`, 10, 60_000))) return fail(429, "Too many requests. Try again in a minute.");

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await readJson(req));
  } catch {
    return fail(400, "Send { wallet, message, signature } as JSON.");
  }
  const { wallet } = body;
  if (!(await rateLimit(`sell:wallet:${wallet}`, 5, 60_000))) return fail(429, "Too many requests. Try again in a minute.");
  try {
    await verifyWalletProof({ action: "sell", claimId: id, wallet, message: body.message, signature: body.signature });
  } catch (e) {
    if (e instanceof ProofError) return fail(401, "Please sign the request with your wallet again.");
    throw e;
  }

  if (!(await withinDailyCap("instantSales"))) return fail(429, "Owed's pool has reached today's limit of instant purchases on devnet. List the claim instead, or try tomorrow (UTC).");

  const reserved = await reserveForSale(id, Date.now() + LIMITS.pendingSaleMs);
  if (reserved === "not_found") return fail(404, "Claim not found.");
  if (reserved === "sold") return fail(409, "This claim has already been sold.");
  if (reserved === "listed") return fail(409, "This claim is listed for sale. Take it off the board first to accept Owed's instant offer.");
  if (reserved === "busy") return fail(409, "A sale for this claim is already in progress. Try again in about a minute.");

  try {
    // Double-sell guard, re-checked now: the recovery tokens behind the claim must still be held.
    const hack = getHack(reserved.hackId);
    if (hack && reserved.owner === wallet && !(await stillSellable(reserved, hack))) {
      await releaseReservation(id);
      return fail(409, `The ${hack.recovery_token?.symbol ?? "recovery"} tokens behind this claim have moved since it was created, so Owed can't buy it.`);
    }
    const built = await buildSaleTransaction(reserved, wallet);
    return json({ claimId: id, ...built, expiresAt: reserved.pendingUntil });
  } catch (e) {
    if (e instanceof AlreadySettledError) {
      // The sale landed on-chain but nobody confirmed it: the chain is the truth, so record it.
      await markSold(id, "reconciled-from-chain");
      return fail(409, "This claim has already been sold.");
    }
    await releaseReservation(id);
    if (e instanceof SaleError) return fail(400, e.publicMessage);
    if (e instanceof UnsafeTransactionError) {
      console.error(`[sell ${id}] BLOCKED unsafe tx:`, e.message);
      return fail(500, "We stopped this sale for safety. Please contact us.");
    }
    console.error(`[sell ${id}]`, e instanceof Error ? e.message : e);
    return fail(500, "Something went wrong. Please try again.");
  }
}
