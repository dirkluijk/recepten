import { describe, expect, it } from "vitest";
import type { RecipeInput } from "../../shared/types.ts";
import { describeChanges } from "./diff.ts";

const names = {
  chapter: (slug: string) => ({ soepen: "Soepen", hoofdgerechten: "Hoofdgerechten" })[slug] ?? slug,
  label: (slug: string) => ({ vegan: "Vegan", vlees: "Vlees" })[slug] ?? slug,
};

const recipe: RecipeInput = {
  slug: "linzensoep",
  title: "Linzensoep",
  chapter: "soepen",
  number: 3,
  countryCode: "NL",
  servings: { min: 4, max: null },
  labels: [{ slug: "vegan", possible: false }],
  ingredientGroups: [
    {
      name: null,
      ingredients: [
        { amount: { min: 200, max: null }, unit: "g", name: "linzen", note: null },
        { amount: { min: 1, max: null }, unit: null, name: "ui", note: "gesnipperd" },
      ],
    },
  ],
  steps: ["Fruit de ui.", "Kook de linzen."],
  note: null,
  photoKey: null,
};

describe("describeChanges", () => {
  it("says nothing changed when nothing did", () => {
    expect(describeChanges(recipe, recipe, names)).toEqual([]);
  });

  it("describes the title, chapter, country, servings and labels in plain words", () => {
    const next: RecipeInput = {
      ...recipe,
      title: "Linzensoep met spek",
      chapter: "hoofdgerechten",
      countryCode: null,
      servings: { min: 6, max: null },
      labels: [{ slug: "vlees", possible: false }],
    };
    expect(describeChanges(recipe, next, names)).toEqual([
      "Titel: “Linzensoep” werd “Linzensoep met spek”",
      "Hoofdstuk: Soepen werd Hoofdgerechten",
      "Land: NL weg",
      "Personen: 4 werd 6",
      "Label erbij: Vlees",
      "Label weg: Vegan",
    ]);
  });

  it("lists ingredients that came and went", () => {
    const next: RecipeInput = {
      ...recipe,
      ingredientGroups: [
        {
          name: null,
          ingredients: [
            { amount: { min: 250, max: null }, unit: "g", name: "linzen", note: null },
            { amount: { min: 1, max: null }, unit: null, name: "ui", note: "gesnipperd" },
            { amount: null, unit: null, name: "peper", note: null },
          ],
        },
      ],
    };
    expect(describeChanges(recipe, next, names)).toEqual([
      "Ingrediënt erbij: 250 g linzen",
      "Ingrediënt erbij: peper",
      "Ingrediënt weg: 200 g linzen",
    ]);
  });

  it("names changed, added and removed steps and the tip and photo", () => {
    const next: RecipeInput = {
      ...recipe,
      steps: ["Fruit de ui glazig."],
      note: "Lekker met brood.",
      photoKey: "photos/linzensoep-1.jpg",
    };
    expect(describeChanges(recipe, next, names)).toEqual([
      "Stap 1 aangepast: Fruit de ui glazig.",
      "Stap 2 weg: Kook de linzen.",
      "Tip erbij: Lekker met brood.",
      "Foto erbij",
    ]);
  });
});
