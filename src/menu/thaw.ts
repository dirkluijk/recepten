import type { DishSource, PantryItem } from "./DishPicker.tsx";
import { freeAmount, freezerChangeOfDays, freezerUse } from "./pantry.ts";

/** A freezer dish an editor just put on a day, and how many are left in the freezer after it. */
export interface Thaw {
  date: string;
  id: number;
  left: number | null;
  unit: string | null;
}

type Days = {
  date: string;
  dishes: {
    source: DishSource | { id: number | null; kind: string; amount?: number | null } | null;
  }[];
}[];

const storageKey = "menu-thaw";

export function thawsOf(drafts: Days, saved: Days, pantry: PantryItem[], now: string): Thaw[] {
  const change = freezerChangeOfDays(drafts, saved, now);
  const thaws: Thaw[] = [];
  for (const day of drafts) {
    if (day.date < now) continue;
    const before = freezerUse(saved.find((savedDay) => savedDay.date === day.date)?.dishes ?? []);
    for (const [id, amount] of freezerUse(day.dishes)) {
      if (amount <= (before.get(id) ?? 0)) continue;
      const item = pantry.find((entry) => entry.kind === "freezer" && entry.id === id);
      thaws.push({
        date: day.date,
        id,
        left: item ? freeAmount(item, change) : null,
        unit: item?.unit ?? null,
      });
    }
  }
  return thaws;
}

/** The plan screen navigates away after saving, so it leaves the thaws for the week view. */
export function rememberThaws(thaws: Thaw[]) {
  if (thaws.length === 0) return;
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(thaws));
  } catch {
    // Without storage the week just shows the dishes without thawing.
  }
}

export function takeThaws(): Thaw[] {
  try {
    const raw = sessionStorage.getItem(storageKey);
    sessionStorage.removeItem(storageKey);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as Thaw[]) : [];
  } catch {
    return [];
  }
}
