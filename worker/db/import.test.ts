import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { fixtureRecipes } from "../../fixtures/recipes.ts";
import type { RecipeInput } from "../../shared/types.ts";
import { importStatements, parseRecipeInputs } from "./import.ts";
import { getRecipe, insertRecipe } from "./recipes.ts";

const recipe: RecipeInput = {
  slug: "test-stoof",
  title: "Test stoof",
  chapter: "hoofdgerechten",
  number: 1,
  countryCode: "NL",
  sourceUrl: "https://recepten.example.test/test-stoof",
  servings: { min: 2, max: 3 },
  labels: [
    { slug: "vegan", possible: true },
    { slug: "tijdrovend", possible: false },
  ],
  ingredientGroups: [
    {
      name: null,
      ingredients: [
        { amount: { min: 0.5, max: null }, unit: "bol", name: "knoflook", note: null },
        { amount: { min: 2, max: 4 }, unit: "el", name: "water", note: "ijskoud" },
        { amount: null, unit: null, name: "zout", note: "naar smaak" },
      ],
    },
    {
      name: "Voor de saus",
      ingredients: [
        { amount: { min: 125, max: null }, unit: "g", name: "crème fraîche", note: null },
      ],
    },
  ],
  steps: ["Fruit de ui.", "Laat 's avonds stoven."],
  note: "Serveren met rijst.",
  photoKey: null,
};

async function run(statements: string[]) {
  await env.DB.batch(statements.map((sql) => env.DB.prepare(sql)));
}

async function slugs() {
  const { results } = await env.DB.prepare("SELECT slug FROM recipes ORDER BY slug").all<{
    slug: string;
  }>();
  return results.map((r) => r.slug);
}

describe("parseRecipeInputs", () => {
  it("accepts an array of RecipeInput", () => {
    expect(parseRecipeInputs([recipe])).toEqual([{ ...recipe, stepLinks: [] }]);
  });

  it("rejects keys that are not part of RecipeInput", () => {
    expect(() => parseRecipeInputs([{ ...recipe, import: { page: 6 } }])).toThrow(/test-stoof/);
  });

  it("rejects a range with max below min", () => {
    const bad: RecipeInput = {
      ...recipe,
      ingredientGroups: [
        {
          name: null,
          ingredients: [{ amount: { min: 4, max: 2 }, unit: "el", name: "water", note: null }],
        },
      ],
    };
    expect(() => parseRecipeInputs([bad])).toThrow(/test-stoof/);
  });

  it("rejects duplicate slugs", () => {
    expect(() => parseRecipeInputs([recipe, recipe])).toThrow(/duplicate slug test-stoof/i);
  });
});

