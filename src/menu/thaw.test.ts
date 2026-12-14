import { beforeEach, describe, expect, it } from "vitest";
import type { PantryItem } from "./DishPicker.tsx";
import { rememberThaws, takeThaws, thawsOf } from "./thaw.ts";

const soup: PantryItem = {
  kind: "freezer",
  id: 7,
  text: "Erwtensoep",
  url: null,
  detail: null,
  count: 3,
  unit: "porties",
  plannedAmount: 0,
};
const fromFreezer = (amount: number) => ({ source: { kind: "freezer" as const, id: 7, amount } });

describe("thawing freezer dishes", () => {
  beforeEach(() => sessionStorage.clear());

  it("finds a freezer dish that was just put on a day, with what is left", () => {
    const thaws = thawsOf(
      [{ date: "2026-12-16", dishes: [fromFreezer(1)] }],
      [{ date: "2026-12-16", dishes: [] }],
      [soup],
      "2026-12-14",
    );
    expect(thaws).toEqual([{ date: "2026-12-16", id: 7, left: 2, unit: "porties" }]);
  });

  it("counts a larger amount on the same day as thawing too, but not an unchanged dish", () => {
    const saved = [{ date: "2026-12-16", dishes: [fromFreezer(1)] }];
    const planned = { ...soup, plannedAmount: 1 };
    expect(thawsOf(saved, saved, [planned], "2026-12-14")).toEqual([]);
    expect(
      thawsOf([{ date: "2026-12-16", dishes: [fromFreezer(2)] }], saved, [planned], "2026-12-14"),
    ).toEqual([{ date: "2026-12-16", id: 7, left: 1, unit: "porties" }]);
  });

  it("leaves days before today alone and works without a count", () => {
    expect(
      thawsOf([{ date: "2026-12-13", dishes: [fromFreezer(1)] }], [], [soup], "2026-12-14"),
    ).toEqual([]);
    const noCount = { ...soup, count: null, unit: null };
    expect(
      thawsOf([{ date: "2026-12-16", dishes: [fromFreezer(1)] }], [], [noCount], "2026-12-14"),
    ).toEqual([{ date: "2026-12-16", id: 7, left: null, unit: null }]);
  });

  it("hands thaws from the plan screen to the week once", () => {
    rememberThaws([{ date: "2026-12-16", id: 7, left: 2, unit: "porties" }]);
    expect(takeThaws()).toHaveLength(1);
    expect(takeThaws()).toEqual([]);
  });
});
