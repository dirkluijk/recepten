import { useEffect, useState } from "react";
import { fetchFreezer, fetchIdeas, fetchLastEaten } from "./api.ts";
import type { DishSource, PantryItem } from "./DishPicker.tsx";
import { today } from "./format.ts";

/**
 * Inspiratie and Vriezer as suggestions for the dish picker. Items set aside for one person are
 * not dinner for the household, so they are left out. Without the lists the picker still works.
 */
export function usePantry(): PantryItem[] {
  const [pantry, setPantry] = useState<PantryItem[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([fetchIdeas().catch(() => []), fetchFreezer().catch(() => [])]).then(
      ([ideas, freezer]) => {
        if (!active || !Array.isArray(ideas) || !Array.isArray(freezer)) return;
        setPantry([
          ...freezer
            .filter((item) => item.forWhom === null)
            .map((item) => ({
              kind: "freezer" as const,
              id: item.id,
              text: item.name,
              url: null,
              detail: null,
              count: item.count,
              unit: item.unit,
              plannedAmount: item.plannedAmount ?? 0,
            })),
          ...ideas.map((idea) => ({
            kind: idea.kind,
            id: idea.id,
            text: idea.text,
            url: idea.url,
            detail: null,
            recipe: idea.recipe && { slug: idea.recipe.slug, title: idea.recipe.title },
          })),
        ]);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  return pantry;
}

/** When each recipe was last eaten, by slug, to show next to recipes in the dish picker. */
export function useLastEaten(): Record<string, string> {
  const [eaten, setEaten] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    fetchLastEaten(today())
      .then((loaded) => {
        if (active && loaded && typeof loaded === "object" && !Array.isArray(loaded)) {
          setEaten(loaded);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return eaten;
}

/** How many of each freezer item a set of dishes uses, by item id. */
export function freezerUse(
  dishes: {
    source: DishSource | { id: number | null; kind: string; amount?: number | null } | null;
  }[],
): Map<number, number> {
  const use = new Map<number, number>();
  for (const dish of dishes) {
    if (dish.source?.kind !== "freezer" || !dish.source.id) continue;
    use.set(dish.source.id, (use.get(dish.source.id) ?? 0) + (dish.source.amount ?? 1));
  }
  return use;
}

/** What an editor adds on top of the saved menu: the drafts' use minus what the saved days used. */
export function freezerChange(
  drafts: Parameters<typeof freezerUse>[0],
  saved: Parameters<typeof freezerUse>[0],
): Map<number, number> {
  const change = freezerUse(drafts);
  for (const [id, amount] of freezerUse(saved)) change.set(id, (change.get(id) ?? 0) - amount);
  return change;
}

/**
 * The same for whole days. On a day before today, an item the saved day already had was taken
 * off the count by the freezer list, so removing or changing it there frees or uses nothing. An
 * item new to such a day is used: the next settlement takes it off the count.
 */
export function freezerChangeOfDays(
  drafts: { date: string; dishes: Parameters<typeof freezerUse>[0] }[],
  saved: { date: string; dishes: Parameters<typeof freezerUse>[0] }[],
  now: string,
): Map<number, number> {
  const from = (days: typeof drafts) =>
    days.filter((day) => day.date >= now).flatMap((day) => day.dishes);
  const change = freezerChange(from(drafts), from(saved));
  for (const draft of drafts) {
    if (draft.date >= now) continue;
    const settled = freezerUse(saved.find((day) => day.date === draft.date)?.dishes ?? []);
    for (const [id, amount] of freezerUse(draft.dishes)) {
      if (!settled.has(id)) change.set(id, (change.get(id) ?? 0) + amount);
    }
  }
  return change;
}

/** How many of a freezer item are still free, or null for an item without a count. */
export function freeAmount(item: PantryItem, change: Map<number, number>): number | null {
  if (item.kind !== "freezer" || item.count == null) return null;
  return item.count - (item.plannedAmount ?? 0) - (change.get(item.id) ?? 0);
}

const amountLabel = (count: number, unit: string | null | undefined) =>
  `${count}${unit ? ` ${unit}` : ""}`;

/**
 * The pantry as the dish picker shows it: a freezer item says how much is planned
 * ("gepland 1 van 2") or how much there is ("2 porties"), and is left out once all of it is planned.
 */
export function pickerPantry(pantry: PantryItem[], change: Map<number, number>): PantryItem[] {
  return pantry.flatMap((item) => {
    const free = freeAmount(item, change);
    if (free === null || item.count == null) return [item];
    if (free <= 0) return [];
    const planned = item.count - free;
    return [
      {
        ...item,
        detail:
          planned > 0 ? `gepland ${planned} van ${item.count}` : amountLabel(item.count, item.unit),
      },
    ];
  });
}
