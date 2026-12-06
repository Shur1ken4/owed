import { describe, expect, it } from "vitest";
import { assertDevnet, isDevnetRpc, NotDevnetError } from "./devnetGuard";

describe("devnet guard", () => {
  it("accepts devnet RPCs", () => {
    expect(isDevnetRpc("https://api.devnet.solana.com")).toBe(true);
    expect(isDevnetRpc("https://devnet.helius-rpc.com/?api-key=x")).toBe(true);
    expect(isDevnetRpc("http://127.0.0.1:8899")).toBe(true);
  });

  it("rejects mainnet and unknown RPCs", () => {
    expect(isDevnetRpc("https://api.mainnet-beta.solana.com")).toBe(false);
    expect(isDevnetRpc("https://mainnet.helius-rpc.com")).toBe(false);
    expect(isDevnetRpc("https://some-rpc.example.com")).toBe(false);
    expect(isDevnetRpc(undefined)).toBe(false);
  });

  it("assertDevnet throws unless both cluster and RPC are devnet", () => {
    expect(() => assertDevnet("https://api.devnet.solana.com", "devnet")).not.toThrow();
    expect(() => assertDevnet("https://api.devnet.solana.com", "mainnet-beta")).toThrow(NotDevnetError);
    expect(() => assertDevnet("https://api.mainnet-beta.solana.com", "devnet")).toThrow(NotDevnetError);
  });
});
