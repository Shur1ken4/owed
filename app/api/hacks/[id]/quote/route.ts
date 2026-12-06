import type { NextRequest } from "next/server";
import { claimsSupported, getHack } from "@/lib/hacks";
import { getOutlook, quote } from "@/lib/pricing/outlook";
import { DEFAULT_ASSUMPTIONS, validateAssumptions, type BidAssumptions } from "@/lib/pricing/bid";
import { isBase58Address } from "@/lib/loss/rpcRead";
import { recoveryTokenBalance, sellableClaimUsd } from "@/lib/loss/holdings";
import { LIMITS } from "@/lib/solana/config";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { fail, json } from "@/lib/http/respond";

const KEYS = Object.keys(DEFAULT_ASSUMPTIONS) as (keyof BidAssumptions)[];

/**
 * GET /api/hacks/[id]/quote?usd=10000[&wallet=<addr>][&pFunds=0.1…]
 * Four ways out for a claim of `usd`: Owed instant bid · DEX exit · redeem now · hold.
 * Assumptions may be changed to explore ("what if"), marked assumptions:"custom". No quote is a firm offer —
 * a real sale always uses the server's own assumptions and the server-computed loss.
 * With `wallet`, the claim is capped by the recovery tokens that wallet still holds (double-sell guard).
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/hacks/[id]/quote">) {
  if (!(await rateLimit(`quote:ip:${clientIp(req)}`, 30, 60_000))) return fail(429, "Too many requests. Try again in a minute.");
  const { id } = await ctx.params;
  const hack = /^[a-z0-9-]{1,40}$/.test(id) ? getHack(id) : undefined;
  if (!hack) return fail(404, "Unknown incident.");
  // No bids where Owed can't verify a loss: a price on an unprovable claim would be a guess.
  if (!claimsSupported(hack)) return fail(422, "Owed can't verify losses for this incident yet, so it doesn't quote bids on it.");
  const q = req.nextUrl.searchParams;

  const usdRaw = q.get("usd") ?? "";
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(usdRaw) || !(Number(usdRaw) >= 1 && Number(usdRaw) <= 1_000_000_000)) return fail(400, "usd must be a dollar amount between 1 and 1,000,000,000.");
  let claimUsd = Number(usdRaw);

  let assumptions: BidAssumptions = { ...DEFAULT_ASSUMPTIONS };
  let overridden = false;
  for (const k of KEYS) {
    const v = q.get(k);
    if (v === null) continue;
    if (!/^(0(\.\d{1,4})?|1(\.0{1,4})?)$/.test(v)) return fail(400, `${k} must be a number between 0 and 1.`);
    assumptions[k] = Number(v);
    overridden = true;
  }
  try {
    assumptions = validateAssumptions(assumptions);
  } catch (e) {
    return fail(400, (e as Error).message);
  }

  const wallet = q.get("wallet");
  let heldNote: string | null = null;
  if (wallet !== null) {
    if (!isBase58Address(wallet)) return fail(400, "That doesn't look like a Solana wallet address.");
    try {
      const held = await recoveryTokenBalance(hack, wallet);
      const capped = sellableClaimUsd(claimUsd, held, hack.recovery_token?.claim_usd_per_token.value ?? 1);
      if (capped < claimUsd) heldNote = `Capped to the ${hack.recovery_token?.symbol} this wallet still holds — sold or redeemed tokens can't be sold again.`;
      claimUsd = Math.floor(capped * 100) / 100;
    } catch (e) {
      console.error("[quote] holdings", e instanceof Error ? e.message : e);
      return fail(502, "Couldn't check the wallet's recovery tokens right now.");
    }
  }

  try {
    const o = await getOutlook(hack.id)!;
    const r = claimUsd > 0 ? quote(o, claimUsd, LIMITS.maxBidUsdc, assumptions) : null;
    return json({ claimUsd, assumptions: overridden ? "custom" : "owed_default", firmOffer: false, heldNote, quote: r, generatedAt: o.generatedAt, notFinancialAdvice: true });
  } catch (e) {
    console.error("[quote]", e instanceof Error ? e.message : e);
    return fail(502, "Couldn't load market data right now. Please try again.");
  }
}