describe("importStatements", () => {
  beforeEach(async () => {
    await env.DB.exec("DELETE FROM recipe_versions");
    await env.DB.exec("DELETE FROM recipes");
    for (const fixture of fixtureRecipes) {
      await insertRecipe(env.DB, fixture);
    }
    await insertRecipe(env.DB, { ...recipe, slug: "made-in-the-app" });
  });

  it("writes recipes that read back exactly as imported", async () => {
    await run(await importStatements([recipe], { replace: [] }));

    const {
      id: _id,
      updatedAt: _updatedAt,
      photoSource: _photoSource,
      position: _position,
      ...stored
    } = (await getRecipe(env.DB, recipe.slug)) ?? {
      id: 0,
      updatedAt: "",
      photoSource: null,
      position: 0,
    };
    expect(stored).toEqual({ ...recipe, stepLinks: [] });
  });

  it("reads a recipe without a source link, from a file of before the field", async () => {
    const { sourceUrl: _, ...older } = recipe;
    await run(await importStatements([older], { replace: [] }));
    expect((await getRecipe(env.DB, recipe.slug))?.sourceUrl).toBeNull();
  });

  it("links an ingredient to another recipe in the same file, also when that one comes later", async () => {
    const dish: RecipeInput = {
      ...recipe,
      slug: "test-schotel",
      title: "Test schotel",
      ingredientGroups: [
        {
          name: null,
          ingredients: [
            { amount: null, unit: null, name: "test saus", note: null, recipe: "test-saus" },
          ],
        },
      ],
      stepLinks: [],
    };
    const sauce: RecipeInput = { ...recipe, slug: "test-saus", title: "Test saus", stepLinks: [] };
    await run(await importStatements([dish, sauce], { replace: [] }));
    expect(
      (await getRecipe(env.DB, "test-schotel"))?.ingredientGroups[0]?.ingredients[0]?.recipe,
    ).toBe("test-saus");

    await run(await importStatements([sauce], { replace: [] }));
    expect(
      (await getRecipe(env.DB, "test-schotel"))?.ingredientGroups[0]?.ingredients[0]?.recipe,
    ).toBe("test-saus");
  });

  it("imports whether a linked recipe is bought", async () => {
    const dish: RecipeInput = {
      ...recipe,
      slug: "test-schotel",
      title: "Test schotel",
      ingredientGroups: [
        {
          name: null,
          ingredients: [
            {
              amount: null,
              unit: null,
              name: "test saus",
              note: null,
              recipe: "test-saus",
              recipeMode: "buy",
            },
          ],
        },
      ],
      stepLinks: [],
    };
    const sauce: RecipeInput = { ...recipe, slug: "test-saus", title: "Test saus", stepLinks: [] };
    await run(await importStatements([dish, sauce], { replace: [] }));
    expect(
      (await getRecipe(env.DB, "test-schotel"))?.ingredientGroups[0]?.ingredients[0],
    ).toMatchObject({
      recipe: "test-saus",
      recipeMode: "buy",
    });
  });

  it("rejects an ingredient that links to its own recipe", () => {
    const own = {
      ...recipe,
      ingredientGroups: [
        {
          name: null,
          ingredients: [{ amount: null, unit: null, name: "x", note: null, recipe: recipe.slug }],
        },
      ],
      stepLinks: [],
    };
    expect(() => parseRecipeInputs([own])).toThrow();
  });

  it("replaces the listed slugs and keeps recipes made in the app", async () => {
    const fixtureSlugs = fixtureRecipes.map((r) => r.slug);

    await run(await importStatements([recipe], { replace: fixtureSlugs }));

    expect(await slugs()).toEqual(["made-in-the-app", "test-stoof"]);
  });

  it("is idempotent", async () => {
    const statements = await importStatements([recipe], { replace: [] });

    await run(statements);
    await run(statements);

    expect(await slugs()).toContain("test-stoof");
    const { results } = await env.DB.prepare(
      "SELECT count(*) AS n FROM ingredients i JOIN ingredient_groups g ON g.id = i.group_id JOIN recipes r ON r.id = g.recipe_id WHERE r.slug = ?",
    )
      .bind(recipe.slug)
      .all<{ n: number }>();
    expect(results[0]?.n).toBe(4);
  });

  it("keeps the comments of a recipe that is imported again", async () => {
    await env.DB.exec("DELETE FROM recipe_comments");
    await env.DB.prepare(
      `INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
       VALUES ('comment-author', 'Editor', 'editor@example.test', 1, 0, 0) ON CONFLICT DO NOTHING`,
    ).run();
    const author = (
      await env.DB.prepare("SELECT id FROM \"user\" WHERE email = 'editor@example.test'").first<{
        id: string;
      }>()
    )?.id;
    await env.DB.prepare(
      `INSERT INTO recipe_comments (recipe_id, slug, author, eaten_on, text)
       SELECT id, slug, ?, '2026-12-10', 'Blijft staan.' FROM recipes WHERE slug = 'made-in-the-app'`,
    )
      .bind(author)
      .run();

    await run(await importStatements([{ ...recipe, slug: "made-in-the-app" }], { replace: [] }));

    const row = await env.DB.prepare(
      `SELECT c.text, c.recipe_id = r.id AS linked FROM recipe_comments c
       JOIN recipes r ON r.slug = c.slug WHERE c.slug = 'made-in-the-app'`,
    ).first<{ text: string; linked: number }>();
    expect(row).toEqual({ text: "Blijft staan.", linked: 1 });
  });

  it("links the history of a recipe that is imported again, and notes the imported state", async () => {
    const id = (
      await env.DB.prepare("SELECT id FROM recipes WHERE slug = 'made-in-the-app'").first<{
        id: number;
      }>()
    )?.id;
    await env.DB.prepare(
      "INSERT INTO recipe_versions (recipe_id, slug, kind, snapshot, created_by) VALUES (?, 'made-in-the-app', 'edit', '{}', 'editor@example.test')",
    )
      .bind(id)
      .run();
    const again = { ...recipe, slug: "made-in-the-app", title: "Opnieuw geïmporteerd" };

    const statements = await importStatements([again], { replace: [] });
    await run(statements);
    await run(statements);

    const newId = (
      await env.DB.prepare("SELECT id FROM recipes WHERE slug = 'made-in-the-app'").first<{
        id: number;
      }>()
    )?.id;
    const { results } = await env.DB.prepare(
      "SELECT recipe_id, kind, created_by, snapshot FROM recipe_versions WHERE slug = 'made-in-the-app' ORDER BY id",
    ).all<{ recipe_id: number; kind: string; created_by: string | null; snapshot: string }>();
    expect(results.map((row) => [row.recipe_id, row.kind, row.created_by])).toEqual([
      [newId, "edit", "editor@example.test"],
      [newId, "baseline", null],
    ]);
    expect(JSON.parse(results[1]?.snapshot ?? "{}")).toMatchObject({
      title: "Opnieuw geïmporteerd",
    });
  });

  it("adds no history to a recipe that never had any", async () => {
    await run(await importStatements([recipe], { replace: [] }));

    const row = await env.DB.prepare("SELECT count(*) AS n FROM recipe_versions WHERE slug = ?")
      .bind(recipe.slug)
      .first<{ n: number }>();
    expect(row?.n).toBe(0);
  });
});
