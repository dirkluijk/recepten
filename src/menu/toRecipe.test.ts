import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MenuDish } from "../../shared/types.ts";
import { toRecipeHref } from "../pages/MenuPage.tsx";

const idea: MenuDish = {
  recipe: null,
  text: "Khoresh fesenjan",
  url: "https://example.test/fesenjan",
  source: { kind: "idea", id: 3, amount: null },
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-16T10:00:00"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Maak er een recept van", () => {
  it("links an eaten idea to a new recipe with its title and link", () => {
    expect(toRecipeHref(idea, "2026-12-09", new Set())).toBe(
      "/nieuw?titel=Khoresh+fesenjan&link=https%3A%2F%2Fexample.test%2Ffesenjan",
    );
  });

  it("waits until the day has passed and stops once the recipe exists", () => {
    expect(toRecipeHref(idea, "2026-12-16", new Set())).toBeNull();
    expect(toRecipeHref(idea, "2026-12-09", new Set(["khoresh fesenjan"]))).toBeNull();
  });

  it("only applies to ideas", () => {
    const easy: MenuDish = { ...idea, source: { kind: "easy", id: 4, amount: null } };
    expect(toRecipeHref(easy, "2026-12-09", new Set())).toBeNull();
  });
});
