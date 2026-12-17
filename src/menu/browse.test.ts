import { describe, expect, it } from "vitest";
import { browseRecipes, dishKey, listItems, pantryDish } from "./browse.ts";
import type { PantryItem } from "./DishPicker.tsx";

const recipe = (slug: string, title: string, chapter: string) => ({ slug, title, chapter });
const book = [
  recipe("linzencurry", "Linzencurry", "hoofdgerechten"),
  recipe("pompoensoep", "Pompoensoep", "soepen"),
  recipe("appeltaartje", "Appeltaartje", "desserts"),
  recipe("gemberlimonade", "Gemberlimonade", "dranken"),
  recipe("kruidenyoghurtsaus", "Kruidenyoghurtsaus", "sauzen"),
];
const moments = {
  hoofdgerechten: "maaltijd",
  soepen: "maaltijd",
  desserts: "toetje",
  dranken: "drankje",
  sauzen: "erbij",
} as const;

describe("Blader: recipes", () => {
  it("shows the recipes of a moment", () => {
    const titles = (moment: "maaltijd" | "toetje" | "drankje") =>
      browseRecipes(book, moments, { moment, chapter: null, query: "" }).map((r) => r.title);
    expect(titles("maaltijd")).toEqual(["Linzencurry", "Pompoensoep"]);
    expect(titles("toetje")).toEqual(["Appeltaartje"]);
    expect(titles("drankje")).toEqual(["Gemberlimonade"]);
  });

  it("narrows to a chapter and a search, without minding accents or case", () => {
    expect(
      browseRecipes(book, moments, { moment: "maaltijd", chapter: "soepen", query: "" }).map(
        (r) => r.slug,
      ),
    ).toEqual(["pompoensoep"]);
    expect(
      browseRecipes(book, moments, { moment: "maaltijd", chapter: null, query: "LINZÉN" }).map(
        (r) => r.slug,
      ),
    ).toEqual(["linzencurry"]);
  });
});

describe("Blader: freezer and ideas", () => {
  const pantry: PantryItem[] = [
    { kind: "freezer", id: 1, text: "Erwtensoep", url: null, detail: "2 porties", count: 2 },
    { kind: "idea", id: 2, text: "Pho", url: null, detail: null },
    { kind: "easy", id: 3, text: "Hamburgers", url: null, detail: null },
  ];

  it("splits the pantry into Vriezer and Ideetjes", () => {
    expect(listItems(pantry, "freezer", "").map((item) => item.text)).toEqual(["Erwtensoep"]);
    expect(listItems(pantry, "ideas", "").map((item) => item.text)).toEqual(["Pho", "Hamburgers"]);
    expect(listItems(pantry, "ideas", "ham").map((item) => item.text)).toEqual(["Hamburgers"]);
  });

  it("keys a dish by its recipe or its list item", () => {
    expect(dishKey({ recipe: { slug: "a", title: "A" }, text: "A", url: null, source: null })).toBe(
      "recipe:a",
    );
    expect(
      dishKey({
        recipe: null,
        text: "Pho",
        url: null,
        source: { kind: "idea", id: 2, amount: null },
      }),
    ).toBe("idea:2");
  });

  it("puts a recipe saved for later on the day as that recipe, still from its idea", () => {
    expect(
      pantryDish({
        kind: "idea",
        id: 7,
        text: "Soto ayam",
        url: null,
        detail: null,
        recipe: { slug: "soto-ayam", title: "Soto ayam" },
      }),
    ).toEqual({
      recipe: { slug: "soto-ayam", title: "Soto ayam" },
      text: "Soto ayam",
      url: null,
      source: { kind: "idea", id: 7, amount: null },
    });
  });
});
