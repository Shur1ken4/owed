import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Attacker-controlled inputs (e.g. a wallet address typed into a form) must never be able to
// steer our paid API key to a different endpoint, add params, or hang the server.
const EVIL = [
  "../../coins/markets",
  "abc?x_cg_pro_api_key=leak",
  "abc#frag",
  "abc/../../simple/price",
  "abc%2F..%2Fsimple",
  "abc def",
  "",
  "a".repeat(500),
];

describe("CoinGecko client input hardening", () => {
  let calls: string[];
  beforeEach(() => {
    vi.resetModules();
    process.env.COINGECKO_API_KEY = "test-key-not-real";
    vi.spyOn(process, "cwd").mockReturnValue("/tmp/owed-cg-sec-" + Math.random().toString(36).slice(2));
    calls = [];
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(url);
      return new Response("{}", { status: 200 });
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete process.env.COINGECKO_API_KEY;
  });

  it("rejects path/query injection in every address/id argument without calling the network", async () => {
    const cg = await import("./coingecko");
    for (const bad of EVIL) {
      await expect(cg.tokenPools("solana", bad)).rejects.toThrow(/Invalid/);
      await expect(cg.tokenPools(bad, "dfxQsZjikuu5DGXPgX7yEpRog74HT5cJgytT3i5iLtw")).rejects.toThrow(/Invalid/);
      await expect(cg.walletBalances(bad, ["eth"])).rejects.toThrow(/Invalid/);
      await expect(cg.walletBalances("0xAa843eD65C1f061F111B5289169731351c5e57C1", [bad])).rejects.toThrow(/Invalid/);
      await expect(cg.marketChartRange(bad, 0, 1)).rejects.toThrow(/Invalid/);
      await expect(cg.simplePrice([bad])).rejects.toThrow(/Invalid/);
      await expect(cg.onchainTokenPrice("solana", [bad])).rejects.toThrow(/Invalid/);
    }
    expect(calls).toEqual([]);
  });

  it("accepts real Solana and EVM addresses and coin ids", async () => {
    const cg = await import("./coingecko");
    await cg.tokenPools("solana", "dfxQsZjikuu5DGXPgX7yEpRog74HT5cJgytT3i5iLtw");
    await cg.walletBalances("0xAa843eD65C1f061F111B5289169731351c5e57C1", ["eth", "arbitrum"]);
    await cg.simplePrice(["solana", "drift-protocol", "usd-coin"]);
    expect(calls.length).toBe(3);
    for (const u of calls) expect(u.startsWith("https://pro-api.coingecko.com/api/v3/")).toBe(true);
  });

  it("rejects mixing VM families in wallet balances (API would 400)", async () => {
    const cg = await import("./coingecko");
    await expect(cg.walletBalances("0xAa843eD65C1f061F111B5289169731351c5e57C1", ["eth", "solana"])).rejects.toThrow(/VM famil/);
  });

  it("caps the in-memory cache so unique requests can't exhaust memory", async () => {
    const cg = await import("./coingecko");
    for (let i = 0; i < cg.MEMORY_CACHE_MAX + 50; i++) await cg.cgGet(`/coins/c${i}/market_chart/range`);
    expect(cg.memoryCacheSize()).toBeLessThanOrEqual(cg.MEMORY_CACHE_MAX);
  });
});
