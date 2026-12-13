import { describe, expect, it } from "vitest";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { base58 } from "@metaplex-foundation/umi/serializers";
import { ProofError, proofMessage, verifyWalletProof } from "./walletProof";

const umi = createUmi("http://127.0.0.1:8899");
const owner = umi.eddsa.generateKeypair();
const other = umi.eddsa.generateKeypair();
const W = owner.publicKey.toString();
const sign = (kp: typeof owner, msg: string) => base58.deserialize(umi.eddsa.sign(new TextEncoder().encode(msg), kp))[0];

describe("wallet proof", () => {
  const now = 1_800_000_000_000;
  const msg = proofMessage("sell", "OWED-0002", W, now);

  it("accepts the owner's fresh signature once, then rejects the replay", async () => {
    const signature = sign(owner, msg);
    await expect(verifyWalletProof({ action: "sell", claimId: "OWED-0002", wallet: W, message: msg, signature }, now + 1000)).resolves.toBeUndefined();
    await expect(verifyWalletProof({ action: "sell", claimId: "OWED-0002", wallet: W, message: msg, signature }, now + 2000)).rejects.toThrow(/already used/);
  });

  const cases: [string, () => Parameters<typeof verifyWalletProof>[0], number?][] = [
    ["signed by someone else", () => ({ action: "sell", claimId: "OWED-0002", wallet: W, message: msg, signature: sign(other, msg) })],
    ["reused for another claim", () => ({ action: "sell", claimId: "OWED-0003", wallet: W, message: msg, signature: sign(owner, msg) })],
    ["reused for another action", () => ({ action: "list", claimId: "OWED-0002", wallet: W, message: msg, signature: sign(owner, msg) })],
    ["expired (3 min old)", () => ({ action: "sell", claimId: "OWED-0002", wallet: W, message: msg, signature: sign(owner, msg) }), now + 180_000],
    ["from the future", () => ({ action: "sell", claimId: "OWED-0002", wallet: W, message: msg, signature: sign(owner, msg) }), now - 60_000],
    ["tampered message text", () => ({ action: "sell", claimId: "OWED-0002", wallet: W, message: msg + " ", signature: sign(owner, msg) })],
    ["garbage signature", () => ({ action: "sell", claimId: "OWED-0002", wallet: W, message: msg, signature: "abc" })],
  ];
  for (const [name, mk, at] of cases) {
    it(`rejects: ${name}`, () => expect(verifyWalletProof(mk(), at ?? now + 1000)).rejects.toThrow(ProofError));
  }
});

describe("wallet proof: register your loss", () => {
  const now = 1_800_000_100_000;
  it("accepts a signed registration for one incident and rejects it for another", async () => {
    const msg = proofMessage("register", "hack:hylo", W, now);
    const signature = sign(owner, msg);
    await expect(verifyWalletProof({ action: "register", claimId: "hack:drift", wallet: W, message: msg, signature }, now + 1000)).rejects.toThrow(ProofError);
    await expect(verifyWalletProof({ action: "register", claimId: "hack:hylo", wallet: W, message: msg, signature }, now + 1000)).resolves.toBeUndefined();
  });
});
