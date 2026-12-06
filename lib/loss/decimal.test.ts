import { describe, expect, it } from "vitest";
import { add, fromRaw, mul, round, toDecimalString } from "./decimal";

describe("decimal", () => {
  it("multiplies exactly (no float error)", () => {
    expect(mul("0.1", "0.2")).toBe("0.02");
    expect(round(mul("14.318382", "0.999783"), 2)).toBe("14.32");
    expect(round(mul("1234567.891234", "83.24428"), 2)).toBe("102770715.22"); // = 102770715.21689… (checked with Python Decimal)
  });
  it("rounds half-up", () => {
    expect(round("1.005", 2)).toBe("1.01");
    expect(round("1.004", 2)).toBe("1.00");
    expect(round("-1.005", 2)).toBe("-1.01");
    expect(round("7", 2)).toBe("7.00");
  });
  it("adds across scales", () => expect(add("0.1", "2.25")).toBe("2.35"));
  it("converts raw token amounts", () => {
    expect(fromRaw("14318382", 6)).toBe("14.318382");
    expect(fromRaw(5n, 6)).toBe("0.000005");
  });
  it("converts JS numbers without exponents", () => {
    expect(toDecimalString(0.00000123)).toBe("0.00000123");
    expect(toDecimalString(83.24428)).toBe("83.24428");
    expect(() => toDecimalString(NaN)).toThrow();
    expect(() => toDecimalString("1e5")).toThrow();
  });
});
