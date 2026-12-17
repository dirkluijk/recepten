import { describe, expect, it } from "vitest";
import type { MenuIdea, MenuWeek } from "../../shared/types.ts";
import { momentOf } from "../lib/chapterMoment.ts";
import { candidatesFor, pickOne, plannedRecipes } from "./surprise.ts";

const recipe = (slug: string, chapter = "hoofdgerechten") => ({ slug, title: slug, chapter });
const idea = (id: number, kind: MenuIdea["kind"], planned: string | null = null): MenuIdea => ({
  id,
  kind,
  text: `idee ${id}`,
  url: null,
  planned,
  pinned: false,
  recipe: null,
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

describe("Verras me: per moment", () => {
  const now = "2026-12-16";
  const moments = {
    hoofdgerechten: "maaltijd",
    soepen: "maaltijd",
    desserts: "toetje",
    dranken: "drankje",
    sauzen: "erbij",
  } as const;
  const book = [
    recipe("stoof"),
    recipe("harira", "soepen"),
    recipe("tiramisu", "desserts"),
    recipe("punch", "dranken"),
    recipe("pesto", "sauzen"),
  ];

  it("rolls a meal from meal chapters, ideas and easy dishes", () => {
    const list = candidatesFor({
      recipes: book,
      lastEaten: {},
      planned: new Set(),
      ideas: [idea(1, "idea"), idea(2, "easy")],
      now,
      moment: "maaltijd",
      moments,
    });
    expect(list.map((entry) => entry.key)).toEqual([
      "recipe:stoof",
      "recipe:harira",
      "idea:1",
      "easy:2",
    ]);
  });

  it("rolls a dessert or a drink from their own chapters only", () => {
    const base = { recipes: book, lastEaten: {}, planned: new Set<string>(), now, moments };
    const ideas = [idea(1, "idea")];
    expect(candidatesFor({ ...base, ideas, moment: "toetje" }).map((entry) => entry.key)).toEqual([
      "recipe:tiramisu",
    ]);
    expect(candidatesFor({ ...base, ideas, moment: "drankje" }).map((entry) => entry.key)).toEqual([
      "recipe:punch",
    ]);
  });

  it("rolls a recipe on Ideetjes for the moment of its chapter, once", () => {
    const later = (id: number, slug: string, moment: "maaltijd" | "toetje"): MenuIdea => ({
      ...idea(id, "idea"),
      text: slug,
      recipe: { slug, title: slug, chapter: "", moment, photoKey: null },
    });
    const base = { recipes: book, lastEaten: {}, planned: new Set<string>(), now, moments };
    const ideas = [idea(1, "idea"), later(2, "tiramisu", "toetje"), later(3, "stoof", "maaltijd")];

    expect(candidatesFor({ ...base, ideas, moment: "toetje" }).map((entry) => entry.key)).toEqual([
      "idea:2",
    ]);
    expect(candidatesFor({ ...base, ideas, moment: "maaltijd" }).map((entry) => entry.key)).toEqual(
      ["recipe:harira", "idea:1", "idea:3"],
    );
  });

  it("never rolls a sauce", () => {
    for (const moment of ["maaltijd", "toetje", "drankje"] as const) {
      const keys = candidatesFor({
        recipes: book,
        lastEaten: {},
        planned: new Set(),
        ideas: [],
        now,
        moment,
        moments,
      }).map((entry) => entry.key);
      expect(keys).not.toContain("recipe:pesto");
    }
  });

  it("reads the moment of a chapter, and counts an unknown one as a meal", () => {
    expect(momentOf({ moment: "toetje" })).toBe("toetje");
    expect(momentOf({})).toBe("maaltijd");
    expect(momentOf({ moment: "iets" })).toBe("maaltijd");
  });
});
