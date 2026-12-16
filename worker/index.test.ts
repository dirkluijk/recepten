import { env, exports } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import type { Chapter, Label, Recipe } from "../shared/types.ts";
import { insertRecipe } from "./db/recipes.ts";

const get = (path: string) => exports.default.fetch(`http://example.com${path}`);

beforeAll(async () => {
  await env.DB.exec("DELETE FROM recipes");
  for (const recipe of fixtureRecipes) {
    await insertRecipe(env.DB, recipe);
  }
});

describe("API worker", () => {
  it("GET /api/health returns ok", async () => {
    const response = await get("/api/health");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("returns 404 for unknown API routes", async () => {
    const response = await get("/api/nope");

    expect(response.status).toBe(404);
  });

  it("GET /api/chapters lists the chapters in order with recipe counts", async () => {
    const chapters = (await (await get("/api/chapters")).json()) as Chapter[];

    expect(chapters.map((c) => [c.slug, c.recipeCount, c.mode, c.moment])).toEqual([
      ["hoofdgerechten", 3, "koken", "maaltijd"],
      ["soepen", 1, "koken", "maaltijd"],
      ["sauzen", 1, "koken", "erbij"],
      ["desserts", 1, "bereiden", "toetje"],
      ["dranken", 2, "mixen", "drankje"],
    ]);
  });

  it("GET /api/labels lists the seeded labels", async () => {
    const labels = (await (await get("/api/labels")).json()) as Label[];

    expect(labels.map((l) => [l.slug, l.name, l.icon])).toEqual([
      ["groenten", "Groenten", "leaf"],
      ["vlees", "Vlees", "beef"],
      ["vegan", "Vegan", "sprout"],
      ["mager", "Mager", "feather"],
      ["tijdrovend", "Tijdrovend", "timer"],
      ["alcoholvrij", "Alcoholvrij", "wine-off"],
    ]);
  });

  it("GET /api/recipes returns every recipe with all its parts", async () => {
    const recipes = (await (await get("/api/recipes")).json()) as Recipe[];

    expect(recipes).toHaveLength(fixtureRecipes.length);
    expect(recipes.map((r) => r.slug)).toEqual(fixtureRecipes.map((r) => r.slug));
    for (const recipe of recipes) {
      const fixture = fixtureRecipes.find((f) => f.slug === recipe.slug);
      expect(recipe).toMatchObject({ ...fixture });
    }
  });

  it("GET /api/recipes/:slug returns one recipe with ranges, groups and possible labels", async () => {
    const response = await get("/api/recipes/appeltaartje");
    const recipe = (await response.json()) as Recipe;

    expect(response.status).toBe(200);
    expect(recipe.servings).toEqual({ min: 6, max: 8 });
    expect(recipe.ingredientGroups.map((g) => g.name)).toEqual([
      "Voor het deeg",
      "Voor de vulling",
    ]);
    expect(recipe.ingredientGroups[0]?.ingredients.at(-1)).toEqual({
      amount: { min: 2, max: 4 },
      unit: "el",
      name: "water",
      note: "ijskoud",
    });

    const curry = (await (await get("/api/recipes/linzencurry")).json()) as Recipe;
    expect(curry.labels).toContainEqual({ slug: "vegan", possible: true });
  });

  it("GET /api/recipes/:slug returns 404 for an unknown recipe", async () => {
    const response = await get("/api/recipes/bestaat-niet");

    expect(response.status).toBe(404);
  });
});

describe("insertRecipe", () => {
  it("rolls back completely when a label does not exist", async () => {
    const [base] = fixtureRecipes;
    if (!base) throw new Error("no fixtures");
    const broken = { ...base, slug: "kapot", labels: [{ slug: "onbekend", possible: false }] };

    await expect(insertRecipe(env.DB, broken)).rejects.toThrow();
    const count = await env.DB.prepare(
      "SELECT count(*) AS n FROM recipes WHERE slug = 'kapot'",
    ).first<{
      n: number;
    }>();
    expect(count?.n).toBe(0);
  });

  it("rejects an unknown chapter", async () => {
    const [base] = fixtureRecipes;
    if (!base) throw new Error("no fixtures");

    await expect(
      insertRecipe(env.DB, { ...base, slug: "zwerver", chapter: "geen" }),
    ).rejects.toThrow();
  });
});
