import { describe, expect, it } from "vitest";
import { units } from "../test/render.tsx";
import {
  formatAmountInput,
  formatServingsInput,
  parseAmount,
  parseIngredientLine,
  parseServings,
} from "./parse.ts";

describe("parseAmount", () => {
  it.each([
    ["", null],
    ["  ", null],
    ["200", { min: 200, max: null }],
    ["1,5", { min: 1.5, max: null }],
    ["1.5", { min: 1.5, max: null }],
    ["½", { min: 0.5, max: null }],
    ["1½", { min: 1.5, max: null }],
    ["1 1/2", { min: 1.5, max: null }],
    ["3/4", { min: 0.75, max: null }],
    ["2-4", { min: 2, max: 4 }],
    ["2 - 4", { min: 2, max: 4 }],
    ["2–4", { min: 2, max: 4 }],
    ["2 tot 4", { min: 2, max: 4 }],
  ])("reads %j", (text, amount) => {
    expect(parseAmount(text)).toEqual(amount);
  });

  it.each(["veel", "4-2", "1/0", "-3"])("refuses %j", (text) => {
    expect(() => parseAmount(text)).toThrow();
  });
});

describe("formatAmountInput", () => {
  it("writes amounts the way you would type them", () => {
    expect(formatAmountInput(null)).toBe("");
    expect(formatAmountInput({ min: 0.5, max: null })).toBe("½");
    expect(formatAmountInput({ min: 1.25, max: null })).toBe("1¼");
    expect(formatAmountInput({ min: 2, max: 4 })).toBe("2-4");
    expect(formatAmountInput({ min: 0.4, max: null })).toBe("0,4");
  });
});

describe("servings", () => {
  it("reads a number or a range", () => {
    expect(parseServings("")).toBeNull();
    expect(parseServings("8")).toEqual({ min: 8, max: null });
    expect(parseServings("6-8")).toEqual({ min: 6, max: 8 });
    expect(() => parseServings("1,5")).toThrow();
    expect(() => parseServings("8-6")).toThrow();
  });

  it("writes them back", () => {
    expect(formatServingsInput(null)).toBe("");
    expect(formatServingsInput({ min: 2, max: 3 })).toBe("2-3");
  });
});

describe("parseIngredientLine", () => {
  it.each([
    [
      "2-4 el water, ijskoud",
      { amount: { min: 2, max: 4 }, unit: "el", name: "water", note: "ijskoud" },
    ],
    ["200 g kip", { amount: { min: 200, max: null }, unit: "g", name: "kip", note: null }],
    ["200g kip", { amount: { min: 200, max: null }, unit: "g", name: "kip", note: null }],
    ["4 uien", { amount: { min: 4, max: null }, unit: null, name: "uien", note: null }],
    [
      "2 tenen knoflook",
      { amount: { min: 2, max: null }, unit: "teen", name: "knoflook", note: null },
    ],
    [
      "3 zakjes zwarte thee",
      { amount: { min: 3, max: null }, unit: "zak", name: "zwarte thee", note: null },
    ],
    [
      "2 emmers water",
      { amount: { min: 2, max: null }, unit: null, name: "emmers water", note: null },
    ],
    ["½ tl zout", { amount: { min: 0.5, max: null }, unit: "tl", name: "zout", note: null }],
    ["zout naar smaak", { amount: null, unit: null, name: "zout naar smaak", note: null }],
    ["- 1 ui", { amount: { min: 1, max: null }, unit: null, name: "ui", note: null }],
  ])("reads %j", (line, ingredient) => {
    expect(parseIngredientLine(line, units)).toEqual(ingredient);
  });

  it("skips empty lines", () => {
    expect(parseIngredientLine("   ", units)).toBeNull();
  });
});
