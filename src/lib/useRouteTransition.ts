import { useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";
import { type Location, useLocation } from "react-router";
import { prefersReducedMotion } from "./motion.ts";

/** How deep a page sits: the list, a recipe or another page, then cooking or editing. */
export function pageDepth(pathname: string): number {
  if (pathname === "/") return 0;
  if (/^\/recept\/[^/]+\/(koken|bewerken)\/?$/.test(pathname)) return 2;
  return 1;
}

export function navDirection(from: string, to: string): "forward" | "back" | "fade" {
  const delta = pageDepth(to) - pageDepth(from);
  return delta > 0 ? "forward" : delta < 0 ? "back" : "fade";
}

let current = 0;

/**
 * Keeps showing the previous location until the browser has taken its View Transition snapshot,
 * then renders the new one. Declarative routing has no viewTransition option, so this does it
 * here. Changes within a page (search params) and browsers without the API switch at once.
 */
export function useRouteTransition(): Location {
  const location = useLocation();
  const [shown, setShown] = useState(location);

  useLayoutEffect(() => {
    if (location.key === shown.key) return;
    const samePage = location.pathname === shown.pathname;
    if (samePage || typeof document.startViewTransition !== "function" || prefersReducedMotion()) {
      setShown(location);
      return;
    }
    const id = ++current;
    const root = document.documentElement;
    root.dataset.nav = navDirection(shown.pathname, location.pathname);
    const transition = document.startViewTransition(() => {
      flushSync(() => setShown(location));
    });
    transition.ready.catch(() => undefined);
    transition.finished.finally(() => {
      if (id === current) delete root.dataset.nav;
    });
  }, [location, shown]);

  return shown;
}
