import { useCallback, useState } from "react";
import { addWeeks, isoWeekOf } from "../../shared/week.ts";
import { today } from "./format.ts";

// Ticking off happens in the shop, on one phone (TASK-93): the ticks stay on this device, per
// week, under the lines' keys, which are stable within a week.
const storageKey = "recepten.shopping.ticked";

type Stored = Record<string, string[]>;

function read(): Stored {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function write(stored: Stored) {
  // Weeks long gone are dropped, so the storage does not grow.
  const oldest = addWeeks(isoWeekOf(today()), -2);
  const kept = Object.fromEntries(
    Object.entries(stored).filter(([week, keys]) => week >= oldest && keys.length > 0),
  );
  try {
    localStorage.setItem(storageKey, JSON.stringify(kept));
  } catch {
    // Private mode or a full storage: the ticks then last as long as the page.
  }
}

export function useTicks(week: string): [Set<string>, (key: string) => void] {
  const [stored, setStored] = useState<Stored>(read);
  const ticked = new Set(stored[week] ?? []);

  const toggle = useCallback(
    (key: string) => {
      setStored((current) => {
        const keys = new Set(current[week] ?? []);
        if (keys.has(key)) keys.delete(key);
        else keys.add(key);
        const next = { ...current, [week]: [...keys] };
        write(next);
        return next;
      });
    },
    [week],
  );

  return [ticked, toggle];
}
