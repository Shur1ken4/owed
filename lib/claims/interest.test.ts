import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  process.env.OWED_DATA_DIR = path.relative(process.cwd(), mkdtempSync(path.join(tmpdir(), "owed-interest-")));
});

describe("register your loss", () => {
  it("counts one entry per wallet per incident, updates instead of duplicating, keeps incidents apart", async () => {
    const { registerLoss, interestSummary } = await import("./interest");
    const a = await registerLoss("hylo", "WalletA1111111111111111111111111111", { lossUsd: 1200, contact: "@alice" });
    expect(a).toMatchObject({ updated: false, summary: { wallets: 1, reportedUsd: 1200 } });
    const again = await registerLoss("hylo", "WalletA1111111111111111111111111111", { lossUsd: 1500, contact: null });
    expect(again).toMatchObject({ updated: true, summary: { wallets: 1, reportedUsd: 1500 } });
    await registerLoss("hylo", "WalletB1111111111111111111111111111", { lossUsd: null, contact: null });
    expect(await interestSummary("hylo")).toEqual({ hackId: "hylo", wallets: 2, reportedUsd: 1500 });
    expect(await interestSummary("cetus")).toEqual({ hackId: "cetus", wallets: 0, reportedUsd: 0 });
  });
});
