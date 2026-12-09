import { describe, expect, it } from "vitest";
import { DAILY, utcDay, withinDailyCap } from "./dailyCap";

describe("global daily caps (treasury drain guard)", () => {
  it("allows up to the cap per UTC day, then refuses, and resets the next day", async () => {
    const day1 = Date.UTC(2031, 0, 1, 12);
    let ok = 0;
    for (let i = 0; i < DAILY.instantSales + 5; i++) if (await withinDailyCap("instantSales", day1)) ok++;
    expect(ok).toBe(DAILY.instantSales);
    expect(await withinDailyCap("instantSales", Date.UTC(2031, 0, 2, 1))).toBe(true);
    expect(utcDay(day1)).toBe("2031-01-01");
  });
});
