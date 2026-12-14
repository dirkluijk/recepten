import { describe, expect, it } from "vitest";
import type { PantryItem } from "./DishPicker.tsx";
import { freeAmount, freezerChange, freezerChangeOfDays, pickerPantry } from "./pantry.ts";

const soup: PantryItem = {
  kind: "freezer",
  id: 1,
  text: "Erwtensoep",
  url: null,
  detail: null,
  count: 2,
  unit: "porties",
  plannedAmount: 0,
};
const dough: PantryItem = { ...soup, id: 2, text: "Pizzadeeg", count: null, unit: null };
const idea: PantryItem = { kind: "idea", id: 3, text: "Pho", url: null, detail: null };

const dish = (id: number, amount: number | null) => ({
  source: { kind: "freezer" as const, id, amount },
});

describe("freezer amounts in the planner", () => {
  it("counts what the drafts use on top of the saved days", () => {
    const change = freezerChange([dish(1, 2), dish(2, null)], [dish(1, 1)]);
    expect([...change]).toEqual([
      [1, 1],
      [2, 1],
    ]);
  });

  it("frees nothing when a dish is removed from a day that has passed", () => {
    const saved = [
      { date: "2026-12-15", dishes: [dish(1, 1)] },
      { date: "2026-12-17", dishes: [dish(1, 1)] },
    ];
    const drafts = [
      { date: "2026-12-15", dishes: [] },
      { date: "2026-12-17", dishes: [dish(1, 1)] },
    ];
    expect([...freezerChangeOfDays(drafts, saved, "2026-12-16")]).toEqual([[1, 0]]);
    expect([
      ...freezerChange(
        drafts.flatMap((d) => d.dishes),
        saved.flatMap((d) => d.dishes),
      ),
    ]).toEqual([[1, -1]]);
  });

  it("counts a dish added to a day that has passed, as the next settlement takes it off", () => {
    const saved = [
      { date: "2026-12-14", dishes: [dish(2, null)] },
      { date: "2026-12-15", dishes: [] },
    ];
    const drafts = [
      { date: "2026-12-14", dishes: [dish(2, null), dish(1, 1)] },
      { date: "2026-12-15", dishes: [dish(1, 1)] },
    ];
    expect([...freezerChangeOfDays(drafts, saved, "2026-12-16")]).toEqual([[1, 2]]);
  });

  it("counts nothing more for an item a passed day already had", () => {
    const saved = [{ date: "2026-12-15", dishes: [dish(1, 1)] }];
    const drafts = [{ date: "2026-12-15", dishes: [dish(1, 2)] }];
    expect(freezerChangeOfDays(drafts, saved, "2026-12-16").get(1) ?? 0).toBe(0);
  });

  it("says how much is still free", () => {
    expect(freeAmount({ ...soup, plannedAmount: 1 }, new Map())).toBe(1);
    expect(freeAmount({ ...soup, plannedAmount: 1 }, new Map([[1, 1]]))).toBe(0);
    expect(freeAmount(dough, new Map())).toBeNull();
    expect(freeAmount(idea, new Map())).toBeNull();
  });

  it("labels freezer items by what is planned and leaves out what is all planned", () => {
    expect(pickerPantry([soup, dough, idea], new Map()).map((item) => item.detail)).toEqual([
      "2 porties",
      null,
      null,
    ]);
    expect(pickerPantry([{ ...soup, plannedAmount: 1 }], new Map())[0]?.detail).toBe(
      "gepland 1 van 2",
    );
    expect(pickerPantry([{ ...soup, plannedAmount: 1 }], new Map([[1, 1]]))).toEqual([]);
  });
});
