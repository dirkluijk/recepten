import { createContext, use, useSyncExternalStore } from "react";

export type OfflineState = "unsupported" | "preparing" | "ready" | "failed";

export interface Offline {
  state: OfflineState;
  online: boolean;
}

export const OfflineContext = createContext<Offline>({ state: "unsupported", online: true });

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
