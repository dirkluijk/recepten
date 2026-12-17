import type { ChapterMoment } from "../../shared/schema.ts";
import type { MenuIdea, MenuWeek } from "../../shared/types.ts";
import { addDays } from "../../shared/week.ts";

export const rollMoments = [
  ["maaltijd", "Maaltijd"],
  ["toetje", "Toetje"],
  ["drankje", "Drankje"],
] as const;

export type RollMoment = (typeof rollMoments)[number][0];

/** How long a recipe sits out after it was eaten. */
export const recentDays = 21;

export type SurpriseItem =
  | {
      kind: "recipe";
      key: string;
      weight: number;
      recipe: { slug: string; title: string; chapter: string };
      lastEaten: string | null;
    }
  | { kind: "idea" | "easy"; key: string; weight: number; idea: MenuIdea };

/** Recipe slugs that are on the menu in these weeks. */
export function plannedRecipes(weeks: MenuWeek[]): Set<string> {
  const slugs = new Set<string>();
  for (const week of weeks) {
    for (const day of week.days) {
      for (const dish of day.dishes) if (dish.recipe) slugs.add(dish.recipe.slug);
    }
  }
  return slugs;
}

/**
 * Everything the dice can land on: recipes that are not planned this or next week and not eaten in
 * the last three weeks (never eaten ones count double), and ideas and easy dishes that are not
 * planned. Easy dishes have no eaten history, so only planning keeps them out. Only recipes from
 * chapters of the chosen moment take part; ideas and easy dishes count as a meal, except a recipe
 * on Ideetjes, which counts for the moment of its chapter.
 */
export function candidatesFor({
  recipes,
  lastEaten,
  planned,
  ideas,
  now,
  moment = "maaltijd",
  moments = {},
}: {
  recipes: { slug: string; title: string; chapter: string }[];
  lastEaten: Record<string, string>;
  planned: Set<string>;
  ideas: MenuIdea[];
  now: string;
  moment?: RollMoment;
  moments?: Record<string, ChapterMoment>;
}): SurpriseItem[] {
  const cutoff = addDays(now, -recentDays);
  // A recipe on Ideetjes takes part as that idea, not twice.
  const onList = new Set(ideas.flatMap((idea) => (idea.recipe ? [idea.recipe.slug] : [])));
  const fromBook: SurpriseItem[] = recipes
    .filter((recipe) => (moments[recipe.chapter] ?? "maaltijd") === moment)
    .filter((recipe) => !onList.has(recipe.slug))
    .filter((recipe) => !planned.has(recipe.slug))
    .filter((recipe) => !lastEaten[recipe.slug] || (lastEaten[recipe.slug] ?? "") < cutoff)
    .map((recipe) => ({
      kind: "recipe",
      key: `recipe:${recipe.slug}`,
      weight: lastEaten[recipe.slug] ? 1 : 2,
      recipe,
      lastEaten: lastEaten[recipe.slug] ?? null,
    }));
  const fromLists: SurpriseItem[] = ideas
    .filter((idea) => (idea.recipe?.moment ?? "maaltijd") === moment && !idea.planned)
    .map((idea) => ({ kind: idea.kind, key: `${idea.kind}:${idea.id}`, weight: 1, idea }));
  return [...fromBook, ...fromLists];
}

/** A weighted pick that skips the last few picks while anything else is left. */
export function pickOne<T extends { key: string; weight: number }>(
  items: T[],
  recent: string[],
  random: () => number = Math.random,
): T | null {
  const fresh = items.filter((item) => !recent.includes(item.key));
  const pool = fresh.length > 0 ? fresh : items;
  const total = pool.reduce((sum, item) => sum + item.weight, 0);
  if (total === 0) return null;
  let at = random() * total;
  for (const item of pool) {
    at -= item.weight;
    if (at < 0) return item;
  }
  return pool[pool.length - 1] ?? null;
}
