import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("closestPoint", () => {
  it("picks the nearest timestamp", async () => {
    const { closestPoint } = await import("./coingecko");
    const pts: [number, number][] = [[1000, 1], [2000, 2], [3000, 3]];
    expect(closestPoint(pts, 2400)).toEqual([2000, 2]);
    expect(closestPoint(pts, 2600)).toEqual([3000, 3]);
    expect(closestPoint([], 5)).toBeUndefined();
  });
});

describe("cgGet", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.COINGECKO_API_KEY = "test-key-not-real";
    vi.spyOn(process, "cwd").mockReturnValue("/tmp/owed-cg-test-" + Math.random().toString(36).slice(2));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete process.env.COINGECKO_API_KEY;
  });

  it("uses the Pro base + header, retries on 429, then caches", async () => {
    const calls: { url: string; headers: Record<string, string> }[] = [];
    let n = 0;
    vi.stubGlobal("fetch", async (url: string, init: { headers: Record<string, string> }) => {
      calls.push({ url, headers: init.headers });
      n++;
      if (n === 1) return new Response("slow down", { status: 429, headers: { "retry-after": "0" } });
      return new Response(JSON.stringify({ solana: { usd: 123 } }), { status: 200 });
    });
    const cg = await import("./coingecko");
    const a = await cg.simplePrice(["solana"]);
    expect(a.data.solana.usd).toBe(123);
    expect(a.cached).toBe(false);
    expect(calls[0].url.startsWith("https://pro-api.coingecko.com/api/v3/simple/price?")).toBe(true);
    expect(calls[0].headers["x-cg-pro-api-key"]).toBe("test-key-not-real");
    expect(cg.stats.retries).toBe(1);
    const b = await cg.simplePrice(["solana"]);
    expect(b.cached).toBe(true);
    expect(calls.length).toBe(2);
  });

  it("refuses Analyst-only endpoints without a key, and never guesses", async () => {
    delete process.env.COINGECKO_API_KEY;
    const cg = await import("./coingecko");
    await expect(cg.walletBalances("0xAa843eD65C1f061F111B5289169731351c5e57C1", ["eth"])).rejects.toThrow(/Analyst key/);
  });
});

describe("cgGet never hangs a page", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.COINGECKO_API_KEY = "test-key-not-real";
    vi.spyOn(process, "cwd").mockReturnValue("/tmp/owed-cg-test-" + Math.random().toString(36).slice(2));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete process.env.COINGECKO_API_KEY;
  });

  it("gives up at once when Retry-After is longer than the call budget", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls++;
      return new Response("slow down", { status: 429, headers: { "retry-after": "60" } });
    });
    const cg = await import("./coingecko");
    const t0 = Date.now();
    await expect(cg.simplePrice(["solana"])).rejects.toThrow(/still rate-limited/);
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(calls).toBe(1);
  });

  it("serves the last good value, with its original timestamp, when the API fails after the cache expires", async () => {
    let fail = false;
    vi.stubGlobal("fetch", async () =>
      fail ? new Response("down", { status: 503, headers: { "retry-after": "60" } }) : new Response(JSON.stringify({ solana: { usd: 123 } }), { status: 200 }),
    );
    const cg = await import("./coingecko");
    const first = await cg.simplePrice(["solana"]);
    fail = true;
    const realNow = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(realNow + 60 * 60 * 1000); // an hour later: the live cache has expired
    const again = await cg.simplePrice(["solana"]);
    expect(again.data.solana.usd).toBe(123);
    expect(again.fetchedAt).toBe(first.fetchedAt); // the screen shows the old time, not "now"
    expect(cg.stats.staleServed).toBe(1);
  });
});
