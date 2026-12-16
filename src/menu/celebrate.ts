import { plannedDays } from "../../shared/plan.ts";
import type { MenuDayBody } from "../../shared/schema.ts";
import type { MenuDay, MenuWeek } from "../../shared/types.ts";
import { addWeeks, isoWeekOf } from "../../shared/week.ts";
import { confetti as playConfetti } from "../lib/confetti.ts";
import { prefersReducedMotion } from "../lib/motion.ts";
import { today } from "./format.ts";

type Week = Pick<MenuWeek, "week" | "days" | "household">;

const storageKey = "recepten.confetti";
const remembered = 12;

/** The week as it will be after one day changes, to compare with the week before. */
export function withDay<T extends Week>(menu: T, date: string, patch: Partial<MenuDay>): T {
  return {
    ...menu,
    days: menu.days.map((day) => (day.date === date ? { ...day, ...patch } : day)),
  };
}

/** The week after saving one day's body; only presence and the number of dishes matter here. */
export function withSavedDay<T extends Week>(menu: T, date: string, body: MenuDayBody): T {
  return withDay(menu, date, {
    away: body.away,
    guests: body.guests,
    dishes: body.dishes as unknown as MenuDay["dishes"],
  });
}

/** The week after one more dish on a day, as Zet op het weekmenu does. */
export function withAddedDish<T extends Week>(menu: T, date: string): T {
  const day = menu.days.find((candidate) => candidate.date === date);
  if (!day) return menu;
  const added = { recipe: null, text: "", url: null, source: null };
  return withDay(menu, date, { dishes: [...day.dishes, added] });
}

/** The week after saving all seven days at once, as the planner does. */
export function withSavedWeek<T extends Week>(menu: T, bodies: MenuDayBody[]): T {
  return menu.days.reduce((week, day, index) => {
    const body = bodies[index];
    return body ? withSavedDay(week, day.date, body) : week;
  }, menu);
}

const full = (menu: Pick<MenuWeek, "days" | "household">) => plannedDays(menu) >= 7;

export function weekJustFilled(before: Week, after: Week): boolean {
  return !full(before) && full(after);
}

function celebrated(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(value) ? value.filter((week) => typeof week === "string") : [];
  } catch {
    return [];
  }
}

function remember(week: string) {
  try {
    localStorage.setItem(storageKey, JSON.stringify([...celebrated(), week].slice(-remembered)));
  } catch {
    // Without storage it may play again for this week; that is all.
  }
}

/**
 * Call after a save the user made. Plays one confetti burst when that save filled the last open
 * day of this week or next week, once per week on this device and never with reduced motion.
 */
export function celebrateFilledWeek(
  before: Week,
  after: Week,
  {
    now = today(),
    reduced = prefersReducedMotion(),
    confetti = playConfetti,
  }: { now?: string; reduced?: boolean; confetti?: () => void } = {},
): boolean {
  const thisWeek = isoWeekOf(now);
  if (after.week !== thisWeek && after.week !== addWeeks(thisWeek, 1)) return false;
  if (reduced || !weekJustFilled(before, after)) return false;
  if (celebrated().includes(after.week)) return false;
  remember(after.week);
  confetti();
  return true;
}
