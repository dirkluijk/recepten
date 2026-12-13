import { useEffect, useSyncExternalStore } from "react";

// Forms with unsaved input outside the editor routes (the rows on the Mijn page, an AI photo
// candidate) hold the update prompt, because reloading would throw that input away.
let holds = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function change(delta: number) {
  holds += delta;
  for (const listener of listeners) listener();
}

export function isUpdateHeld(): boolean {
  return holds > 0;
}

/** Holds the update prompt while `active` is true. */
export function useHoldUpdate(active: boolean) {
  useEffect(() => {
    if (!active) return;
    change(1);
    return () => change(-1);
  }, [active]);
}

export function useUpdateHeld(): boolean {
  return useSyncExternalStore(subscribe, isUpdateHeld);
}
