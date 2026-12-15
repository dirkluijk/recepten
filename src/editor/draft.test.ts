import { describe, expect, it } from "vitest";
import { recipeBody } from "../../shared/schema.ts";
import { labels, recipes, units } from "../test/render.tsx";
import { draftToBody, newDraft, recipeToDraft } from "./draft.ts";

describe("draft", () => {
  it("round-trips every fixture recipe", () => {
    for (const recipe of recipes) {
      const body = draftToBody(recipeToDraft(recipe), labels, units);

      expect(recipeBody.parse(body)).toEqual({
        title: recipe.title,
        chapter: recipe.chapter,
        countryCode: recipe.countryCode,
        servings: recipe.servings,
        labels: recipe.labels,
        ingredientGroups: recipe.ingredientGroups,
        steps: recipe.steps,
        note: recipe.note,
        stepLinks: [],
      });
    }
  });

  it("drops empty rows, steps and groups", () => {
    const draft = newDraft("soepen");
    draft.title = " Snelle soep ";

    expect(draftToBody(draft, labels, units)).toMatchObject({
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

    expect(draftToBody(draft, labels, units).labels).toEqual([
      { slug: "vlees", possible: false },
      { slug: "vegan", possible: true },
      { slug: "mager", possible: false },
    ]);
  });

  it("explains what to fix", () => {
    const draft = newDraft("soepen");
    expect(() => draftToBody(draft, labels, units)).toThrow("Geef het recept een naam.");

    draft.title = "Soep";
    draft.servings = "veel";
    expect(() => draftToBody(draft, labels, units)).toThrow("zoals 8 of 6-8");

    draft.servings = "4";
    const row = draft.groups[0]?.ingredients[0];
    if (row) {
      row.amount = "2";
      row.name = "";
    }
    expect(() => draftToBody(draft, labels, units)).toThrow("ontbreekt het ingrediënt");
  });

  it("maps the unit to the list and refuses one that is not in it", () => {
    const draft = newDraft("soepen");
    draft.title = "Soep";
    const row = draft.groups[0]?.ingredients[0];
    if (!row) throw new Error("no row");
    Object.assign(row, { amount: "2", unit: "Tenen", name: "knoflook" });

    expect(draftToBody(draft, labels, units).ingredientGroups[0]?.ingredients[0]?.unit).toBe(
      "teen",
    );

    row.unit = "";
    expect(draftToBody(draft, labels, units).ingredientGroups[0]?.ingredients[0]?.unit).toBeNull();

    row.unit = "emmer";
    expect(() => draftToBody(draft, labels, units)).toThrow('Onbekende eenheid "emmer"');
  });

  it("keeps links with their rows and steps when rows move, go or stay empty", () => {
    const recipe = {
      ...recipes[0]!,
      ingredientGroups: [
        {
          name: null,
          ingredients: [
            { amount: null, unit: null, name: "ui", note: null },
            { amount: null, unit: null, name: "kip", note: null },
            { amount: null, unit: null, name: "munt", note: null },
          ],
        },
      ],
      steps: ["Fruit de ui.", "Bak de kip.", "Strooi de munt erover."],
      stepLinks: [
        { step: 0, ingredient: 0, source: "manual" as const },
        { step: 1, ingredient: 1, source: "ai" as const },
        { step: 2, ingredient: 2, source: "manual" as const },
      ],
    };
    const draft = recipeToDraft(recipe);
    const [ui, kip, munt] = draft.groups[0]!.ingredients;
    // The kip row goes, the munt row moves to the top, and an empty step comes first.
    draft.groups[0]!.ingredients = [munt!, ui!];
    draft.steps = [{ key: "empty", text: "" }, ...draft.steps];
    void kip;

    expect(draftToBody(draft, labels, units).stepLinks).toEqual([
      { step: 0, ingredient: 1, source: "manual" },
      { step: 2, ingredient: 0, source: "manual" },
    ]);
  });
});
