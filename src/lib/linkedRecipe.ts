import type { Chapter, Ingredient, Recipe } from "../../shared/types.ts";

/** The recipe an ingredient row links to, while it is in the book (TASK-90). */
export function linkedRecipe(ingredient: Ingredient, recipes: Recipe[]): Recipe | null {
  if (!ingredient.recipe) return null;
  return recipes.find((recipe) => recipe.slug === ingredient.recipe) ?? null;
}

/** "3·1": the page code of a recipe in the printed book, or null without a number. */
export function pageCode(recipe: Recipe, chapters: Chapter[]): string | null {
  const chapter = chapters.find((candidate) => candidate.slug === recipe.chapter);
  return chapter && recipe.number !== null ? `${chapter.position}·${recipe.number}` : null;
}
