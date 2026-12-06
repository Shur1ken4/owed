import type { NextRequest } from "next/server";
import { claimsSupported, getHack } from "@/lib/hacks";
import { computeLossCached } from "@/lib/loss/cache";
import { isBase58Address } from "@/lib/loss/rpcRead";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { fail, json } from "@/lib/http/respond";

/**
 * GET /api/loss?hack=drift&wallet=<address>  — read-only preview of a wallet's verified loss.
 * Public on purpose (chain data is public); anyone can look, only the owner can create a claim.
 */
export async function GET(req: NextRequest) {
  if (!(await rateLimit(`loss:ip:${clientIp(req)}`, 6, 60_000))) return fail(429, "Too many lookups. Try again in a minute.");
  const hack = req.nextUrl.searchParams.get("hack") ?? "";
  const wallet = req.nextUrl.searchParams.get("wallet") ?? "";
  const h = getHack(hack);
  if (!h) return fail(404, "Unknown incident.");
  if (!claimsSupported(h)) return fail(422, "Automatic loss proof isn't available for this incident yet. The Recovery Outlook still works.");
  if (!isBase58Address(wallet)) return fail(400, "That doesn't look like a Solana wallet address.");
  try {
    return json(await computeLossCached(hack, wallet));
  } catch (e) {
    console.error("[loss]", e instanceof Error ? e.message : e);
    return fail(502, "Couldn't read the chain or prices right now. Please try again.");
  }
}
