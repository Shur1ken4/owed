import type { NextRequest } from "next/server";
import { getClaim } from "@/lib/claims/store";
import { CLAIM_ID, fail, json } from "@/lib/http/respond";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";

/** Off-chain NFT metadata for an Owed claim (the on-chain Attributes plugin is the source of truth). */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/claims/[id]/metadata">) {
  if (!(await rateLimit(`meta:ip:${clientIp(req)}`, 240, 60_000))) return fail(429, "Too many requests. Try again in a minute.");
  const { id } = await ctx.params;
  if (!CLAIM_ID.test(id)) return fail(404, "Claim not found.");
  const c = await getClaim(id);
  if (!c) return fail(404, "Claim not found.");
  return json({
    name: `Owed Claim #${id.replace("OWED-", "")}`,
    symbol: "OWED",
    description: `${c.demo ? "DEVNET DEMO. " : ""}A claim on losses from the ${c.hackId} incident, verified by Owed. Not a legal transfer of claim rights. Devnet only.`,
    attributes: [
      { trait_type: "claim_id", value: id },
      { trait_type: "hack_id", value: c.hackId },
      { trait_type: "verified_loss_usd", value: c.verifiedLossUsd.toFixed(2) },
      { trait_type: "passport_hash", value: c.passportHash ?? "pending" },
      { trait_type: "status", value: c.status },
    ],
  });
}
