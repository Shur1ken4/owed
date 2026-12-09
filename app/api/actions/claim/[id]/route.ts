import type { NextRequest } from "next/server";
import { z } from "zod";
import { publicClaim } from "@/lib/claims/public";
import { getClaim } from "@/lib/claims/store";
import { getHack } from "@/lib/hacks";
import { stillSellable } from "@/lib/claims/create";
import { usd } from "@/lib/format";
import { SaleError } from "@/lib/solana/atomicSale";
import { buildBuyTransaction, reconcileListing } from "@/lib/solana/market";
import { MARKET_FEE_PCT, buyerTotalUsd } from "@/lib/pricing/fee";
import { UnsafeTransactionError } from "@/lib/solana/verifySaleTx";
import { actionError, actionJson, actionOptions, appUrl } from "@/lib/http/actions";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { BASE58, CLAIM_ID, readJson } from "@/lib/http/respond";

export const OPTIONS = actionOptions;

/** GET /api/actions/claim/:id — Solana Action metadata for the "Buy this claim" Blink. */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/actions/claim/[id]">) {
  const { id } = await ctx.params;
  if (!CLAIM_ID.test(id)) return actionError(404, "Claim not found.");
  const found = await getClaim(id);
  if (!found) return actionError(404, "Claim not found.");
  const c = await reconcileListing(found).catch(() => found);
  const p = await publicClaim(c);
  const base = appUrl(req);
  const forSale = c.status === "listed" && p.askUsd !== null;
  const description = [
    `${p.hackName} hack claim${p.demo ? " (demo)" : ""}. Verified loss ${usd(p.claimUsd)}, priced with CoinGecko data.`,
    forSale ? `Ask ${usd(p.askUsd)} test USDC + ${MARKET_FEE_PCT}% Owed fee (${usd(buyerTotalUsd(p.askUsd!))} total)${p.fairValueUsd ? ` (Owed's fair-value estimate ${usd(p.fairValueUsd)})` : ""}.` : "Not for sale right now.",
    p.pqSigned ? "Post-quantum signed Claim Passport." : "",
    "Devnet only: test USDC. Not financial advice. Not a legal transfer of claims.",
  ].filter(Boolean).join(" ");
  return actionJson({
    type: "action",
    icon: `${base}/api/actions/claim/${id}/image`,
    title: `Owed claim ${id} · ${p.hackName} hack`,
    description,
    label: forSale ? `Buy for ${usd(buyerTotalUsd(p.askUsd!))}` : c.status === "bought" ? "Sold" : "Not for sale",
    disabled: !forSale,
    ...(forSale
      ? {
          links: {
            actions: [
              { type: "transaction", label: `Buy this claim (${usd(buyerTotalUsd(p.askUsd!))} test USDC incl. fee)`, href: `/api/actions/claim/${id}` },
              { type: "post", label: "Get 1,000 test USDC (free)", href: "/api/actions/faucet" },
            ],
          },
        }
      : {}),
  });
}

const Body = z.object({ account: z.string().min(32).max(44).regex(BASE58), type: z.string().optional(), data: z.unknown().optional() });

/** POST /api/actions/claim/:id { account } — buy transaction: buyer's USDC → seller, claim NFT escrow → buyer. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/actions/claim/[id]">) {
  const { id } = await ctx.params;
  if (!CLAIM_ID.test(id)) return actionError(404, "Claim not found.");
  if (!(await rateLimit(`buy:ip:${clientIp(req)}`, 10, 60_000))) return actionError(429, "Too many requests. Try again in a minute.");
  let account: string;
  try {
    account = Body.parse(await readJson(req)).account;
  } catch {
    return actionError(400, "Send { account } as JSON.");
  }
  if (!(await rateLimit(`buy:wallet:${account}`, 6, 60_000))) return actionError(429, "Too many requests. Try again in a minute.");
  const found = await getClaim(id);
  if (!found) return actionError(404, "Claim not found.");
  try {
    const c = await reconcileListing(found);
    if (c.status !== "listed") return actionError(409, c.status === "bought" ? "Someone already bought this claim." : "This claim isn't for sale right now.");
    const hack = getHack(c.hackId);
    if (hack && !(await stillSellable(c, hack))) return actionError(409, "The recovery tokens behind this claim have moved, so it can't be sold right now.");
    const built = await buildBuyTransaction(c, account);
    return actionJson({
      type: "transaction",
      transaction: built.transactionBase64,
      message: `Buying ${id}: ${usd(built.askUsdc)} to the seller + ${usd(built.feeUsdc)} Owed fee (${usd(built.totalUsdc)} test USDC). The claim token and the payment move in one transaction.`,
      links: { next: { type: "post", href: `/api/actions/claim/${id}/done` } },
    });
  } catch (e) {
    if (e instanceof SaleError) return actionError(400, e.publicMessage);
    if (e instanceof UnsafeTransactionError) {
      console.error(`[buy ${id}] BLOCKED unsafe tx:`, e.message);
      return actionError(500, "We stopped this purchase for safety.");
    }
    console.error(`[buy ${id}]`, e instanceof Error ? e.message : e);
    return actionError(500, "Something went wrong. Please try again.");
  }
}
