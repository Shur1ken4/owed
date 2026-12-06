import type { LossReport } from "../loss/types";
import { passportHash } from "./canonical";
import type { PassportBody, PassportRecord } from "./types";

export class PassportError extends Error {}

/** Server-side only: LossReport (computed by us) → passport. Refuses a passport with no priced loss. */
export async function buildPassport(r: LossReport, createdAt = new Date().toISOString()): Promise<PassportRecord> {
  if (!r.totalUsd || Number(r.totalUsd) <= 0) throw new PassportError("No verified, priced loss for this wallet — nothing to put in a passport.");
  if (r.sourceTxs.length === 0) throw new PassportError("A passport needs at least one source transaction.");
  const body: PassportBody = {
    version: "owed.passport.v1",
    hack_id: r.hackId,
    claimant_wallet: r.wallet,
    method: r.method,
    evidence_tier: r.evidenceTier,
    assets: r.assets.map((a) => ({
      symbol: a.symbol,
      mint: a.mint,
      amount: a.amount,
      price_usd_at_hack: a.priceUsdAtHack,
      price_time: a.priceTime,
      price_source: a.priceSource,
      value_usd: a.valueUsd,
    })),
    total_usd: r.totalUsd,
    source_txs: r.sourceTxs.map((t) => ({ network: t.network, signature: t.signature })),
    warnings: r.warnings,
    created_at: createdAt,
  };
  const hash = await passportHash(body);
  return { id: `PP-${hash.slice(0, 16)}`, hash, body, pq: null, anchor: null };
}
