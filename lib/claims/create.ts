/**
 * Passport → Owed claim token with a locked bid. Server-side only; every amount is computed here.
 *
 *   loss        = Claim Passport (chain + CoinGecko, see lib/passport/create.ts)
 *   claim size  = min(loss, recovery tokens the loss wallet STILL holds × $/token)   — double-sell guard
 *   bid         = computeBid with Owed's DEFAULT assumptions (client overrides never reach here)
 *   one claim per passport (real) · one demo claim per (incident, wallet) (demo)
 *
 * Demo claims: a judge has no hacked wallet, so a demo uses a PUBLIC victim wallet's real, verified loss,
 * minted to the judge's devnet wallet and labelled DEMO everywhere. Payout is devnet test USDC.
 */
import { transferSol } from "@metaplex-foundation/mpl-toolbox";
import { publicKey, sol } from "@metaplex-foundation/umi";
import { z } from "zod";
import { claimsSupported } from "../hacks";
import type { Hack } from "../hacks/schema";
import { recoveryTokenBalance, sellableClaimUsd } from "../loss/holdings";
import { getOrCreatePassport } from "../passport/create";
import type { PassportRecord } from "../passport/types";
import { DEFAULT_ASSUMPTIONS } from "../pricing/bid";
import { getOutlook, quote } from "../pricing/outlook";
import { mintClaimToken } from "../solana/claimToken";
import { LIMITS, USDC_DECIMALS, treasuryUmi } from "../solana/config";
import { jsonFileStore } from "../storage/jsonFile";
import { getClaim, nextClaimId, putClaim, type Claim } from "./store";

export class ClaimError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** key → claim id. Reserved BEFORE minting so two parallel requests can't mint two claims. */
export const claimIndex = jsonFileStore<string>("claim-index", (v) => z.string().regex(/^OWED-\d{4,}$/).parse(v));
export const claimKey = (o: { demo: boolean; hackId: string; owner: string; passportId: string }) =>
  // Demo: one claim per (wallet, demo victim passport) — each published victim can be tried once per wallet.
  o.demo ? `demo:${o.owner}:${o.passportId}` : `real:${o.passportId}`;

const MIN_FEE_SOL = 0.01; // the claimant pays the sale fee + USDC account rent
const TOP_UP_SOL = 0.02;

export interface CreatedClaim {
  claim: Claim;
  passport: PassportRecord;
  existing: boolean;
  heldNote: string | null;
}

export async function createClaim(input: { hack: Hack; owner: string; lossWallet: string; demo: boolean }): Promise<CreatedClaim> {
  const { hack, owner, lossWallet, demo } = input;
  if (!claimsSupported(hack)) throw new ClaimError("Owed can't verify losses for this incident yet.", 422);
  if (!demo && lossWallet !== owner) throw new ClaimError("A real claim must be for your own wallet.", 400);

  const { passport } = await getOrCreatePassport(hack.id, lossWallet);
  if (passport.body.hack_id !== hack.id || passport.body.claimant_wallet !== lossWallet) throw new ClaimError("Passport mismatch.", 500);

  const key = claimKey({ demo, hackId: hack.id, owner, passportId: passport.id });
  const already = await claimIndex.get(key);
  if (already) {
    const c = await getClaim(already);
    if (c && c.passportId === passport.id) return { claim: c, passport, existing: true, heldNote: null };
    if (c) throw new ClaimError("Claim mismatch. Please try again.", 500); // never hand back a claim for a different loss
    throw new ClaimError("Your claim is being created. Try again in a few seconds.", 409);
  }

  // ---- claim size + bid (server only, Owed's default assumptions) ----
  const loss = Number(passport.body.total_usd);
  let claimUsd = loss;
  let heldNote: string | null = null;
  if (hack.recovery_token) {
    const held = await recoveryTokenBalance(hack, lossWallet);
    claimUsd = Math.floor(sellableClaimUsd(loss, held, hack.recovery_token.claim_usd_per_token.value) * 100) / 100;
    if (claimUsd < loss) heldNote = `Capped to the ${hack.recovery_token.symbol} still held — tokens already sold or redeemed can't be sold again.`;
  }
  if (!(claimUsd > 0)) throw new ClaimError(`No sellable claim left: the ${hack.recovery_token?.symbol ?? "recovery"} tokens for this loss were sold or redeemed.`, 422);

  const outlook = await getOutlook(hack.id)!;
  const q = quote(outlook, claimUsd, LIMITS.maxBidUsdc, DEFAULT_ASSUMPTIONS);
  const bidBase = BigInt(Math.floor(q.owed.bidUsd * 100)) * 10n ** BigInt(USDC_DECIMALS - 2); // cents → 6-decimal base units, exact
  if (bidBase <= 0n) throw new ClaimError("Owed has no offer for this claim right now (expected recovery is too low).", 422);

  // ---- reserve, then mint ----
  const id = await nextClaimId();
  const winner = await claimIndex.putIfAbsent(key, id);
  if (winner !== id) {
    const c = await getClaim(winner);
    if (c && c.passportId === passport.id) return { claim: c, passport, existing: true, heldNote: null };
    if (c) throw new ClaimError("Claim mismatch. Please try again.", 500); // never hand back a claim for a different loss
    throw new ClaimError("Your claim is being created. Try again in a few seconds.", 409);
  }

  const minted = await mintClaimToken({ claimId: id, owner, hackId: hack.id, verifiedLossUsd: claimUsd, passportHash: passport.hash });
  const claim: Claim = {
    listing: null,
    buyer: null,
    buySignature: null,
    id,
    hackId: hack.id,
    owner,
    asset: minted.asset,
    verifiedLossUsd: claimUsd,
    bidUsdcBaseUnits: bidBase.toString(),
    passportHash: passport.hash,
    status: "open",
    pendingUntil: null,
    saleSignature: null,
    mintSignature: minted.signature,
    createdAt: new Date().toISOString(),
    demo,
    passportId: passport.id,
    lossWallet,
    bid: {
      fairRate: q.owed.fairRate,
      bidRate: q.owed.bidRate,
      limitedBy: q.owed.limitedBy,
      marketRate: outlook.recoveryToken?.marketRate ?? null,
      expectedRate: q.owed.expectedRate,
      assumptions: "owed_default",
      at: outlook.generatedAt,
    },
  };
  await putClaim(claim);
  await topUpFees(owner);
  return { claim: (await getClaim(id))!, passport, existing: false, heldNote };
}

/** Devnet only: a fresh wallet has no SOL to pay the sale fee. One small top-up per claim, from the treasury. */
async function topUpFees(owner: string) {
  try {
    const umi = treasuryUmi();
    const bal = await umi.rpc.getBalance(publicKey(owner));
    if (bal.basisPoints < sol(MIN_FEE_SOL).basisPoints) await transferSol(umi, { destination: publicKey(owner), amount: sol(TOP_UP_SOL) }).sendAndConfirm(umi);
  } catch (e) {
    console.error("[claims] fee top-up failed", (e as Error).message); // the sale will say so if fees are missing
  }
}

/** Re-check at sale time: the recovery tokens behind a claim must still be held (they could be sold after minting). */
export async function stillSellable(claim: Claim, hack: Hack): Promise<boolean> {
  if (!hack.recovery_token || !claim.lossWallet) return true;
  const held = await recoveryTokenBalance(hack, claim.lossWallet);
  return sellableClaimUsd(claim.verifiedLossUsd, held, hack.recovery_token.claim_usd_per_token.value) + 0.005 >= claim.verifiedLossUsd;
}
