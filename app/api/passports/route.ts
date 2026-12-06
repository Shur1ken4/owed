import type { NextRequest } from "next/server";
import { z } from "zod";
import { claimsSupported, getHack } from "@/lib/hacks";
import { computeLossCached } from "@/lib/loss/cache";
import { buildPassport, PassportError } from "@/lib/passport/build";
import { claimantKey, passportIndex, passports } from "@/lib/passport/store";
import { ProofError, verifyWalletProof } from "@/lib/solana/walletProof";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { BASE58, fail, json, readJson } from "@/lib/http/respond";

const Body = z
  .object({
    hackId: z.string().regex(/^[a-z0-9-]{1,40}$/),
    wallet: z.string().min(32).max(44).regex(BASE58),
    message: z.string().max(300),
    signature: z.string().min(64).max(90).regex(BASE58),
  })
  .strict();

/**
 * POST /api/passports  { hackId, wallet, message, signature }
 * Owner-only (signed wallet proof). The loss is recomputed HERE from chain + CoinGecko data —
 * the request carries no amounts. Same evidence → same passport (idempotent by hash).
 */
export async function POST(req: NextRequest) {
  if (!rateLimit(`passport:ip:${clientIp(req)}`, 5, 60_000)) return fail(429, "Too many requests. Try again in a minute.");
  let b: z.infer<typeof Body>;
  try {
    b = Body.parse(await readJson(req));
  } catch {
    return fail(400, "Send { hackId, wallet, message, signature } as JSON.");
  }
  const h = getHack(b.hackId);
  if (!h) return fail(404, "Unknown incident.");
  if (!claimsSupported(h)) return fail(422, "Automatic loss proof isn't available for this incident yet. The Recovery Outlook still works.");
  try {
    verifyWalletProof({ action: "create-claim", claimId: "new", wallet: b.wallet, message: b.message, signature: b.signature });
  } catch (e) {
    if (e instanceof ProofError) return fail(401, "Please sign the request with your wallet again.");
    throw e;
  }
  try {
    // One passport per (incident, wallet): return the existing one instead of minting a duplicate.
    const key = claimantKey(b.hackId, b.wallet);
    const existingId = await passportIndex.get(key);
    const existing = existingId ? await passports.get(existingId) : undefined;
    if (existing) return json({ passport: existing, existing: true });

    const report = await computeLossCached(b.hackId, b.wallet);
    const rec = await buildPassport(report);
    const winner = await passportIndex.putIfAbsent(key, rec.id); // serialised: parallel requests get one winner
    if (winner !== rec.id) {
      const w = await passports.get(winner);
      return w ? json({ passport: w, existing: true }) : fail(409, "Your passport is being created. Try again in a few seconds.");
    }
    const stored = await passports.putIfAbsent(rec.id, rec);
    return json({ passport: stored, report });
  } catch (e) {
    if (e instanceof PassportError) return fail(422, e.message);
    console.error("[passport]", e instanceof Error ? e.message : e);
    return fail(502, "Couldn't build the passport right now. Please try again.");
  }
}
