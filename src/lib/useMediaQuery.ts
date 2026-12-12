import { useSyncExternalStore } from "react";

export const desktopQuery = "(min-width: 1080px)";

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (callback) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener("change", callback);
      return () => list?.removeEventListener("change", callback);
    },
    () => window.matchMedia?.(query).matches ?? false,
    () => false,
  );
}
