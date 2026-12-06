import { describe, expect, it } from "vitest";
import { rateLimit } from "./rateLimit";

describe("rateLimit", () => {
  it("allows up to the limit per window, then blocks, then resets", () => {
    const k = "t:" + Math.random();
    for (let i = 0; i < 5; i++) expect(rateLimit(k, 5, 1000, 0)).toBe(true);
    expect(rateLimit(k, 5, 1000, 10)).toBe(false);
    expect(rateLimit(k, 5, 1000, 1001)).toBe(true);
  });
});
