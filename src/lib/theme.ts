export type ThemeChoice = "system" | "light" | "dark";

export const themeKey = "recepten.theme";

const themeColors = { light: "#fbf7f0", dark: "#16130f" } as const;

export function readTheme(): ThemeChoice {
  try {
    const stored = localStorage.getItem(themeKey);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

/**
 * Pins the choice on <html> and keeps the browser in step with it: the color-scheme meta stops
 * forced dark modes (Samsung Internet, Chrome on Android) from darkening the page again, and
 * theme-color colours the browser and system bars.
 */
export function applyTheme(choice: ThemeChoice, root: HTMLElement = document.documentElement) {
  if (choice === "system") {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = choice;
  }
  const scheme = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (scheme) scheme.content = choice === "system" ? "light dark" : choice;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const scheme = (meta.getAttribute("media") ?? "").includes("dark") ? "dark" : "light";
    meta.content = themeColors[choice === "system" ? scheme : choice];
  }
}

export function saveTheme(choice: ThemeChoice) {
  try {
    if (choice === "system") {
      localStorage.removeItem(themeKey);
    } else {
      localStorage.setItem(themeKey, choice);
    }
  } catch {
    // Private mode without storage: the choice still applies for this visit.
  }
  applyTheme(choice);
}
