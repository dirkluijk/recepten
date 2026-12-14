import { useEffect, useState } from "react";

/** Phones only: from 720 px up the day sheet keeps its layout while you type. */
export const narrowQuery = "(max-width: 719px)";

export function isNarrow(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(narrowQuery).matches;
}

/**
 * The part of the screen above the keyboard, as CSS custom properties for the day sheet. Without
 * visualViewport (older browsers, tests) the sheet falls back to the full dynamic viewport height.
 */
export function useVisibleViewport(active: boolean): Record<string, string> | undefined {
  const [area, setArea] = useState<{ top: number; height: number } | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) {
      setArea(null);
      return;
    }
    const update = () => setArea({ top: viewport.offsetTop, height: viewport.height });
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, [active]);

  if (!area) return undefined;
  return { "--visible-top": `${area.top}px`, "--visible-height": `${area.height}px` };
}

/** "Dirk, Mira", "Dirk" or "Niemand thuis", and "Geen gasten", "1 gast" or "3 gasten". */
export function presenceLabels(
  household: { id: string; name: string }[],
  away: string[],
  guests: number,
): [string, string] {
  const home = household.filter((member) => !away.includes(member.id)).map((m) => m.name);
  const who = home.length > 0 ? home.join(", ") : "Niemand thuis";
  const visitors = guests === 0 ? "Geen gasten" : `${guests} ${guests === 1 ? "gast" : "gasten"}`;
  return [who, visitors];
}
