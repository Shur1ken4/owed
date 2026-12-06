/**
 * Post-quantum signature of a Claim Passport (Falcon-512, via @noble/post-quantum).
 * Browser-safe: /verify runs verifyPassportSignature() in the visitor's browser.
 *
 * What is signed: the UTF-8 bytes of "owed:passport:v1:<sha256 hex of the canonical body>" —
 * the exact same string that is written on Solana devnet as an SPL Memo. So one string ties
 * the passport body, the Falcon signature and the on-chain anchor together.
 *
 * Scope (be precise): the PASSPORT is post-quantum signed. The claim token itself is a normal
 * Solana asset with normal (ed25519) signatures.
 */
import { falcon512 } from "@noble/post-quantum/falcon.js";

export const PQ_SCHEME = "falcon-512" as const;
export const PASSPORT_PREFIX = "owed:passport:v1:";
export const FALCON512_PUBLIC_KEY_BYTES = 897;

export const anchorMemo = (hash: string) => `${PASSPORT_PREFIX}${hash}`;

export function pqMessage(hash: string): Uint8Array {
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error("passport hash must be 64 lowercase hex chars");
  return new TextEncoder().encode(anchorMemo(hash));
}

export function toB64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromB64(s: string): Uint8Array {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s) || s.length % 4 !== 0) throw new Error("not base64");
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Short, stable id of a public key: first 16 hex chars of SHA-256(public key bytes). */
export async function publicKeyId(publicKey: Uint8Array): Promise<string> {
  const d = await globalThis.crypto.subtle.digest("SHA-256", publicKey as BufferSource);
  return Array.from(new Uint8Array(d).subarray(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** True only if `signatureB64` is a valid Falcon-512 signature by `publicKeyB64` over this passport hash. Never throws. */
export function verifyPassportSignature(hash: string, signatureB64: string, publicKeyB64: string): boolean {
  try {
    const pk = fromB64(publicKeyB64);
    if (pk.length !== FALCON512_PUBLIC_KEY_BYTES) return false;
    return falcon512.verify(fromB64(signatureB64), pqMessage(hash), pk);
  } catch {
    return false;
  }
}
