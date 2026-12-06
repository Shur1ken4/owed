import { describe, expect, it, beforeAll } from "vitest";
import { falcon512 } from "@noble/post-quantum/falcon.js";
import { anchorMemo, fromB64, pqMessage, publicKeyId, toB64, verifyPassportSignature } from "./pq";
import { passportHash } from "./canonical";

const body = { version: "owed.passport.v1", total_usd: "6192.00", assets: [{ symbol: "USDC", amount: "6192" }] };

describe("post-quantum passport signature (Falcon-512)", () => {
  let pk: string, sk: Uint8Array, hash: string, sig: string;
  beforeAll(async () => {
    const kp = falcon512.keygen();
    pk = toB64(kp.publicKey);
    sk = kp.secretKey;
    hash = await passportHash(body);
    sig = toB64(falcon512.sign(pqMessage(hash), sk));
  });

  it("signs the same string that is anchored on Solana", () => {
    expect(new TextDecoder().decode(pqMessage(hash))).toBe(anchorMemo(hash));
    expect(anchorMemo(hash)).toMatch(/^owed:passport:v1:[0-9a-f]{64}$/);
  });

  it("verifies a genuine signature", () => {
    expect(verifyPassportSignature(hash, sig, pk)).toBe(true);
  });

  it("rejects a tampered passport body (hash changes)", async () => {
    const tampered = await passportHash({ ...body, total_usd: "61920.00" });
    expect(tampered).not.toBe(hash);
    expect(verifyPassportSignature(tampered, sig, pk)).toBe(false);
  });

  it("rejects a flipped signature bit, a wrong key and garbage input", () => {
    const s = fromB64(sig);
    s[s.length - 1] ^= 1;
    expect(verifyPassportSignature(hash, toB64(s), pk)).toBe(false);
    expect(verifyPassportSignature(hash, sig, toB64(falcon512.keygen().publicKey))).toBe(false);
    expect(verifyPassportSignature(hash, "not base64!", pk)).toBe(false);
    expect(verifyPassportSignature("abc", sig, pk)).toBe(false);
    expect(verifyPassportSignature(hash, sig, toB64(new Uint8Array(10)))).toBe(false);
  });

  it("is randomised (two signatures differ, both verify)", () => {
    const sig2 = toB64(falcon512.sign(pqMessage(hash), sk));
    expect(sig2).not.toBe(sig);
    expect(verifyPassportSignature(hash, sig2, pk)).toBe(true);
  });

  it("base64 round-trips and key ids are stable", async () => {
    const b = fromB64(pk);
    expect(toB64(b)).toBe(pk);
    expect(await publicKeyId(b)).toMatch(/^[0-9a-f]{16}$/);
    expect(await publicKeyId(b)).toBe(await publicKeyId(fromB64(pk)));
  });
});
