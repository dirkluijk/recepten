import { afterEach, describe, expect, it } from "vitest";
import html from "../../index.html?raw";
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

  it("tells the browser which colour scheme the page handles", () => {
    document.head.innerHTML = '<meta name="color-scheme" content="light dark" />';
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    applyTheme("dark");
    expect(meta?.content).toBe("dark");
    applyTheme("light");
    expect(meta?.content).toBe("light");
    applyTheme("system");
    expect(meta?.content).toBe("light dark");
  });
});

describe("index.html", () => {
  it("lets the page reach under the system bars so safe-area insets apply", () => {
    expect(html).toMatch(/name="viewport" content="[^"]*viewport-fit=cover/);
  });

  it("declares light and dark support before any style loads", () => {
    expect(html).toContain('<meta name="color-scheme" content="light dark" />');
  });

  it("pins a manual theme, its colour scheme and chrome colour before the first paint", () => {
    const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? "";
    document.head.innerHTML =
      '<meta name="color-scheme" content="light dark" />' +
      '<meta name="theme-color" media="(prefers-color-scheme: light)" content="#FBF7F0" />' +
      '<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#16130F" />';
    localStorage.setItem(themeKey, "dark");
    new Function(script)();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.content).toBe(
      "dark",
    );
    const colors = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map(
      (meta) => meta.content.toLowerCase(),
    );
    expect(colors).toEqual(["#16130f", "#16130f"]);
  });
});
