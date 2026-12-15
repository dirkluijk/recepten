import { useEffect, useState } from "react";

/**
 * True once a new service worker took over this page. It activates on its own (skipWaiting), so
 * the page still runs the old version until it reloads.
 */
export function useNewVersion(): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    const container = navigator.serviceWorker;
    if (!container) return;
    // The very first install also takes over the page; that is not a new version.
    let current = container.controller;
    const changed = () => {
      if (current) setAvailable(true);
      current = container.controller;
    };
    container.addEventListener("controllerchange", changed);
    return () => container.removeEventListener("controllerchange", changed);
  }, []);
  return available;
}
