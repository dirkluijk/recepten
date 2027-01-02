import { describe, expect, it } from "vitest";
import type { MenuDay, MenuDish, Servings } from "../../shared/types.ts";
import {
  dayMonth,
  eatenAgo,
  eaters,
  fullDate,
  presenceLabel,
  recipeHref,
  shortDay,
  weekRange,
} from "./format.ts";

const household = [
  { id: "dirk@example.test", name: "Dirk" },
  { id: "sam@example.test", name: "Sam" },
];
const day = (away: string[], guests = 0): MenuDay => ({
  date: "2026-12-14",
  away,
  guests,
  dishes: [],
});
const dish = (servings: Servings | null): MenuDish => ({
  recipe: { slug: "kip", title: "Kip", photoKey: null, servings },
  text: "Kip",
  url: null,
  source: null,
});

describe("eatenAgo", () => {
  it("says how long ago, in days and then weeks", () => {
    expect(eatenAgo("2026-12-15", "2026-12-16")).toBe("gisteren");
    expect(eatenAgo("2026-12-11", "2026-12-16")).toBe("5 dagen geleden");
    expect(eatenAgo("2026-11-04", "2026-12-16")).toBe("6 weken geleden");
  });
});

describe("week menu formatting", () => {
  it("writes dates the Dutch way", () => {
    expect(shortDay("2026-12-14")).toBe("Ma");
    expect(shortDay("2026-12-20")).toBe("Zo");
    expect(dayMonth("2026-12-14")).toBe("14 dec");
    expect(fullDate("2026-12-12")).toBe("Zaterdag 12 december");
    expect(weekRange(["2026-12-14", "2026-12-20"])).toBe("14 t/m 20 december");
    expect(weekRange(["2026-12-28", "2027-01-03"])).toBe("28 december t/m 3 januari");
  });

  it("only labels presence that differs from the household", () => {
    expect(presenceLabel(day([]), household)).toBeNull();
    expect(presenceLabel(day(["dirk@example.test"]), household)).toBe("Dirk weg");
    expect(presenceLabel(day(["dirk@example.test", "sam@example.test"]), household)).toBe(
      "Beiden weg",
    );
    expect(presenceLabel(day([], 1), household)).toBe("1 gast · 3 personen");
  });

  it("counts eaters", () => {
    expect(eaters(day(["sam@example.test"], 2), household)).toBe(3);
  });

  it("links a dish as in the recipe unless it has its own eaters (TASK-114)", () => {
    // Without its own number the dish is the whole recipe, as the stepper and the shopping list say.
    expect(recipeHref(dish({ min: 4, max: null }))).toBe("/recept/kip");
    expect(recipeHref({ ...dish({ min: 4, max: null }), servings: null })).toBe("/recept/kip");
    expect(recipeHref(dish(null))).toBe("/recept/kip");
    expect(recipeHref({ ...dish({ min: 4, max: null }), servings: 2 })).toBe("/recept/kip?p=2");
    expect(recipeHref({ ...dish({ min: 4, max: null }), servings: 4 })).toBe("/recept/kip");
    expect(recipeHref({ ...dish({ min: 2, max: 3 }), servings: 2 })).toBe("/recept/kip?p=2");
  });

  it("links a dish with more eaters than the recipe for those eaters (TASK-120)", () => {
    const more = { ...dish({ min: 4, max: null }), servings: null, effectiveServings: 5 };
    expect(recipeHref(more)).toBe("/recept/kip?p=5");
    expect(recipeHref({ ...more, effectiveServings: null })).toBe("/recept/kip");
    // Its own number wins.
    expect(recipeHref({ ...more, servings: 2, effectiveServings: 2 })).toBe("/recept/kip?p=2");
  });
});
