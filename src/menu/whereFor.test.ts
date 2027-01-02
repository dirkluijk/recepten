import { describe, expect, it } from "vitest";
import type { MenuWeek, Recipe } from "../../shared/types.ts";
import { whereFor } from "./whereFor.ts";

const recipe = (slug: string, title: string, rows: { name: string; recipe?: string }[]): Recipe =>
  ({
    id: 0,
    slug,
    title,
    chapter: "hoofdgerechten",
    number: null,
    position: 1,
    countryCode: null,
    sourceUrl: null,
    servings: { min: 4, max: null },
    labels: [],
    ingredientGroups: [
      {
        name: null,
        ingredients: rows.map((row) => ({ amount: null, unit: null, note: null, ...row })),
      },
    ],
    steps: [],
    stepLinks: [],
    note: null,
    photoKey: null,
    photoSource: null,
    updatedAt: "",
  }) as Recipe;

const recipes = [
  recipe("chili", "Chili sin carne", [{ name: "vega gehakt" }, { name: "kidneybonen" }]),
  recipe("gyros", "Gyros", [{ name: "pitabroodjes" }, { name: "tzatziki", recipe: "tzatziki" }]),
  recipe("tzatziki", "Tzatziki", [{ name: "Griekse yoghurt" }, { name: "komkommer" }]),
  recipe("lasagne", "Vega lasagne", [{ name: "Vegetarisch gehakt (Garden Gourmet)" }]),
];

const dish = (slug: string, title: string) => ({
  recipe: { slug, title, photoKey: null, servings: { min: 4, max: null } },
  text: title,
  url: null,
  source: null,
  servings: null,
});

const week = (days: [string, ReturnType<typeof dish>[]][]): MenuWeek =>
  ({
    week: "2027-W01",
    household: [],
    days: days.map(([date, dishes]) => ({ date, away: [], guests: 0, dishes })),
  }) as unknown as MenuWeek;

describe("whereFor", () => {
  const weeks = [
    week([
      ["2027-01-05", [dish("chili", "Chili sin carne")]],
      ["2027-01-07", [dish("gyros", "Gyros")]],
    ]),
  ];

  it("finds the planned dishes an ingredient is for, in day order", () => {
    expect(whereFor("vega gehakt", weeks, recipes).planned).toEqual([
      {
        date: "2027-01-05",
        slug: "chili",
        title: "Chili sin carne",
        via: null,
        href: "/recept/chili",
      },
    ]);
  });

  it("looks in a linked recipe made with a dish", () => {
    expect(whereFor("komkommer", weeks, recipes).planned).toEqual([
      { date: "2027-01-07", slug: "gyros", title: "Gyros", via: "Tzatziki", href: "/recept/gyros" },
    ]);
  });

  it("ignores case, accents and brackets, and matches part of a name", () => {
    expect(whereFor("GRIEKSE", weeks, recipes).planned).toHaveLength(1);
    expect(whereFor("gehakt", [], recipes).book.map((found) => found.slug)).toEqual([
      "chili",
      "lasagne",
    ]);
  });

  it("offers the book only when nothing planned uses it", () => {
    const found = whereFor("vegetarisch gehakt", weeks, recipes);
    expect(found.planned).toEqual([]);
    expect(found.book.map((one) => one.title)).toEqual(["Vega lasagne"]);
    expect(whereFor("vega gehakt", weeks, recipes).book).toEqual([]);
  });

  it("finds nothing for a word of one letter or nothing at all", () => {
    expect(whereFor(" ", weeks, recipes)).toEqual({ planned: [], book: [] });
    expect(whereFor("a", weeks, recipes)).toEqual({ planned: [], book: [] });
  });
});
