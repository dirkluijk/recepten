import { describe, expect, it } from "vitest";
import { recipeBody } from "../../shared/schema.ts";
import { labels, linkedRecipes, recipes, units } from "../test/render.tsx";
import {
  addSuggestions,
  draftToBody,
  importedToDraft,
  newDraft,
  recipeToDraft,
  stepIngredients,
  suggestRequest,
  toggleChanges,
  toggleLink,
} from "./draft.ts";

function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("missing");
  return value;
}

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
        sourceUrl: recipe.sourceUrl,
        stepLinks: [],
      });
    }
  });

  it("keeps a bought linked recipe as bought through the editor", () => {
    const recipe = must(linkedRecipes.find((candidate) => candidate.slug === "linzencurry"));
    const bought = {
      ...recipe,
      ingredientGroups: recipe.ingredientGroups.map((group, index) =>
        index === 0
          ? {
              ...group,
              ingredients: group.ingredients.map((row, rowIndex) =>
                rowIndex === 0 ? { ...row, recipeMode: "buy" as const } : row,
              ),
            }
          : group,
      ),
    };
    const draft = recipeToDraft(bought);
    expect(draft.groups[0]?.ingredients[0]?.recipeMode).toBe("buy");
    const rows = draftToBody(draft, labels, units).ingredientGroups[0]?.ingredients;
    expect(rows?.[0]).toMatchObject({ recipe: "kruidenyoghurtsaus", recipeMode: "buy" });
    expect(rows?.[1]).not.toHaveProperty("recipeMode");
  });

  it("keeps an ingredient's link to another recipe, and sends none for a row without one", () => {
    const draft = recipeToDraft(
      must(linkedRecipes.find((recipe) => recipe.slug === "linzencurry")),
    );
    expect(draft.groups[0]?.ingredients[0]?.recipe).toBe("kruidenyoghurtsaus");
    const rows = draftToBody(draft, labels, units).ingredientGroups[0]?.ingredients;
    expect(rows?.[0]?.recipe).toBe("kruidenyoghurtsaus");
    expect(rows?.[1]).not.toHaveProperty("recipe");
  });

  it("keeps the source link, and sends none when it is empty", () => {
    const draft = recipeToDraft({ ...must(recipes[0]), sourceUrl: "https://example.test/r" });
    expect(draft.sourceUrl).toBe("https://example.test/r");
    expect(draftToBody(draft, labels, units).sourceUrl).toBe("https://example.test/r");
    expect(draftToBody({ ...draft, sourceUrl: "  " }, labels, units).sourceUrl).toBeNull();
  });

  it("makes a draft of an imported recipe, in one group, with its source", () => {
    const draft = importedToDraft(
      {
        title: "Bonenstoof",
        servings: { min: 4, max: 6 },
        servingsUnclear: false,
        ingredients: [
          { amount: { min: 1.5, max: null }, unit: "el", name: "olie", note: null, check: null },
          { amount: null, unit: null, name: "zout", note: "naar smaak", check: null },
          {
            amount: { min: 2, max: null },
            unit: "cups",
            name: "bloem",
            note: null,
            check: "2 cups flour",
          },
        ],
        steps: ["Verhit de olie.", "Breng op smaak."],
        sourceUrl: "https://recepten.example.test/stoof",
      },
      "hoofdgerechten",
    );
    expect(draft).toMatchObject({
      title: "Bonenstoof",
      chapter: "hoofdgerechten",
      servings: "4-6",
      groups: [
        {
          name: "",
          ingredients: [
            { amount: "1½", unit: "el", name: "olie", note: "" },
            { amount: "", unit: "", name: "zout", note: "naar smaak" },
            { amount: "2", unit: "cups", name: "bloem", check: "2 cups flour" },
          ],
        },
      ],
      steps: [{ text: "Verhit de olie." }, { text: "Breng op smaak." }],
      links: [],
      note: "",
      sourceUrl: "https://recepten.example.test/stoof",
    });
    expect(draft.groups[0]?.ingredients[0]?.check).toBeUndefined();
    expect(() => draftToBody(draft, labels, units)).toThrow('Onbekende eenheid "cups" bij bloem');
    const checked = {
      ...draft,
      groups: draft.groups.map((group) => ({
        ...group,
        ingredients: group.ingredients.filter((row) => row.unit !== "cups"),
      })),
    };
    expect(draftToBody(checked, labels, units).ingredientGroups[0]?.ingredients[0]).toEqual({
      amount: { min: 1.5, max: null },
      unit: "el",
      name: "olie",
      note: null,
    });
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
      ...must(recipes[0]),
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
    const [ui, kip, munt] = must(draft.groups[0]).ingredients;
    // The kip row goes, the munt row moves to the top, and an empty step comes first.
    must(draft.groups[0]).ingredients = [must(munt), must(ui)];
    draft.steps = [{ key: "empty", text: "" }, ...draft.steps];
    void kip;

    expect(draftToBody(draft, labels, units).stepLinks).toEqual([
      { step: 0, ingredient: 1, source: "manual" },
      { step: 2, ingredient: 0, source: "manual" },
    ]);
  });

  describe("links in the editor", () => {
    const linked = () =>
      recipeToDraft({
        ...must(recipes[0]),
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
        steps: ["Fruit de ui.", "Bak de kip.", "Garneer."],
        stepLinks: [{ step: 2, ingredient: 2, source: "ai" }],
      });

    it("shows per step what is linked by hand, by AI or automatically, and what no step uses", () => {
      const draft = linked();
      const { perStep, unused } = stepIngredients(draft);
      const [s1, s2, s3] = draft.steps;
      const [ui, kip, munt] = must(draft.groups[0]).ingredients;
      expect(perStep.get(must(s1).key)).toEqual(new Map([[must(ui).key, "auto"]]));
      expect(perStep.get(must(s2).key)).toEqual(new Map([[must(kip).key, "auto"]]));
      expect(perStep.get(must(s3).key)).toEqual(new Map([[must(munt).key, "ai"]]));
      expect(unused).toEqual([]);

      draft.links = [];
      expect(stepIngredients(draft).unused).toEqual([must(munt).key]);
    });

    it("turns an automatic ingredient into links by hand when it is changed", () => {
      const draft = linked();
      const [s1, s2] = draft.steps;
      const [ui] = must(draft.groups[0]).ingredients;

      const added = toggleLink(draft, must(s2).key, must(ui).key);
      expect(added.filter((link) => link.ingredient === must(ui).key)).toEqual([
        { step: must(s1).key, ingredient: must(ui).key, source: "manual" },
        { step: must(s2).key, ingredient: must(ui).key, source: "manual" },
      ]);

      const removed = toggleLink({ ...draft, links: added }, must(s1).key, must(ui).key);
      expect(removed.filter((link) => link.ingredient === must(ui).key)).toEqual([
        { step: must(s2).key, ingredient: must(ui).key, source: "manual" },
      ]);
    });

    it("forgets links of a removed step when a row is changed", () => {
      const draft = linked();
      const [s1, , s3] = draft.steps;
      const munt = must(must(draft.groups[0]).ingredients[2]);
      // The garnish step goes; munt now only shows where the text names it, which is nowhere.
      draft.steps = [must(s1), { key: "new", text: "Strooi de munt erover." }];
      void s3;
      expect(must(stepIngredients(draft).perStep.get("new")).get(munt.key)).toBe("auto");

      const off = toggleLink(draft, "new", munt.key);
      expect(off.filter((link) => link.ingredient === munt.key)).toEqual([]);
    });

    it("knows when turning a row off would change nothing, because the step names it", () => {
      const draft = linked();
      const [s1, s2] = draft.steps;
      const [ui, kip] = must(draft.groups[0]).ingredients;

      expect(toggleChanges(draft, must(s1).key, must(ui).key)).toBe(false);
      expect(toggleChanges(draft, must(s2).key, must(ui).key)).toBe(true);
      expect(toggleChanges(draft, must(s1).key, must(kip).key)).toBe(true);
    });

    it("adds only suggestions for steps and rows that are still there, once", () => {
      const draft = linked();
      draft.links = [];
      const request = suggestRequest(draft);
      const [s1, s2] = draft.steps;
      const munt = must(must(draft.groups[0]).ingredients[2]);
      // While waiting: step 2 is emptied and the munt row is cleared.
      const now = {
        ...draft,
        steps: [must(s1), { ...must(s2), text: "" }, must(draft.steps[2])],
        groups: [
          {
            ...must(draft.groups[0]),
            ingredients: must(draft.groups[0]).ingredients.map((row) =>
              row.key === munt.key ? { ...row, name: "" } : row,
            ),
          },
        ],
      };
      const links = addSuggestions(now, request, [
        { step: 1, ingredient: 0 },
        { step: 2, ingredient: 2 },
        { step: 0, ingredient: 1 },
        { step: 0, ingredient: 1 },
      ]);

      expect(links).toEqual([{ step: must(s1).key, ingredient: request.rowKeys[1], source: "ai" }]);
    });

    it("lets an AI link go, and makes it a link by hand when it comes back", () => {
      const draft = linked();
      const s3 = must(draft.steps[2]);
      const munt = must(must(draft.groups[0]).ingredients[2]);

      const off = toggleLink(draft, s3.key, munt.key);
      expect(off.some((link) => link.ingredient === munt.key)).toBe(false);
      expect(toggleLink({ ...draft, links: off }, s3.key, munt.key)).toContainEqual({
        step: s3.key,
        ingredient: munt.key,
        source: "manual",
      });
    });
  });
});
