import { createContext, use, useSyncExternalStore } from "react";

export type OfflineState = "unsupported" | "preparing" | "ready" | "failed";

export interface Offline {
  state: OfflineState;
  online: boolean;
  /** Recipes whose data and photo are cached, out of all recipes. */
  progress: { done: number; total: number };
  /** A new version of the app is installed and waits for a reload. */
  update: { available: boolean; apply: () => void };
}

export const OfflineContext = createContext<Offline>({
  state: "unsupported",
  online: true,
  progress: { done: 0, total: 0 },
  update: { available: false, apply: () => {} },
});

function subscribe(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}

export function useOffline(): Offline {
  return use(OfflineContext);
}
