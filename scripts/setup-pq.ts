/**
 * One-time: create Owed's Falcon-512 keypair for signing Claim Passports.
 * Secret → OWED_PQ_SECRET_KEY in .env.local (never printed). Public → OWED_PQ_PUBLIC_KEY (printed; it is public).
 * Safe to re-run: it keeps an existing key (rotating would orphan every signed passport).
 * Run: npm run setup:pq
 */
import { falcon512 } from "@noble/post-quantum/falcon.js";
import { loadEnv, setEnv, ENV_FILE } from "./env-file";
import { publicKeyId, toB64, fromB64 } from "../lib/passport/pq";

loadEnv();

async function main() {
  if (process.env.OWED_PQ_SECRET_KEY && process.env.OWED_PQ_PUBLIC_KEY) {
    console.log(`Falcon-512 key already set in ${ENV_FILE}. Key id: ${await publicKeyId(fromB64(process.env.OWED_PQ_PUBLIC_KEY))}`);
    return;
  }
  const { secretKey, publicKey } = falcon512.keygen();
  setEnv("OWED_PQ_SECRET_KEY", toB64(secretKey));
  setEnv("OWED_PQ_PUBLIC_KEY", toB64(publicKey));
  console.log(`Created a Falcon-512 keypair (secret saved to ${ENV_FILE}, not printed).`);
  console.log(`Public key id: ${await publicKeyId(publicKey)}  (${publicKey.length} bytes)`);
  console.log("Deploying? Copy OWED_PQ_SECRET_KEY and OWED_PQ_PUBLIC_KEY into the host's environment settings.");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
