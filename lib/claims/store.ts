/**
 * Claim store. Local dev: a JSON file (.data/claims.json) guarded by an in-process lock.
 * (Hosted: swap for Vercel KV with the same interface — reserve() must stay an atomic compare-and-set.)
 *
 * Security: amounts here are the ONLY source of truth for the sale. Requests never carry amounts.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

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

const FILE = () => path.join(process.cwd(), process.env.OWED_DATA_DIR || ".data", "claims.json");

let chain: Promise<unknown> = Promise.resolve();
/** Serialise all read-modify-write operations (no lost updates, no double reservation). */
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.catch(() => undefined);
  return run;
}

async function readAll(): Promise<Record<string, Claim>> {
  try {
    const raw = JSON.parse(await readFile(FILE(), "utf8")) as Record<string, unknown>;
    const out: Record<string, Claim> = {};
    for (const [k, v] of Object.entries(raw)) out[k] = Claim.parse(v);
    return out;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw e;
  }
}

async function writeAll(all: Record<string, Claim>) {
  await mkdir(path.dirname(FILE()), { recursive: true });
  const tmp = FILE() + "." + process.pid + ".tmp";
  await writeFile(tmp, JSON.stringify(all, null, 2));
  await rename(tmp, FILE()); // atomic replace
}

export function getClaim(id: string): Promise<Claim | undefined> {
  return locked(async () => (await readAll())[id]);
}

export function listClaims(): Promise<Claim[]> {
  return locked(async () => Object.values(await readAll()));
}

const COUNTER = () => path.join(path.dirname(FILE()), "counter.json");

/** Allocates a claim id atomically (persistent counter) — two parallel mints never share an id. */
export function nextClaimId(): Promise<string> {
  return locked(async () => {
    let n = 0;
    try {
      n = Number(JSON.parse(await readFile(COUNTER(), "utf8")).last) || 0;
    } catch {
      n = Object.keys(await readAll()).length; // migrate from older stores
    }
    n += 1;
    await mkdir(path.dirname(COUNTER()), { recursive: true });
    await writeFile(COUNTER(), JSON.stringify({ last: n }));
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
