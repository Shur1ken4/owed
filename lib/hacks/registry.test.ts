import { describe, expect, it } from "vitest";
import { HACKS, getHack } from "./index";

describe("hack registry", () => {
  it("every hack validates and has sources on every attacker wallet", () => {
    expect(HACKS.length).toBeGreaterThan(0);
    for (const h of HACKS) for (const w of h.attacker_wallets) expect(w.source_url).toMatch(/^https:\/\//);
  });

  it("Drift: verified figures from Drift's own pages", () => {
    const d = getHack("drift")!;
    expect(d.total_loss_usd.value).toBe(295426725.97);
    expect(d.recovery_token?.mint).toBe("dfxQsZjikuu5DGXPgX7yEpRog74HT5cJgytT3i5iLtw");
    expect(d.recovery_token?.claim_usd_per_token.value).toBe(1);
  });
});
