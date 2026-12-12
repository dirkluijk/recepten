import { useRegisterSW } from "virtual:pwa-register/react";
import { type ReactNode, useEffect, useState } from "react";
import { useBook } from "../data/book.tsx";
import { OfflineContext, type OfflineState, useOnlineStatus } from "./context.ts";
import { prepareOffline, waitForController } from "./prepare.ts";

export function OfflineProvider({ children }: { children: ReactNode }) {
  useRegisterSW({ immediate: true });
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

  return (
    <OfflineContext value={{ state, online, progress: { done, total: recipes?.length ?? 0 } }}>
      {children}
    </OfflineContext>
  );
}
