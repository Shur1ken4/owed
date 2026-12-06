/**
 * Server-only: signs passport hashes with Owed's Falcon-512 secret key (OWED_PQ_SECRET_KEY, base64).
 * The key is created by `npm run setup:pq` and lives only in .env.local / the host's env settings.
 */
import { falcon512 } from "@noble/post-quantum/falcon.js";
import { fromB64, pqMessage, PQ_SCHEME, publicKeyId, toB64, verifyPassportSignature } from "./pq";

if (typeof window !== "undefined") throw new Error("pqServer must never run in the browser");

export class PqKeyMissingError extends Error {}

interface Keys {
  secretKey: Uint8Array;
  publicKeyB64: string;
  keyId: string;
}
let cached: Promise<Keys> | undefined;

async function loadKeys(): Promise<Keys> {
  const sk = process.env.OWED_PQ_SECRET_KEY;
  const pk = process.env.OWED_PQ_PUBLIC_KEY;
  if (!sk || !pk) throw new PqKeyMissingError("OWED_PQ_SECRET_KEY / OWED_PQ_PUBLIC_KEY not set. Run: npm run setup:pq");
  const secretKey = fromB64(sk);
  // Self-test: the configured public key must verify a signature made by the configured secret key.
  const probe = "0".repeat(64);
  const sig = toB64(falcon512.sign(pqMessage(probe), secretKey));
  if (!verifyPassportSignature(probe, sig, pk)) throw new Error("OWED_PQ_SECRET_KEY and OWED_PQ_PUBLIC_KEY do not match");
  return { secretKey, publicKeyB64: pk, keyId: await publicKeyId(fromB64(pk)) };
}

function keys(): Promise<Keys> {
  cached ??= loadKeys().catch((e) => {
    cached = undefined;
    throw e;
  });
  return cached;
}

export async function pqPublicKey(): Promise<{ scheme: typeof PQ_SCHEME; publicKey: string; keyId: string }> {
  const k = await keys();
  return { scheme: PQ_SCHEME, publicKey: k.publicKeyB64, keyId: k.keyId };
}

/** Falcon-512 signature (randomised — never pass extraEntropy:false) over "owed:passport:v1:<hash>". */
export async function signPassportHash(hash: string): Promise<{ scheme: typeof PQ_SCHEME; signature: string; publicKeyId: string }> {
  const k = await keys();
  const signature = toB64(falcon512.sign(pqMessage(hash), k.secretKey));
  return { scheme: PQ_SCHEME, signature, publicKeyId: k.keyId };
}
