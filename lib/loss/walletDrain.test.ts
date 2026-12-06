import { describe, expect, it } from "vitest";
import type { ParsedTx, TokenBal } from "./rpcRead";
import { NATIVE_SOL, extractDrainTransfers, priceTransfers, type Pricer } from "./walletDrain";

const VICTIM = "Vict1m1111111111111111111111111111111111111";
const ATTACKER = "Attack3r11111111111111111111111111111111111";
const FRIEND = "Fr1end1111111111111111111111111111111111111";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const atk = new Set([ATTACKER]);
const bal = (accountIndex: number, owner: string, amount: string): TokenBal => ({ accountIndex, mint: USDC, owner, uiTokenAmount: { amount, decimals: 6 } });

function tx(o: Partial<NonNullable<ParsedTx["meta"]>> & { keys?: string[] } = {}): ParsedTx {
  const keys = o.keys ?? [VICTIM, ATTACKER, FRIEND];
  return {
    blockTime: 1_775_059_200,
    meta: { err: null, fee: 5000, logMessages: [], preBalances: [10_000_000_000, 0, 0], postBalances: [10_000_000_000 - 5000, 0, 0], preTokenBalances: [], postTokenBalances: [], ...o },
    transaction: { signatures: ["s"], message: { accountKeys: keys.map((pubkey, i) => ({ pubkey, signer: i === 0 })) } },
  };
}

describe("wallet-drain extraction", () => {
  it("counts SOL sent to the attacker, excluding the fee", () => {
    const t = tx({ preBalances: [10_000_000_000, 0, 0], postBalances: [7_999_995_000, 2_000_000_000, 0] });
    expect(extractDrainTransfers(t, "s", VICTIM, atk)).toEqual([{ signature: "s", blockTime: 1_775_059_200, mint: NATIVE_SOL, raw: 2_000_000_000n, decimals: 9, to: ATTACKER }]);
  });
  it("ignores SOL sent to anyone who isn't a published attacker", () => {
    const t = tx({ preBalances: [10_000_000_000, 0, 0], postBalances: [7_999_995_000, 0, 2_000_000_000] });
    expect(extractDrainTransfers(t, "s", VICTIM, atk)).toEqual([]);
  });
  it("counts token drains as min(victim decrease, attacker increase)", () => {
    const t = tx({ preTokenBalances: [bal(3, VICTIM, "500000000")], postTokenBalances: [bal(3, VICTIM, "0"), bal(4, ATTACKER, "300000000"), bal(5, FRIEND, "200000000")] });
    const r = extractDrainTransfers(t, "s", VICTIM, atk);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ mint: USDC, raw: 300_000_000n, to: ATTACKER });
  });
  it("ignores incoming funds, failed txs and the victim's own fees", () => {
    expect(extractDrainTransfers(tx({ preTokenBalances: [bal(3, VICTIM, "0")], postTokenBalances: [bal(3, VICTIM, "9")] }), "s", VICTIM, atk)).toEqual([]);
    expect(extractDrainTransfers(tx({ err: { x: 1 }, postBalances: [0, 10_000_000_000, 0] }), "s", VICTIM, atk)).toEqual([]);
    expect(extractDrainTransfers(tx(), "s", VICTIM, atk)).toEqual([]);
  });
});

describe("pricing drained assets", () => {
  const pricer: Pricer = async (mint) => (mint === NATIVE_SOL ? { price: "83.24428", time: "2026-04-01T16:00:00Z", source: "test" } : null);
  it("prices at the transfer time and never invents a price", async () => {
    const r = await priceTransfers(
      [
        { signature: "a", blockTime: 1, mint: NATIVE_SOL, raw: 2_000_000_000n, decimals: 9, to: ATTACKER },
        { signature: "b", blockTime: 1, mint: "Unkn0wn1111111111111111111111111111111111111", raw: 5n, decimals: 0, to: ATTACKER },
      ],
      pricer,
    );
    expect(r.total).toBe("166.49"); // 2 × 83.24428 = 166.48856 → 166.49
    expect(r.assets[1].valueUsd).toBeNull();
    expect(r.warnings[0]).toMatch(/not guessed/);
  });
});
