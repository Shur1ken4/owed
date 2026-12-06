import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/drift-claim-tx.json";
import { parseClaimTx } from "./driftSnapshot";
import type { ParsedTx } from "./rpcRead";

// Real mainnet DFX claim tx 4bgR7WGp… (public chain data).
const SIG = "4bgR7WGpQrZUgvgjhCUDBuUGc6RV6xGCrQAcjm1gqFrVoZjoK3duFo35HG6qwEU51Dte7kgyatz6Q91zjPiSAVcH";
const VICTIM = "D81bhHKLM4CAW1hMT581VGcRK6VB1dCLRBxz7wZPX8Fx";
const DFX = "dfxQsZjikuu5DGXPgX7yEpRog74HT5cJgytT3i5iLtw";
const PROGRAM = "distAitdwx9mDm3SaPMtGZRjpXMPUenLhmPwoySV3Hp";
const tx = () => structuredClone(fixture) as unknown as ParsedTx;

describe("Drift claim parsing (real tx)", () => {
  it("reads the victim's verified claim", () => {
    expect(parseClaimTx(tx(), SIG, VICTIM, DFX, PROGRAM)?.claimedRaw).toBe(14318382n);
  });
  it("ignores it for any other wallet (you can't adopt someone else's loss)", () => {
    expect(parseClaimTx(tx(), SIG, "11111111111111111111111111111111", DFX, PROGRAM)).toBeNull();
  });
  it("rejects a tx where the victim did not sign", () => {
    const t = tx();
    t.transaction.message.accountKeys = t.transaction.message.accountKeys.map((k) => ({ ...k, signer: false }));
    expect(parseClaimTx(t, SIG, VICTIM, DFX, PROGRAM)).toBeNull();
  });
  it("rejects a tx without the official claim program (e.g. someone just sent DFX)", () => {
    const t = tx();
    t.transaction.message.accountKeys = t.transaction.message.accountKeys.filter((k) => k.pubkey !== PROGRAM);
    expect(parseClaimTx(t, SIG, VICTIM, DFX, PROGRAM)).toBeNull();
  });
  it("rejects failed txs, missing claim log, and other mints", () => {
    const failed = tx();
    failed.meta!.err = { InstructionError: [0, "Custom"] };
    expect(parseClaimTx(failed, SIG, VICTIM, DFX, PROGRAM)).toBeNull();
    const noLog = tx();
    noLog.meta!.logMessages = [];
    expect(parseClaimTx(noLog, SIG, VICTIM, DFX, PROGRAM)).toBeNull();
    expect(parseClaimTx(tx(), SIG, VICTIM, "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", PROGRAM)).toBeNull();
  });
});
