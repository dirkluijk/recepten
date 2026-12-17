import type { ChapterMoment } from "../../shared/schema.ts";
import type { PantryItem, PickedDish } from "./DishPicker.tsx";
import type { RollMoment } from "./surprise.ts";

export type Source = "recipes" | "freezer" | "ideas";

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

const matches = (text: string, query: string) => normalize(text).includes(normalize(query.trim()));

/** The recipes of one moment, optionally one chapter, matching the search on their title. */
export function browseRecipes<T extends { slug: string; title: string; chapter: string }>(
  recipes: T[],
  moments: Record<string, ChapterMoment>,
  filter: { moment: RollMoment; chapter: string | null; query: string },
): T[] {
  return recipes.filter(
    (recipe) =>
      (moments[recipe.chapter] ?? "maaltijd") === filter.moment &&
      (!filter.chapter || recipe.chapter === filter.chapter) &&
      matches(recipe.title, filter.query),
  );
}

/** Vriezer or Ideetjes (ideas and easy dishes together), matching the search. */
export function listItems(pantry: PantryItem[], source: Source, query: string): PantryItem[] {
  return pantry.filter(
    (item) =>
      (source === "freezer" ? item.kind === "freezer" : item.kind !== "freezer") &&
      matches(item.text, query),
  );
}

export function dishKey(dish: PickedDish): string {
  if (dish.recipe) return `recipe:${dish.recipe.slug}`;
  if (dish.source) return `${dish.source.kind}:${dish.source.id}`;
  return `text:${dish.text}`;
}

export function pantryDish(item: PantryItem): PickedDish {
  return {
    recipe: item.recipe ?? null,
    text: item.recipe?.title ?? item.text,
    url: item.recipe ? null : item.url,
    source: {
      kind: item.kind,
      id: item.id,
      amount: item.kind === "freezer" && item.count != null ? 1 : null,
    },
  };
}
