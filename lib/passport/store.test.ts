import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

describe("one passport per (incident, wallet)", () => {
  beforeAll(() => {
    process.env.OWED_DATA_DIR = path.relative(process.cwd(), mkdtempSync(path.join(tmpdir(), "owed-pp-")));
  });
  it("20 parallel creations for the same wallet → exactly one winner", async () => {
    const { passportIndex, claimantKey } = await import("./store");
    const key = claimantKey("drift", "D81bhHKLM4CAW1hMT581VGcRK6VB1dCLRBxz7wZPX8Fx");
    const ids = Array.from({ length: 20 }, (_, i) => `PP-${i.toString(16).padStart(16, "0")}`);
    const winners = await Promise.all(ids.map((id) => passportIndex.putIfAbsent(key, id)));
    expect(new Set(winners).size).toBe(1);
    expect(await passportIndex.get(key)).toBe(winners[0]);
  });
});
