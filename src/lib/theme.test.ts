import { afterEach, describe, expect, it } from "vitest";
import { applyTheme, readTheme, saveTheme, themeKey } from "./theme.ts";

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  document.head.innerHTML = "";
});

describe("theme", () => {
  it("follows the system until a choice is made", () => {
    expect(readTheme()).toBe("system");
    applyTheme(readTheme());
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("remembers a manual choice and pins it on the root", () => {
    saveTheme("dark");
    expect(localStorage.getItem(themeKey)).toBe("dark");
    expect(readTheme()).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("forgets the choice when going back to the system", () => {
    saveTheme("light");
    saveTheme("system");
    expect(localStorage.getItem(themeKey)).toBeNull();
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("ignores an unknown stored value", () => {
    localStorage.setItem(themeKey, "sepia");
    expect(readTheme()).toBe("system");
  });

  it("keeps the browser chrome colour in step with the choice", () => {
    document.head.innerHTML =
      '<meta name="theme-color" media="(prefers-color-scheme: light)" content="" />' +
      '<meta name="theme-color" media="(prefers-color-scheme: dark)" content="" />';
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    applyTheme("dark");
    expect(metas.map((meta) => meta.content)).toEqual(["#16130f", "#16130f"]);
    applyTheme("system");
    expect(metas.map((meta) => meta.content)).toEqual(["#fbf7f0", "#16130f"]);
  });
});
