import { describe, expect, it } from "vitest";
import type { Unit } from "../../shared/types.ts";
import { pickerUnits, resolveUnit, unitLabel } from "./units.ts";

const unit = (id: number, name: string, plural: string, usage = 0): Unit => ({
  id,
  name,
  plural,
  kind: null,
  position: id,
  usage,
});

const testUnits: Unit[] = [
  unit(1, "g", "g", 200),
  unit(2, "el", "el", 100),
  unit(5, "stuk", "stuks", 4),
  unit(6, "bol", "bollen", 50),
  unit(7, "teen", "tenen", 2),
  unit(13, "zak", "zakken"),
  unit(26, "hand", "handen", 1),
];

describe("unitLabel", () => {
  it("uses the singular up to one and the plural above", () => {
    expect(unitLabel("teen", { min: 1, max: null }, testUnits)).toBe("teen");
    expect(unitLabel("teen", { min: 0.5, max: null }, testUnits)).toBe("teen");
    expect(unitLabel("teen", { min: 1.5, max: null }, testUnits)).toBe("tenen");
    expect(unitLabel("teen", { min: 1, max: 2 }, testUnits)).toBe("tenen");
  });

  it("looks at the amount as shown, after rounding to quarters", () => {
    expect(unitLabel("bol", { min: 1.1, max: null }, testUnits)).toBe("bol");
  });

  it("keeps a unit that is not in the list", () => {
    expect(unitLabel("mg", { min: 50, max: null }, testUnits)).toBe("mg");
  });
});

describe("resolveUnit", () => {
  it.each([
    ["teen", "teen"],
    ["tenen", "teen"],
    ["Tenen", "teen"],
    ["teentjes", "teen"],
    ["bolletje", "bol"],
    ["stuks", "stuk"],
    ["st", "stuk"],
    ["zakje", "zak"],
    ["gram", "g"],
    ["eetlepels", "el"],
  ])("maps %s to %s", (text, name) => {
    expect(resolveUnit(text, testUnits)).toBe(name);
  });

  it("treats empty and 'geen' as no unit", () => {
    expect(resolveUnit("", testUnits)).toBeNull();
    expect(resolveUnit(" geen ", testUnits)).toBeNull();
  });

  it("returns undefined for a word that is not a unit", () => {
    expect(resolveUnit("emmer", testUnits)).toBeUndefined();
    expect(resolveUnit("tl", testUnits)).toBeUndefined();
  });
});

describe("pickerUnits", () => {
  it("puts the most used units first", () => {
    expect(pickerUnits(testUnits).map((u) => u.name)).toEqual([
      "g",
      "el",
      "bol",
      "stuk",
      "teen",
      "hand",
      "zak",
    ]);
  });
});
