/**
 * Claim store. Local dev: .data/claims.json; hosted: Upstash Redis. All writes go through one lock
 * (cross-instance when hosted), so reserve() stays an atomic compare-and-set.
 *
 * Security: amounts here are the ONLY source of truth for the sale. Requests never carry amounts.
 */
import { z } from "zod";
import { getDoc, setDoc, withLock } from "../storage/kv";

/**
 * open    → owner holds the NFT; can sell to Owed (instant bid) or list it
 * pending → instant sale to Owed in progress (reserved, expires)
 * sold    → Owed bought it (NFT with treasury)
 * listing → owner is moving the NFT into Owed's escrow (expires if never sent)
 * listed  → NFT in Owed's escrow; anyone can buy it at the ask (Blink / board)
 * bought  → a buyer bought it; NFT with the buyer
 */
export const ClaimStatus = z.enum(["open", "pending", "sold", "listing", "listed", "bought"]);

export const Claim = z.object({
  id: z.string().regex(/^OWED-\d{4,}$/),
  hackId: z.string(),
  owner: z.string(), // claimant wallet (base58)
  asset: z.string(), // Metaplex Core asset address of the claim NFT
  verifiedLossUsd: z.number().nonnegative(),
  bidUsdcBaseUnits: z.string().regex(/^\d+$/), // integer, 6 decimals; string to keep bigint exact
  passportHash: z.string().nullable(),
  status: ClaimStatus,
  pendingUntil: z.number().nullable(),
  saleSignature: z.string().nullable(),
  mintSignature: z.string().nullable(),
  createdAt: z.string(),
  demo: z.boolean(), // true = devnet demo claim, labelled as such in the UI
  /** Passport that proves the loss (null for the old plumbing-test claims). */
  passportId: z.string().nullable().default(null),
  /** Wallet whose loss the passport proves. = owner for real claims; a public victim wallet for demo claims. */
  lossWallet: z.string().nullable().default(null),
  /** Bid inputs at mint time, for "How we priced this". */
  bid: z
    .object({ fairRate: z.number(), bidRate: z.number(), limitedBy: z.string(), marketRate: z.number().nullable(), expectedRate: z.number(), assumptions: z.string(), at: z.string() })
    .nullable()
    .default(null),
  /** P2P listing: ask in test-USDC base units (integer string). Amount is fixed at listing time, never taken from a buyer. */
  listing: z
    .object({ askUsdcBaseUnits: z.string().regex(/^\d+$/), listedAt: z.string(), escrowSignature: z.string().nullable() })
    .nullable()
    .default(null),
  buyer: z.string().nullable().default(null),
  buySignature: z.string().nullable().default(null),
});
export type Claim = z.infer<typeof Claim>;
export type ClaimInput = z.input<typeof Claim>;

const DOC = "claims";
const COUNTER_DOC = "counter";

/** Serialise all read-modify-write operations — across server instances when hosted (lib/storage/kv.ts). */
function locked<T>(fn: () => Promise<T>): Promise<T> {
  return withLock(DOC, fn);
}

async function readAll(): Promise<Record<string, Claim>> {
  const raw = (await getDoc<Record<string, unknown>>(DOC)) ?? {};
  const out: Record<string, Claim> = {};
  for (const [k, v] of Object.entries(raw)) out[k] = Claim.parse(v);
  return out;
}

async function writeAll(all: Record<string, Claim>) {
  await setDoc(DOC, all);
}

export function getClaim(id: string): Promise<Claim | undefined> {
  return locked(async () => (await readAll())[id]);
}

export function listClaims(): Promise<Claim[]> {
  return locked(async () => Object.values(await readAll()));
}

/** Allocates a claim id atomically (persistent counter) — two parallel mints never share an id. */
export function nextClaimId(): Promise<string> {
  return locked(async () => {
    const stored = await getDoc<{ last: number }>(COUNTER_DOC);
    let n = Number(stored?.last) || Object.keys(await readAll()).length; // migrate from older stores
    n += 1;
    await setDoc(COUNTER_DOC, { last: n });
    return `OWED-${String(n).padStart(4, "0")}`;
  });
}

export function putClaim(c: ClaimInput): Promise<void> {
  return locked(async () => {
    const all = await readAll();
    if (all[c.id]) throw new Error(`Claim ${c.id} already exists`);
    all[c.id] = Claim.parse(c);
    await writeAll(all);
  });
}

/**
 * Atomic compare-and-set: open (or an expired pending) → pending until `until`.
 * Returns the claim if reserved, or a reason string if not.
 */
export function reserveForSale(id: string, until: number, now = Date.now()): Promise<Claim | "not_found" | "sold" | "busy" | "listed"> {
  return locked(async () => {
    const all = await readAll();
    const c = all[id];
    if (!c) return "not_found";
    if (c.status === "sold" || c.status === "bought") return "sold";
    if (c.status === "listing" || c.status === "listed") return "listed"; // in escrow / being listed: not for the instant bid
    if (c.status === "pending" && (c.pendingUntil ?? 0) > now) return "busy";
    c.status = "pending";
    c.pendingUntil = until;
    await writeAll(all);
    return c;
  });
}

export function releaseReservation(id: string): Promise<void> {
  return locked(async () => {
    const all = await readAll();
    const c = all[id];
    if (c && c.status === "pending") {
      c.status = "open";
      c.pendingUntil = null;
      await writeAll(all);
    }
  });
}

/** Instant sale to Owed only. Refuses claims that are in escrow for a P2P listing or already bought. */
export function markSold(id: string, signature: string): Promise<void> {
  return locked(async () => {
    const all = await readAll();
    const c = all[id];
    if (!c) throw new Error("not_found");
    if (c.status === "listing" || c.status === "listed" || c.status === "bought") throw new Error(`refusing markSold: claim is ${c.status}`);
    c.status = "sold";
    c.pendingUntil = null;
    c.saleSignature = signature;
    await writeAll(all);
  });
}

/** Locked read-modify-write. `fn` returns the new claim, or a string reason to refuse (nothing is written). */
export function updateClaim<R extends string>(id: string, fn: (c: Claim) => Claim | R): Promise<Claim | R | "not_found"> {
  return locked(async () => {
    const all = await readAll();
    const c = all[id];
    if (!c) return "not_found";
    const next = fn(structuredClone(c));
    if (typeof next === "string") return next;
    all[id] = Claim.parse(next);
    await writeAll(all);
    return all[id];
  });
}
