import type { MouseEvent } from "react";
import { type NavigationType, useLocation, useNavigate } from "react-router";

interface Entry {
  key: string;
  pathname: string;
}

/**
 * The in-app way back, kept next to the browser history: for every location the one before it.
 * A replace takes over the place of what it replaced, so it mirrors the browser's own stack.
 */
export function createTrail() {
  const before = new Map<string, Entry>();
  const pages = new Map<string, string>();

  return {
    record(type: `${NavigationType}`, from: Entry, to: Entry) {
      pages.set(from.key, from.pathname);
      pages.set(to.key, to.pathname);
      if (type === "PUSH") before.set(to.key, from);
      else if (type === "REPLACE") {
        const earlier = before.get(from.key);
        if (earlier) before.set(to.key, earlier);
      }
    },

    /**
     * How many steps back lead to another page, skipping entries of the same page (a recipe
     * before it was edited, a cook mode left with Stop). Null when nothing in the app is before it:
     * a shared link, a push message or a page opened directly.
     */
    stepsBack(key: string, pathname: string): number | null {
      let steps = 0;
      let current = before.get(key);
      while (current) {
        steps += 1;
        if (current.pathname !== pathname) return steps;
        current = before.get(current.key);
      }
      return null;
    },
  };
}

export const trail = createTrail();

/** Goes back to where you came from in the app, with its scroll position, or else to `fallback`. */
export function useBack(fallback: string): () => void {
  const location = useLocation();
  const navigate = useNavigate();
  return () => {
    const steps = trail.stepsBack(location.key, location.pathname);
    if (steps !== null) navigate(-steps);
    else navigate(fallback, { replace: true });
  };
}

/** For a back link: keeps the fallback as its href and goes back in the app when it can. */
export function useBackClick(fallback: string): (event: MouseEvent<HTMLAnchorElement>) => void {
  const back = useBack(fallback);
  return (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    back();
  };
}
