/**
 * Proof that a request comes from the wallet owner: the wallet signs a short, single-use message
 * (Phantom/Backpack `signMessage`). Stops anyone from acting on a claim with just a public address.
 *
 *   message = "Owed: <action> <claimId>\nWallet: <wallet>\nTime: <unix ms>\nDevnet only."
 *   - action + claimId + wallet are bound into the text (can't reuse for another claim/action/wallet)
 *   - must be ≤ 2 minutes old and not from the future (> 30 s skew)
 *   - each message is accepted once (replay protection)
 */
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { publicKey } from "@metaplex-foundation/umi";
import { base58 } from "@metaplex-foundation/umi/serializers";

export type ProofAction = "sell" | "list" | "create-claim";
const MAX_AGE_MS = 120_000;
const MAX_SKEW_MS = 30_000;
const MAX_TRACKED = 50_000;

const eddsa = createUmi("http://127.0.0.1:8899").eddsa; // pure crypto, no network
const used = new Map<string, number>(); // signature -> expiry

export function proofMessage(action: ProofAction, claimId: string, wallet: string, timeMs: number): string {
  return `Owed: ${action} ${claimId}\nWallet: ${wallet}\nTime: ${timeMs}\nDevnet only.`;
}

export class ProofError extends Error {}

export function verifyWalletProof(
  p: { action: ProofAction; claimId: string; wallet: string; message: string; signature: string },
  now = Date.now(),
): void {
  const m = /^Owed: (sell|list|create-claim) (OWED-\d{4,}|new)\nWallet: ([1-9A-HJ-NP-Za-km-z]{32,44})\nTime: (\d{13})\nDevnet only\.$/.exec(p.message);
  if (!m) throw new ProofError("bad message format");
  const [, action, claimId, wallet, t] = m;
  if (action !== p.action || claimId !== p.claimId || wallet !== p.wallet) throw new ProofError("message is for a different action, claim or wallet");
  const time = Number(t);
  if (now - time > MAX_AGE_MS) throw new ProofError("message expired");
  if (time - now > MAX_SKEW_MS) throw new ProofError("message from the future");

  let sig: Uint8Array;
  try {
    sig = base58.serialize(p.signature);
  } catch {
    throw new ProofError("bad signature encoding");
  }
  if (sig.length !== 64) throw new ProofError("bad signature length");
  if (!eddsa.verify(new TextEncoder().encode(p.message), sig, publicKey(p.wallet))) throw new ProofError("signature does not match wallet");

  for (const [k, exp] of used) if (exp <= now) used.delete(k);
  if (used.has(p.signature)) throw new ProofError("message already used");
  if (used.size >= MAX_TRACKED) throw new ProofError("busy — try again shortly"); // fail closed, never grow unbounded
  used.set(p.signature, now + MAX_AGE_MS + MAX_SKEW_MS);
}
