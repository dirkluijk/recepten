import type { MenuWeek, Recipe } from "../../shared/types.ts";
import { normalize } from "../lib/filter.ts";
import { recipeHref } from "./format.ts";

// TASK-122 'Waar was dit voor?': which planned dishes of this and next week an ingredient is for,
// worked out from the week menus and the book, without the server.

export interface PlannedUse {
  date: string;
  slug: string;
  title: string;
  /** The linked recipe made with the dish that has the ingredient ("Tzatziki"). */
  via: string | null;
  href: string;
}

export interface BookUse {
  slug: string;
  title: string;
}

/** Names without brackets, case or accents, so "Vega gehakt (Garden Gourmet)" matches "gehakt". */
const clean = (text: string) => normalize(text.replace(/\([^)]*\)/g, " ")).replace(/\s+/g, " ");

const has = (recipe: Recipe, query: string) =>
  recipe.ingredientGroups.some((group) =>
    group.ingredients.some((row) => clean(row.name).includes(query)),
  );

/** The linked recipes made with a recipe (rows with a recipe of their own, not bought). */
const linked = (recipe: Recipe, bySlug: Map<string, Recipe>) =>
  recipe.ingredientGroups.flatMap((group) =>
    group.ingredients.flatMap((row) => {
      const other = row.recipe && row.recipeMode !== "buy" ? bySlug.get(row.recipe) : undefined;
      return other ? [other] : [];
    }),
  );

export function whereFor(
  text: string,
  weeks: MenuWeek[],
  recipes: Recipe[],
  limit = 8,
): { planned: PlannedUse[]; book: BookUse[] } {
  const query = clean(text);
  if (query.length < 2) return { planned: [], book: [] };
  const bySlug = new Map(recipes.map((recipe) => [recipe.slug, recipe]));

  const planned: PlannedUse[] = [];
  const days = weeks.flatMap((week) => week.days).sort((a, b) => a.date.localeCompare(b.date));
  for (const day of days) {
    for (const dish of day.dishes) {
      const recipe = dish.recipe ? bySlug.get(dish.recipe.slug) : undefined;
      if (!recipe) continue;
      const via = has(recipe, query)
        ? null
        : (linked(recipe, bySlug).find((other) => has(other, query))?.title ?? undefined);
      if (via === undefined) continue;
      planned.push({
        date: day.date,
        slug: recipe.slug,
        title: dish.recipe?.title ?? recipe.title,
        via,
        href: recipeHref(dish) ?? `/recept/${recipe.slug}`,
      });
    }
  }

  const book =
    planned.length > 0
      ? []
      : recipes
          .filter((recipe) => has(recipe, query))
          .sort((a, b) => a.title.localeCompare(b.title, "nl"))
          .slice(0, limit)
          .map((recipe) => ({ slug: recipe.slug, title: recipe.title }));
  return { planned, book };
}
