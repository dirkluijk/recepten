import { describe, expect, it } from "vitest";
import {
  formatAmount,
  formatNumber,
  formatServings,
  scaleAmount,
  servingsFactor,
} from "./amount.ts";

describe("formatNumber", () => {
  it.each([
    [1, "1"],
    [0.25, "¼"],
    [0.5, "½"],
    [1.5, "1½"],
    [2.75, "2¾"],
    [1 / 3, "⅓"],
    [2 / 3, "⅔"],
    [1.2, "1,2"],
    [2.92, "3"],
    [3.06, "3"],
    [12.4, "12"],
    [123, "125"],
    [1002, "1000"],
  ])("formats %s as %s", (value, expected) => {
    expect(formatNumber(value)).toBe(expected);
  });
});

describe("formatAmount", () => {
  it("formats a single amount and a range", () => {
    expect(formatAmount({ min: 200, max: null })).toBe("200");
    expect(formatAmount({ min: 2, max: 4 })).toBe("2-4");
  });

  it("collapses a range whose ends round to the same value", () => {
    expect(formatAmount({ min: 100, max: 101 })).toBe("100");
  });
});

describe("servingsFactor", () => {
  it("is 1 without a target or without servings", () => {
    expect(servingsFactor({ min: 2, max: null }, null)).toBe(1);
    expect(servingsFactor(null, 4)).toBe(1);
  });

  it("scales from a single number", () => {
    expect(servingsFactor({ min: 2, max: null }, 4)).toBe(2);
  });

  it("scales a range from its midpoint", () => {
    expect(servingsFactor({ min: 2, max: 4 }, 6)).toBe(2);
  });
});

describe("scaleAmount", () => {
  it("scales both ends of a range", () => {
    expect(scaleAmount({ min: 2, max: 4 }, 1.5)).toEqual({ min: 3, max: 6 });
  });

  it("keeps free text untouched", () => {
    expect(scaleAmount(null, 2)).toBeNull();
  });
});

describe("formatServings", () => {
  it("formats single and range servings", () => {
    expect(formatServings({ min: 1, max: null })).toBe("1 persoon");
    expect(formatServings({ min: 4, max: null })).toBe("4 personen");
    expect(formatServings({ min: 2, max: 3 })).toBe("2-3 personen");
  });
});
