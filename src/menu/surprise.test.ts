import { describe, expect, it } from "vitest";
import type { MenuIdea, MenuWeek } from "../../shared/types.ts";
import { candidatesFor, pickOne, plannedRecipes } from "./surprise.ts";

const recipe = (slug: string) => ({ slug, title: slug, chapter: "hoofdgerechten" });
const idea = (id: number, kind: MenuIdea["kind"], planned: string | null = null): MenuIdea => ({
  id,
  kind,
  text: `idee ${id}`,
  url: null,
  planned,
  pinned: false,
});

describe("Verras me: who takes part", () => {
  const now = "2026-12-16";

  it("leaves out planned recipes and recipes eaten in the last 3 weeks", () => {
    const list = candidatesFor({
      recipes: [recipe("a"), recipe("b"), recipe("c"), recipe("d")],
      lastEaten: { b: "2026-12-01", c: "2026-11-20" },
      planned: new Set(["d"]),
      ideas: [],
      now,
    });
    // b was eaten 15 days ago; c 26 days ago is fine again.
    expect(list.map((entry) => entry.key)).toEqual(["recipe:a", "recipe:c"]);
  });

  it("weighs never-eaten recipes heavier than eaten ones", () => {
    const list = candidatesFor({
      recipes: [recipe("new"), recipe("old")],
      lastEaten: { old: "2026-10-01" },
      planned: new Set(),
      ideas: [],
      now,
    });
    expect(list.map((entry) => [entry.key, entry.weight])).toEqual([
      ["recipe:new", 2],
      ["recipe:old", 1],
    ]);
  });

  it("takes ideas and easy dishes along, but not the planned ones", () => {
    const list = candidatesFor({
      recipes: [],
      lastEaten: {},
      planned: new Set(),
      ideas: [idea(1, "idea"), idea(2, "easy"), idea(3, "idea", "2026-12-18")],
      now,
    });
    expect(list.map((entry) => entry.key)).toEqual(["idea:1", "easy:2"]);
  });

  it("finds the recipes planned in the given weeks", () => {
    const week = {
      days: [
        {
          date: "2026-12-18",
          away: [],
          guests: 0,
          dishes: [
            {
              recipe: { slug: "a", title: "A", photoKey: null, servings: null },
              text: "A",
              url: null,
              source: null,
            },
            { recipe: null, text: "Restjes", url: null, source: null },
          ],
        },
      ],
    } as unknown as MenuWeek;
    expect([...plannedRecipes([week])]).toEqual(["a"]);
  });
});

describe("Verras me: picking", () => {
  const list = [
    { key: "a", weight: 2 },
    { key: "b", weight: 1 },
    { key: "c", weight: 1 },
  ];

  it("picks by weight", () => {
    expect(pickOne(list, [], () => 0)?.key).toBe("a");
    expect(pickOne(list, [], () => 0.49)?.key).toBe("a");
    expect(pickOne(list, [], () => 0.5)?.key).toBe("b");
    expect(pickOne(list, [], () => 0.99)?.key).toBe("c");
  });

  it("does not repeat recent picks while there is something else", () => {
    expect(pickOne(list, ["a", "b"], () => 0)?.key).toBe("c");
    expect(pickOne(list, ["a", "b", "c"], () => 0)?.key).toBe("a");
    expect(pickOne([], [], () => 0)).toBeNull();
  });
});
