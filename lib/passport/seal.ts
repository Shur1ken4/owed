/**
 * "Sealing" a passport = adding what is not part of its hashed body:
 *   1. pq     — Falcon-512 signature over "owed:passport:v1:<hash>"
 *   2. anchor — the same string as an SPL Memo on Solana devnet (treasury-signed)
 * Idempotent: only fills what is missing. Failure is not fatal — the passport stays valid and
 * unsealed parts show as "pending"; `npm run passports:seal` retries.
 */
import { anchorPassportHash } from "../solana/anchor";
import { passportHash } from "./canonical";
import { signPassportHash } from "./pqServer";
import { passports } from "./store";
import type { PassportRecord } from "./types";

const inFlight = new Map<string, Promise<PassportRecord>>();

export function sealPassport(id: string): Promise<PassportRecord> {
  const running = inFlight.get(id);
  if (running) return running; // one seal per passport at a time (no double memo from parallel requests)
  const p = doSeal(id).finally(() => inFlight.delete(id));
  inFlight.set(id, p);
  return p;
}

async function doSeal(id: string): Promise<PassportRecord> {
  let rec = await passports.get(id);
  if (!rec) throw new Error("passport not found");
  // Never sign or anchor something whose stored hash doesn't match its body.
  if ((await passportHash(rec.body)) !== rec.hash || rec.id !== `PP-${rec.hash.slice(0, 16)}`) {
    throw new Error(`passport ${id} failed its integrity check — refusing to seal`);
  }
  if (!rec.pq) {
    const pq = await signPassportHash(rec.hash);
    rec = await passports.update(id, (r) => (r.pq ? r : { ...r, pq }));
  }
  if (!rec.anchor) {
    const anchor = await anchorPassportHash(rec.hash);
    rec = await passports.update(id, (r) => (r.anchor ? r : { ...r, anchor }));
  }
  return rec;
}

/** Seal, but never let a signing/anchoring problem break the caller's flow. */
export async function trySealPassport(rec: PassportRecord): Promise<PassportRecord> {
  if (rec.pq && rec.anchor) return rec;
  try {
    return await sealPassport(rec.id);
  } catch (e) {
    console.warn(`[passport] seal ${rec.id} incomplete:`, e instanceof Error ? e.message : e);
    return (await passports.get(rec.id)) ?? rec;
  }
}
