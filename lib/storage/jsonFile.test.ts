import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { jsonFileStore } from "./jsonFile";

process.env.OWED_DATA_DIR = path.relative(process.cwd(), mkdtempSync(path.join(tmpdir(), "owed-store-")));

describe("jsonFileStore", () => {
  const s = jsonFileStore<number>("nums", (v) => Number(v));
  it("treats 0 as a stored value (regression: faucet counter)", async () => {
    expect(await s.putIfAbsent("zero", 0)).toBe(0);
    expect(await s.putIfAbsent("zero", 5)).toBe(0); // not overwritten
    expect(await s.update("zero", (n) => n + 1)).toBe(1);
  });
  it("removes keys and refuses updates to missing keys", async () => {
    await s.putIfAbsent("gone", 3);
    await s.remove("gone");
    expect(await s.get("gone")).toBeUndefined();
    await expect(s.update("gone", (n) => n)).rejects.toThrow("not_found");
  });
  it("serialises parallel putIfAbsent (one winner)", async () => {
    const r = await Promise.all([1, 2, 3, 4].map((n) => s.putIfAbsent("race", n)));
    expect(new Set(r).size).toBe(1);
  });
});
