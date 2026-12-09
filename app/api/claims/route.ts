import type { NextRequest } from "next/server";
import { z } from "zod";
import { ClaimError, createClaim } from "@/lib/claims/create";
import { isDemoVictim } from "@/lib/claims/demo";
import { claimsSupported, getHack } from "@/lib/hacks";
import { clientIp, rateLimit } from "@/lib/http/rateLimit";
import { withinDailyCap } from "@/lib/http/dailyCap";
import { BASE58, fail, json, readJson } from "@/lib/http/respond";
import { PassportError } from "@/lib/passport/build";
import { PassportBusyError } from "@/lib/passport/create";
import { explorerTx } from "@/lib/solana/config";
import { ProofError, verifyWalletProof } from "@/lib/solana/walletProof";

const Body = z
  .object({
    hackId: z.string().regex(/^[a-z0-9-]{1,40}$/),
    wallet: z.string().min(32).max(44).regex(BASE58),
    message: z.string().max(300),
    signature: z.string().min(64).max(90).regex(BASE58),
    demoVictim: z.string().min(32).max(44).regex(BASE58).optional(),
  })
  .strict();

/**
 * POST /api/claims  { hackId, wallet, message, signature, demoVictim? }
 * Owner-only (signed wallet proof, action "create-claim"). Builds/reuses the Claim Passport, sizes the claim
 * (double-sell guard), prices it with Owed's default model and mints the claim token to `wallet` on devnet.
 * The request carries NO amounts. `demoVictim` must be one of the published demo wallets; the claim is labelled DEMO.
 */
export async function POST(req: NextRequest) {
  if (!(await rateLimit(`claim:ip:${clientIp(req)}`, 4, 60_000))) return fail(429, "Too many requests. Try again in a minute.");
  let b: z.infer<typeof Body>;
  try {
    b = Body.parse(await readJson(req));
  } catch {
    return fail(400, "Send { hackId, wallet, message, signature } as JSON.");
  }
  const hack = getHack(b.hackId);
  if (!hack) return fail(404, "Unknown incident.");
  if (!claimsSupported(hack)) return fail(422, "Owed can't verify losses for this incident yet.");
  if (b.demoVictim && !isDemoVictim(hack.id, b.demoVictim)) return fail(400, "That isn't one of the published demo wallets.");
  if (!(await rateLimit(`claim:wallet:${b.wallet}`, 3, 60_000))) return fail(429, "Too many requests. Try again in a minute.");
  try {
    await verifyWalletProof({ action: "create-claim", claimId: "new", wallet: b.wallet, message: b.message, signature: b.signature });
  } catch (e) {
    if (e instanceof ProofError) return fail(401, "Please sign the request with your wallet again.");
    throw e;
  }
  // Global daily budget (minting costs the treasury devnet SOL); checked after the proof so junk can't burn it.
  if (!(await withinDailyCap(b.demoVictim ? "demoClaims" : "realClaims"))) {
    return fail(429, "Owed has reached today's limit for new claims on devnet. Please try again tomorrow (UTC).");
  }
  try {
    const r = await createClaim({ hack, owner: b.wallet, lossWallet: b.demoVictim ?? b.wallet, demo: Boolean(b.demoVictim) });
    return json({
      existing: r.existing,
      heldNote: r.heldNote,
      claim: { ...r.claim, bidUsd: Number(r.claim.bidUsdcBaseUnits) / 1e6, mintExplorer: r.claim.mintSignature ? explorerTx(r.claim.mintSignature) : null },
      passport: r.passport,
      notFinancialAdvice: true,
    });
  } catch (e) {
    if (e instanceof ClaimError) return fail(e.status, e.message);
    if (e instanceof PassportError) return fail(422, e.message);
    if (e instanceof PassportBusyError) return fail(409, "Your passport is being created. Try again in a few seconds.");
    console.error("[claims]", e instanceof Error ? e.message : e);
    return fail(502, "Couldn't create the claim right now. Please try again.");
  }
}
