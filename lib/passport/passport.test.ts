import { describe, expect, it } from "vitest";
import { canonicalize, passportHash } from "./canonical";
import { buildPassport, PassportError } from "./build";
import type { LossReport } from "../loss/types";

const report: LossReport = {
  hackId: "drift",
  wallet: "D81bhHKLM4CAW1hMT581VGcRK6VB1dCLRBxz7wZPX8Fx",
  method: "protocol_snapshot",
  evidenceTier: "protocol_verified",
  assets: [{ symbol: "USDT (verified loss, paid as DFX)", mint: "claim:DFX", amount: "14.318382", priceUsdAtHack: "0.999708488247427", priceTime: "2026-04-01T16:00:00.000Z", priceSource: "CoinGecko", valueUsd: "14.31" }],
  totalUsd: "14.31",
  sourceTxs: [{ signature: "4bgR7WGp", network: "solana", explorer: "x", note: "y" }],
  warnings: [],
  computedAt: "2026-12-06T00:00:00Z",
};

describe("canonical JSON", () => {
  it("sorts keys at every level regardless of insertion order", () => {
    expect(canonicalize({ b: "1", a: { d: "2", c: "3" } })).toBe('{"a":{"c":"3","d":"2"},"b":"1"}');
    expect(canonicalize({ a: { c: "3", d: "2" }, b: "1" })).toBe(canonicalize({ b: "1", a: { d: "2", c: "3" } }));
  });
  it("normalises unicode so visually identical text hashes the same", () => {
    expect(canonicalize({ n: "é" })).toBe(canonicalize({ n: "é" }));
  });
  it("refuses numbers and undefined (no formatting ambiguity)", () => {
    expect(() => canonicalize({ x: 0.1 })).toThrow(/numbers are not allowed/);
    expect(() => canonicalize({ x: undefined })).toThrow(/undefined/);
  });
});

describe("Claim Passport hash", () => {
  it("same input → same hash, every time", async () => {
    const a = await buildPassport(report, "2026-12-06T03:00:00.000Z");
    const b = await buildPassport(structuredClone(report), "2026-12-06T03:00:00.000Z");
    expect(a.hash).toBe(b.hash);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.id).toBe(`PP-${a.hash.slice(0, 16)}`);
  });
  it("any one-character change → different hash (tamper evidence)", async () => {
    const a = await buildPassport(report, "2026-12-06T03:00:00.000Z");
    const tampered = structuredClone(a.body);
    tampered.total_usd = "14.32";
    expect(await passportHash(tampered)).not.toBe(a.hash);
    const t2 = structuredClone(a.body);
    t2.claimant_wallet = t2.claimant_wallet.replace("D", "E");
    expect(await passportHash(t2)).not.toBe(a.hash);
  });
  it("matches an independent SHA-256 of the canonical text", async () => {
    const { createHash } = await import("node:crypto");
    const a = await buildPassport(report, "2026-12-06T03:00:00.000Z");
    expect(createHash("sha256").update(canonicalize(a.body)).digest("hex")).toBe(a.hash);
  });
  it("refuses a passport with no priced loss or no evidence", async () => {
    await expect(buildPassport({ ...report, totalUsd: null })).rejects.toThrow(PassportError);
    await expect(buildPassport({ ...report, totalUsd: "0.00" })).rejects.toThrow(PassportError);
    await expect(buildPassport({ ...report, sourceTxs: [] })).rejects.toThrow(PassportError);
  });
});
