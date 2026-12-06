import { beforeEach, describe, expect, it, vi } from "vitest";

const base = {
  hackId: "drift",
  owner: "11111111111111111111111111111111",
  asset: "11111111111111111111111111111111",
  verifiedLossUsd: 1000,
  bidUsdcBaseUnits: "10000000",
  passportHash: null,
  status: "open" as const,
  pendingUntil: null,
  saleSignature: null,
  mintSignature: null,
  createdAt: new Date().toISOString(),
  demo: true,
};

describe("claim store", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.spyOn(process, "cwd").mockReturnValue("/tmp/owed-store-" + Math.random().toString(36).slice(2));
  });

  it("20 parallel sell requests reserve the claim exactly once", async () => {
    const s = await import("./store");
    await s.putClaim({ ...base, id: "OWED-0001" });
    const until = Date.now() + 90_000;
    const results = await Promise.all(Array.from({ length: 20 }, () => s.reserveForSale("OWED-0001", until)));
    expect(results.filter((r) => typeof r === "object").length).toBe(1);
    expect(results.filter((r) => r === "busy").length).toBe(19);
  });

  it("an expired reservation can be retaken; a sold claim never can", async () => {
    const s = await import("./store");
    await s.putClaim({ ...base, id: "OWED-0002" });
    expect(typeof (await s.reserveForSale("OWED-0002", 1000, 0))).toBe("object"); // reserved until t=1000
    expect(typeof (await s.reserveForSale("OWED-0002", 5000, 2000))).toBe("object"); // expired → retaken
    await s.markSold("OWED-0002", "sig");
    expect(await s.reserveForSale("OWED-0002", 9e15, 0)).toBe("sold");
    expect(await s.reserveForSale("OWED-9999", 1)).toBe("not_found");
  });

  it("rejects duplicate ids and malformed records", async () => {
    const s = await import("./store");
    await s.putClaim({ ...base, id: "OWED-0003" });
    await expect(s.putClaim({ ...base, id: "OWED-0003" })).rejects.toThrow(/exists/);
    await expect(s.putClaim({ ...base, id: "../../etc" } as never)).rejects.toThrow();
    await expect(s.putClaim({ ...base, id: "OWED-0004", bidUsdcBaseUnits: "-5" })).rejects.toThrow();
  });
});

describe("claim ids", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.spyOn(process, "cwd").mockReturnValue("/tmp/owed-ids-" + Math.random().toString(36).slice(2));
  });
  it("30 parallel allocations give 30 unique ids", async () => {
    const s = await import("./store");
    const ids = await Promise.all(Array.from({ length: 30 }, () => s.nextClaimId()));
    expect(new Set(ids).size).toBe(30);
  });
});
