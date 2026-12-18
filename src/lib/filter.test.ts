import { describe, expect, it } from "vitest";
import { fixtureRecipes } from "../../fixtures/recipes.ts";
import type { Recipe } from "../../shared/types.ts";
import { emptyFilters, filterRecipes, filtersFromParams, filtersToParams } from "./filter.ts";

const recipes: Recipe[] = fixtureRecipes.map((recipe, index) => ({
  ...recipe,
  stepLinks: recipe.stepLinks ?? [],
  sourceUrl: recipe.sourceUrl ?? null,
  position: recipe.number ?? index + 1,
  id: index + 1,
  photoSource: null,
  updatedAt: "2026-12-12T00:00:00.000Z",
}));

const slugs = (list: Recipe[]) => list.map((recipe) => recipe.slug);

describe("filterRecipes", () => {
  it("returns everything without filters", () => {
    expect(filterRecipes(recipes, emptyFilters)).toHaveLength(recipes.length);
  });

  it("searches titles and ingredients, ignoring case and accents", () => {
    expect(slugs(filterRecipes(recipes, { ...emptyFilters, query: "POMPOEN" }))).toEqual([
      "pompoensoep",
    ]);
    expect(slugs(filterRecipes(recipes, { ...emptyFilters, query: "griekse" }))).toEqual([
      "kruidenyoghurtsaus",
    ]);
    expect(slugs(filterRecipes(recipes, { ...emptyFilters, query: "kaneel" }))).toEqual([
      "appeltaartje",
      "winterpunch",
    ]);
  });

  it("filters on chapter", () => {
    expect(slugs(filterRecipes(recipes, { ...emptyFilters, chapter: "dranken" }))).toEqual([
      "gemberlimonade",
      "winterpunch",
    ]);
  });

  it("requires every selected label and counts possible labels only when asked", () => {
    const vegan = { ...emptyFilters, labels: ["vegan"] };
    expect(slugs(filterRecipes(recipes, { ...vegan, includePossible: true }))).toEqual([
      "tomatenpasta-met-basilicum",
      "linzencurry",
      "pompoensoep",
    ]);
    expect(slugs(filterRecipes(recipes, { ...vegan, includePossible: false }))).toEqual([
      "tomatenpasta-met-basilicum",
      "pompoensoep",
    ]);
  });

  it("leaves out time-consuming recipes when asked", () => {
    expect(
      slugs(filterRecipes(recipes, { ...emptyFilters, labels: ["vegan"], notSlow: true })),
    ).toEqual(["tomatenpasta-met-basilicum", "linzencurry"]);
    expect(slugs(filterRecipes(recipes, { ...emptyFilters, notSlow: true }))).not.toContain(
      "appeltaartje",
    );
  });

  it("matches any selected country", () => {
    expect(slugs(filterRecipes(recipes, { ...emptyFilters, countries: ["IT", "IN"] }))).toEqual([
      "tomatenpasta-met-basilicum",
      "linzencurry",
    ]);
  });

  it("requires every ingredient", () => {
    expect(
      slugs(filterRecipes(recipes, { ...emptyFilters, ingredients: ["knoflook", "yoghurt"] })),
    ).toEqual(["kruidenyoghurtsaus"]);
  });
});

describe("filter params", () => {
  it("round-trips through URL search params", () => {
    const filters = {
      query: "soep",
      chapter: "soepen",
      labels: ["vegan", "mager"],
      notSlow: true,
      includePossible: false,
      countries: ["IT"],
      ingredients: ["feta"],
    };

    expect(filtersFromParams(filtersToParams(filters))).toEqual(filters);
    expect(filtersToParams(emptyFilters).toString()).toBe("");
  });
});
