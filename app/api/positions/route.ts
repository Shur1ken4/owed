import type { NextRequest } from "next/server";
import { buildBook } from "@/lib/claims/positions";
import { listClaims } from "@/lib/claims/store";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { fail, json } from "@/lib/http/respond";
import { isBase58Address } from "@/lib/loss/rpcRead";

/**
 * GET /api/positions?wallet=<addr>  → claims this wallet bought on the board, marked to market and model.
 * GET /api/positions?book=owed      → Owed pool's book (claims bought instantly from victims).
 * Read-only and public (claim ownership is public onchain); no wallet proof needed.
 */
export async function GET(req: NextRequest) {
  if (!(await rateLimit(`positions:ip:${clientIp(req)}`, 30, 60_000))) return fail(429, "Too many requests. Try again in a minute.");
  const q = req.nextUrl.searchParams;
  const wallet = q.get("wallet");
  if (q.get("book") === "owed") return json(await buildBook(await listClaims(), "owed"));
  if (!wallet || !isBase58Address(wallet)) return fail(400, "Pass ?wallet=<Solana address> or ?book=owed.");
  return json(await buildBook(await listClaims(), { wallet }));
}
