import type { Recipe } from "../../shared/types.ts";

/** The book's "Tijdrovend" label. It is a filter to leave out, not one to look for. */
export const slowLabel = "tijdrovend";

export interface Filters {
  query: string;
  chapter: string | null;
  labels: string[];
  notSlow: boolean;
  includePossible: boolean;
  countries: string[];
  ingredients: string[];
}

export const emptyFilters: Filters = {
  query: "",
  chapter: null,
  labels: [],
  notSlow: false,
  includePossible: true,
  countries: [],
  ingredients: [],
};

export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

function ingredientNames(recipe: Recipe): string[] {
  return recipe.ingredientGroups.flatMap((group) =>
    group.ingredients.map((ingredient) => normalize(ingredient.name)),
  );
}

export function filterRecipes(recipes: Recipe[], filters: Filters): Recipe[] {
  const query = normalize(filters.query);
  const wanted = filters.ingredients.map(normalize).filter(Boolean);

  return recipes.filter((recipe) => {
    if (filters.chapter && recipe.chapter !== filters.chapter) {
      return false;
    }
    const hasAllLabels = filters.labels.every((slug) =>
      recipe.labels.some(
        (label) => label.slug === slug && (filters.includePossible || !label.possible),
      ),
    );
    if (!hasAllLabels) {
      return false;
    }
    if (filters.notSlow && recipe.labels.some((label) => label.slug === slowLabel)) {
      return false;
    }
    if (
      filters.countries.length > 0 &&
      !(recipe.countryCode && filters.countries.includes(recipe.countryCode))
    ) {
      return false;
    }
    const names = ingredientNames(recipe);
    if (!wanted.every((ingredient) => names.some((name) => name.includes(ingredient)))) {
      return false;
    }
    if (query) {
      return normalize(recipe.title).includes(query) || names.some((name) => name.includes(query));
    }
    return true;
  });
}

export function countActiveFilters(filters: Filters): number {
  return (
    (filters.chapter ? 1 : 0) +
    filters.labels.length +
    (filters.notSlow ? 1 : 0) +
    filters.countries.length +
    filters.ingredients.length
  );
}

export function filtersFromParams(params: URLSearchParams): Filters {
  return {
    query: params.get("q") ?? "",
    chapter: params.get("hoofdstuk"),
    labels: params.getAll("label"),
    notSlow: params.get("niet-tijdrovend") === "ja",
    includePossible: params.get("mogelijk") !== "nee",
    countries: params.getAll("land"),
    ingredients: params.getAll("met"),
  };
}

export function filtersToParams(filters: Filters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.query) params.set("q", filters.query);
  if (filters.chapter) params.set("hoofdstuk", filters.chapter);
  for (const label of filters.labels) params.append("label", label);
  if (filters.notSlow) params.set("niet-tijdrovend", "ja");
  if (!filters.includePossible) params.set("mogelijk", "nee");
  for (const country of filters.countries) params.append("land", country);
  for (const ingredient of filters.ingredients) params.append("met", ingredient);
  return params;
}
