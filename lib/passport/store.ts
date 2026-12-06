import { z } from "zod";
import { jsonFileStore } from "../storage/jsonFile";
import type { PassportRecord } from "./types";

const dec = z.string().regex(/^-?\d+(\.\d+)?$/);
const Record_ = z.object({
  id: z.string().regex(/^PP-[0-9a-f]{16}$/),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  body: z.object({
    version: z.literal("owed.passport.v1"),
    hack_id: z.string(),
    claimant_wallet: z.string(),
    method: z.enum(["protocol_snapshot", "wallet_drain"]),
    evidence_tier: z.enum(["protocol_verified", "onchain_traced"]),
    assets: z.array(z.object({ symbol: z.string(), mint: z.string(), amount: dec, price_usd_at_hack: dec.nullable(), price_time: z.string().nullable(), price_source: z.string(), value_usd: dec.nullable() })),
    total_usd: dec,
    source_txs: z.array(z.object({ network: z.string(), signature: z.string() })),
    warnings: z.array(z.string()),
    created_at: z.string(),
  }),
  pq: z.object({ scheme: z.enum(["falcon-512", "ml-dsa-44"]), signature: z.string(), publicKeyId: z.string() }).nullable(),
  anchor: z.object({ network: z.literal("devnet"), memo: z.string(), signature: z.string() }).nullable(),
});

export const passports = jsonFileStore<PassportRecord>("passports", (v) => Record_.parse(v) as PassportRecord);

/**
 * One passport per (incident, claimant wallet). Without this, the same loss could be passported
 * (and later sold) many times — each request has a new created_at → new hash → new id.
 * Value = the passport id that won. putIfAbsent is serialised, so parallel requests get one winner.
 */
export const passportIndex = jsonFileStore<string>("passport-index", (v) => z.string().regex(/^PP-[0-9a-f]{16}$/).parse(v));
export const claimantKey = (hackId: string, wallet: string) => `${hackId}:${wallet}`;
