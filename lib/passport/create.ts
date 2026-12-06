/**
 * One passport per (incident, wallet whose loss it proves). The loss is computed HERE from chain + CoinGecko
 * data — callers pass no amounts. First passport wins; a parallel request gets the winner's.
 */
import { computeLossCached } from "../loss/cache";
import type { LossReport } from "../loss/types";
import { buildPassport } from "./build";
import { claimantKey, passportIndex, passports } from "./store";
import type { PassportRecord } from "./types";

export class PassportBusyError extends Error {}

export async function getOrCreatePassport(hackId: string, lossWallet: string): Promise<{ passport: PassportRecord; report?: LossReport; existing: boolean }> {
  const key = claimantKey(hackId, lossWallet);
  const existingId = await passportIndex.get(key);
  const existing = existingId ? await passports.get(existingId) : undefined;
  if (existing) return { passport: existing, existing: true };

  const report = await computeLossCached(hackId, lossWallet);
  const rec = await buildPassport(report); // throws PassportError if there is no priced loss
  const winner = await passportIndex.putIfAbsent(key, rec.id); // serialised: parallel requests get one winner
  if (winner !== rec.id) {
    const w = await passports.get(winner);
    if (w) return { passport: w, existing: true };
    if (winner !== rec.id) throw new PassportBusyError("passport being created");
  }
  const stored = await passports.putIfAbsent(rec.id, rec);
  return { passport: stored, report, existing: false };
}
