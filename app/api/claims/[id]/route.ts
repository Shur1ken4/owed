import type { NextRequest } from "next/server";
import { getClaim } from "@/lib/claims/store";
import { CLAIM_ID, fail, json } from "@/lib/http/respond";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { explorerTx } from "@/lib/solana/config";

/** GET /api/claims/:id — public view of a claim (all of it is public on-chain anyway). */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/claims/[id]">) {
  if (!(await rateLimit(`claim:ip:${clientIp(req)}`, 120, 60_000))) return fail(429, "Too many requests. Try again in a minute.");
  const { id } = await ctx.params;
  if (!CLAIM_ID.test(id)) return fail(404, "Claim not found.");
  const c = await getClaim(id);
  if (!c) return fail(404, "Claim not found.");
  return json({
    ...c,
    bidUsd: Number(c.bidUsdcBaseUnits) / 1e6,
    mintExplorer: c.mintSignature ? explorerTx(c.mintSignature) : null,
    saleExplorer: c.saleSignature && c.saleSignature !== "reconciled-from-chain" ? explorerTx(c.saleSignature) : null,
  });
}
