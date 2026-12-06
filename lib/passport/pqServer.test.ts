import { afterEach, describe, expect, it, vi } from "vitest";
import { falcon512 } from "@noble/post-quantum/falcon.js";
import { toB64, verifyPassportSignature } from "./pq";

const hash = "ab".repeat(32);

async function load(env: Record<string, string | undefined>) {
  vi.resetModules();
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return import("./pqServer");
}

describe("server-side passport signing", () => {
  afterEach(() => {
    delete process.env.OWED_PQ_SECRET_KEY;
    delete process.env.OWED_PQ_PUBLIC_KEY;
  });

  it("signs with the configured key; the published key verifies it", async () => {
    const kp = falcon512.keygen();
    const m = await load({ OWED_PQ_SECRET_KEY: toB64(kp.secretKey), OWED_PQ_PUBLIC_KEY: toB64(kp.publicKey) });
    const s = await m.signPassportHash(hash);
    expect(s.scheme).toBe("falcon-512");
    expect(s.publicKeyId).toBe((await m.pqPublicKey()).keyId);
    expect(verifyPassportSignature(hash, s.signature, toB64(kp.publicKey))).toBe(true);
  });

  it("refuses to sign when the secret and public key don't match (misconfigured deploy)", async () => {
    const m = await load({ OWED_PQ_SECRET_KEY: toB64(falcon512.keygen().secretKey), OWED_PQ_PUBLIC_KEY: toB64(falcon512.keygen().publicKey) });
    await expect(m.signPassportHash(hash)).rejects.toThrow(/do not match/);
  });

  it("refuses to sign without keys (never signs with a made-up key)", async () => {
    const m = await load({ OWED_PQ_SECRET_KEY: undefined, OWED_PQ_PUBLIC_KEY: undefined });
    await expect(m.signPassportHash(hash)).rejects.toBeInstanceOf(m.PqKeyMissingError);
  });

  it("refuses a malformed hash", async () => {
    const kp = falcon512.keygen();
    const m = await load({ OWED_PQ_SECRET_KEY: toB64(kp.secretKey), OWED_PQ_PUBLIC_KEY: toB64(kp.publicKey) });
    await expect(m.signPassportHash("../../etc")).rejects.toThrow();
  });
});
