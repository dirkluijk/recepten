import { useRegisterSW } from "virtual:pwa-register/react";
import { type ReactNode, useEffect, useState } from "react";
import { useBook } from "../data/book.tsx";
import { OfflineContext, type OfflineState, useOnlineStatus } from "./context.ts";
import { prepareOffline, waitForController } from "./prepare.ts";
import { useNewVersion } from "./update.ts";

const updateCheckMs = 60 * 60 * 1000;

/** Looks for a new version every hour and whenever the app comes back to the foreground. */
function checkForUpdates(registration: ServiceWorkerRegistration) {
  const check = () => {
    if (navigator.onLine) void registration.update();
  };
  setInterval(check, updateCheckMs);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") check();
  });
}

export function OfflineProvider({ children }: { children: ReactNode }) {
  useRegisterSW({
    immediate: true,
    onRegisteredSW: (_url, registration) => registration && checkForUpdates(registration),
  });
  const updateAvailable = useNewVersion();
  const book = useBook();
  const online = useOnlineStatus();
  const supported = "serviceWorker" in navigator && "caches" in window;
  const [state, setState] = useState<OfflineState>(supported ? "preparing" : "unsupported");
  const [done, setDone] = useState(0);
  const recipes = book.status === "ready" ? book.recipes : null;

  useEffect(() => {
    if (!supported || !recipes) return;
    let active = true;
    void navigator.storage?.persist?.();
    navigator.serviceWorker.ready
      .then(waitForController)
      .then(() => prepareOffline(recipes, online, (count) => active && setDone(count)))
      .then((ready) => active && setState(ready ? "ready" : "failed"))
      .catch(() => active && setState("failed"));
    return () => {
      active = false;
    };
  }, [supported, recipes, online]);

  // Not shown in the UI; tests and debugging read it from <html data-offline>.
  useEffect(() => {
    document.documentElement.dataset.offline = state;
  }, [state]);

  return (
    <OfflineContext
      value={{
        state,
        online,
        progress: { done, total: recipes?.length ?? 0 },
        update: { available: updateAvailable, apply: () => window.location.reload() },
      }}
    >
      {children}
    </OfflineContext>
  );
}
