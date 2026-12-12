import { describe, expect, it } from "vitest";
import { recipeBody } from "../../shared/schema.ts";
import { labels, recipes } from "../test/render.tsx";
import { draftToBody, newDraft, recipeToDraft } from "./draft.ts";

describe("draft", () => {
  it("round-trips every fixture recipe", () => {
    for (const recipe of recipes) {
      const body = draftToBody(recipeToDraft(recipe), labels);

      expect(recipeBody.parse(body)).toEqual({
        title: recipe.title,
        chapter: recipe.chapter,
        countryCode: recipe.countryCode,
        servings: recipe.servings,
        labels: recipe.labels,
        ingredientGroups: recipe.ingredientGroups,
        steps: recipe.steps,
        note: recipe.note,
      });
    }
  });

  it("drops empty rows, steps and groups", () => {
    const draft = newDraft("soepen");
    draft.title = " Snelle soep ";

    expect(draftToBody(draft, labels)).toMatchObject({
      title: "Snelle soep",
      ingredientGroups: [{ name: null, ingredients: [] }],
      steps: [],
      servings: null,
      countryCode: null,
    });
  });

  it("only keeps 'mogelijk' for labels that allow it", () => {
    const draft = newDraft("soepen");
    draft.title = "Soep";
    draft.labels = { vegan: "possible", vlees: "possible", mager: "yes", groenten: "no" };

    expect(draftToBody(draft, labels).labels).toEqual([
      { slug: "vlees", possible: false },
      { slug: "vegan", possible: true },
      { slug: "mager", possible: false },
    ]);
  });

  it("explains what to fix", () => {
    const draft = newDraft("soepen");
    expect(() => draftToBody(draft, labels)).toThrow("Geef het recept een naam.");

    draft.title = "Soep";
    draft.servings = "veel";
    expect(() => draftToBody(draft, labels)).toThrow("zoals 8 of 6-8");

    draft.servings = "4";
    const row = draft.groups[0]?.ingredients[0];
    if (row) {
      row.amount = "2";
      row.name = "";
    }
    expect(() => draftToBody(draft, labels)).toThrow("ontbreekt het ingrediënt");
  });
});
