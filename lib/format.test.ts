import { describe, expect, it } from "vitest";
import { ago, pct, shortAddr, tokenPrice, usd } from "./format";

describe("format", () => {
  it("formats money per DESIGN.md", () => {
    expect(usd(12400.7)).toBe("$12,401");
    expect(usd(14.31)).toBe("$14.31");
    expect(usd(0.01737)).toBe("$0.0174");
    expect(usd(295_426_725.97, { compact: true })).toBe("$295M");
    expect(usd(4_100_000, { compact: true })).toBe("$4.1M");
    expect(usd(null)).toBe("Unavailable");
    expect(usd(NaN)).toBe("Unavailable");
  });
  it("keeps token-price precision", () => {
    expect(tokenPrice(0.99985)).toBe("$0.99985");
    expect(tokenPrice(142.3712)).toBe("$142.37");
    expect(tokenPrice(null)).toBe("Unavailable");
  });
  it("signs percentages (never colour-only)", () => {
    expect(pct(4.21)).toBe("+4.2%");
    expect(pct(-16)).toBe("−16.0%");
    expect(pct(null)).toBe("Unavailable");
  });
  it("shortens addresses and times", () => {
    expect(shortAddr("dfxQsZjikuu5DGXPgX7yEpRog74HT5cJgytT3i5iLtw")).toBe("dfxQ…iLtw");
    expect(ago("2026-01-01T00:00:00Z", Date.parse("2026-01-04T00:00:00Z"))).toBe("3 days ago");
  });
});
