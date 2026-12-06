/** Owed's published verification info (served at /.well-known/owed-pq-key.json and used by /verify). Server-only. */
import { PASSPORT_PREFIX } from "./pq";
import { pqPublicKey } from "./pqServer";
import { MEMO_PROGRAM_ID } from "../solana/anchor";
import { treasuryUmi } from "../solana/config";

export interface OwedKeyInfo {
  scheme: "falcon-512";
  library: string;
  publicKey: string; // base64, 897 bytes
  keyId: string; // first 16 hex of sha256(publicKey)
  signedMessage: string;
  anchor: { network: "devnet"; memoProgram: string; signer: string };
}

export async function owedKeyInfo(): Promise<OwedKeyInfo> {
  const k = await pqPublicKey();
  return {
    scheme: k.scheme,
    library: "@noble/post-quantum falcon512 (Falcon round 3)",
    publicKey: k.publicKey,
    keyId: k.keyId,
    signedMessage: `UTF-8 bytes of "${PASSPORT_PREFIX}<sha256 hex of the canonical passport body>"`,
    anchor: { network: "devnet", memoProgram: MEMO_PROGRAM_ID, signer: treasuryUmi().identity.publicKey.toString() },
  };
}
