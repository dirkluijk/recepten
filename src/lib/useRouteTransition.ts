import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { type Location, type NavigationType, useLocation, useNavigationType } from "react-router";
import { trail } from "./back.ts";
import { prefersReducedMotion } from "./motion.ts";
import { restoreScroll } from "./restoreScroll.ts";

/** How deep a page sits: the list, a recipe or another page, then cooking, editing or a page inside Mijn. */
export function pageDepth(pathname: string): number {
  if (pathname === "/") return 0;
  if (/^\/recept\/[^/]+\/(koken|bewerken)\/?$/.test(pathname)) return 2;
  if (/^\/beheer\/[^/]+\/?$/.test(pathname) || pathname === "/account") return 2;
  return 1;
}

export function navDirection(from: string, to: string): "forward" | "back" | "fade" {
  const delta = pageDepth(to) - pageDepth(from);
  return delta > 0 ? "forward" : delta < 0 ? "back" : "fade";
}

let current = 0;

// The router does not restore scroll positions (that needs a data router), and the browser's own
// restoration runs before the new page is rendered. So the app does it: a new page starts at the
// top, back and forward return to the position the page had.
if (typeof history !== "undefined") history.scrollRestoration = "manual";
const positions = new Map<string, number>();

/** Where to scroll for a new location; null keeps the position (a change within the page). */
export function scrollTarget(
  type: `${NavigationType}`,
  samePage: boolean,
  saved: number | undefined,
): number | null {
  if (samePage) return null;
  return type === "POP" ? (saved ?? 0) : 0;
}

/**
 * Keeps showing the previous location until the browser has taken its View Transition snapshot,
 * then renders the new one. Declarative routing has no viewTransition option, so this does it
 * here. Changes within a page (search params) and browsers without the API switch at once.
 */
export function useRouteTransition(): Location {
  const location = useLocation();
  const type = useNavigationType();
  const [shown, setShown] = useState(location);
  const pendingScroll = useRef<{ key: string; top: number } | null>(null);

  // Runs inside the switch to the new page, so a View Transition snapshots it at the right place.
  useLayoutEffect(() => {
    const pending = pendingScroll.current;
    if (pending?.key !== shown.key) return;
    pendingScroll.current = null;
    restoreScroll(pending.top);
  }, [shown]);

  useLayoutEffect(() => {
    if (location.key === shown.key) return;
    trail.record(type, shown, location);
    const samePage = location.pathname === shown.pathname;
    positions.set(shown.key, window.scrollY);
    const top = scrollTarget(type, samePage, positions.get(location.key));
    pendingScroll.current = top === null ? null : { key: location.key, top };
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
  }, [location, shown, type]);

  return shown;
}
