import type { HouseholdMember, MenuDay, MenuWeek } from "./types.ts";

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
