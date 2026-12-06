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

describe("universal registry (not just Drift)", () => {
  it("has several incidents, including one with no recovery token and one without automatic loss proof", async () => {
    const { claimsSupported } = await import("./index");
    expect(HACKS.length).toBeGreaterThanOrEqual(3);
    expect(HACKS.some((h) => h.recovery_token === null && claimsSupported(h))).toBe(true);
    expect(HACKS.some((h) => !claimsSupported(h))).toBe(true);
    expect(new Set(HACKS.map((h) => h.id)).size).toBe(HACKS.length);
  });

  it("wallet_drain incidents publish verified Solana attacker addresses (else nothing can be traced)", () => {
    for (const h of HACKS.filter((x) => x.loss_mode === "wallet_drain")) {
      expect(h.attacker_wallets.some((w) => w.network === "solana" && w.verified)).toBe(true);
      expect(h.hack_window_end_utc).not.toBeNull();
    }
  });

  it("Slope: Solana Foundation's figures", () => {
    const s = getHack("slope-wallet")!;
    expect(s.date_utc.value).toBe("2022-08-02T22:37:00Z");
    expect(s.total_loss_usd.value).toBe(4_100_000);
  });
});
