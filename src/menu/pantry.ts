import { useEffect, useState } from "react";
import { fetchFreezer, fetchIdeas, fetchLastEaten } from "./api.ts";
import type { PantryItem } from "./DishPicker.tsx";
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
              detail:
                item.count === null ? null : `${item.count}${item.unit ? ` ${item.unit}` : ""}`,
            })),
          ...ideas.map((idea) => ({
            kind: idea.kind,
            id: idea.id,
            text: idea.text,
            url: idea.url,
            detail: null,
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
