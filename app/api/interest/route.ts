import type { NextRequest } from "next/server";
import { z } from "zod";
import { interestSummary, registerLoss } from "@/lib/claims/interest";
import { claimsSupported, getHack } from "@/lib/hacks";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { BASE58, fail, json, readJson } from "@/lib/http/respond";
import { ProofError, verifyWalletProof } from "@/lib/solana/walletProof";

const HACK_ID = /^[a-z0-9-]{1,40}$/;

const Body = z
  .object({
    hackId: z.string().regex(HACK_ID),
    wallet: z.string().min(32).max(44).regex(BASE58),
    lossUsd: z.number().finite().positive().max(1e9).nullable(),
    contact: z
      .string()
      .regex(/^@?[A-Za-z0-9_]{2,32}$/)
      .nullable(),
    message: z.string().max(300),
    signature: z.string().min(64).max(90).regex(BASE58),
  })
  .strict();

/** GET /api/interest?hack=<id> → { wallets, reportedUsd } (public counts only; contacts stay private). */
export async function GET(req: NextRequest) {
  if (!(await rateLimit(`interest:get:${clientIp(req)}`, 60, 60_000))) return fail(429, "Too many requests. Try again in a minute.");
  const id = req.nextUrl.searchParams.get("hack") ?? "";
  if (!HACK_ID.test(id) || !getHack(id)) return fail(404, "Unknown incident.");
  return json(await interestSummary(id));
}

/**
 * POST /api/interest { hackId, wallet, lossUsd|null, contact|null, message, signature }
 * "Register your loss" while automatic loss proof isn't available for an incident. The wallet signs
 * (action "register", bound to the incident) so nobody can register someone else's wallet.
 * Self-reported and unverified: never priced, never minted.
 */
export async function POST(req: NextRequest) {
  if (!(await rateLimit(`interest:ip:${clientIp(req)}`, 5, 60_000))) return fail(429, "Too many requests. Try again in a minute.");
  let b: z.infer<typeof Body>;
  try {
    b = Body.parse(await readJson(req));
  } catch {
    return fail(400, "Check the amount and handle (letters, numbers and _ only) and try again.");
  }
  const hack = getHack(b.hackId);
  if (!hack) return fail(404, "Unknown incident.");
  if (claimsSupported(hack)) return fail(409, "Offers are already open for this incident. Use 'Check my claim' instead.");
  if (b.lossUsd !== null && b.lossUsd > hack.total_loss_usd.value) return fail(400, "That's more than the whole incident lost. Please check the amount.");
  try {
    await verifyWalletProof({ action: "register", claimId: `hack:${hack.id}`, wallet: b.wallet, message: b.message, signature: b.signature });
  } catch (e) {
    if (e instanceof ProofError) return fail(401, "Please sign with your wallet again.");
    throw e;
  }
  const contact = b.contact ? (b.contact.startsWith("@") ? b.contact : `@${b.contact}`) : null;
  const r = await registerLoss(hack.id, b.wallet, { lossUsd: b.lossUsd === null ? null : Math.round(b.lossUsd * 100) / 100, contact });
  return json({ ok: true, updated: r.updated, summary: r.summary });
}
