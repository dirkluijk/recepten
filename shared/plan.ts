import type { HouseholdMember, MenuDay, MenuWeek, Servings } from "./types.ts";

// Shared by the week menu's 'Plan volgende week' bar and the Wednesday push (worker), so the two
// always agree on whether a week still needs planning.

export function eaters(
  day: Pick<MenuDay, "away" | "guests">,
  household: HouseholdMember[],
): number {
  const home = household.filter((member) => !day.away.includes(member.id)).length;
  return home + day.guests;
}

export function nobodyHome(day: Pick<MenuDay, "away" | "guests">, household: HouseholdMember[]) {
  return eaters(day, household) === 0;
}

/** Days with a dish or with nobody home; a week with fewer than 7 still needs planning. */
export function plannedDays(menu: Pick<MenuWeek, "days" | "household">): number {
  return menu.days.filter((day) => day.dishes.length > 0 || nobodyHome(day, menu.household)).length;
}

/**
 * The number a planned dish is made for (TASK-119): its own number when it has one; else the
 * day's eaters when they are more than the recipe's upper bound, so guests scale it up and nothing
 * scales it down; else null, the recipe as written. Null too for a recipe without servings or a
 * day with nobody home.
 */
export function effectiveServings(
  recipe: Servings | null,
  own: number | null,
  dayEaters: number,
): number | null {
  if (own !== null) return own;
  if (!recipe || dayEaters <= 0) return null;
  return dayEaters > (recipe.max ?? recipe.min) ? dayEaters : null;
}
