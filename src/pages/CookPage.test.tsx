import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import type { Chapter } from "../../shared/types.ts";
import { chapters, labels, linkedRecipes, recipes, renderApp, units } from "../test/render.tsx";

const ticks = () =>
  within(screen.getByRole("main"))
    .getAllByRole("button", { pressed: false })
    .concat(within(screen.getByRole("main")).queryAllByRole("button", { pressed: true }))
    .map((button) => button.textContent?.trim());

beforeEach(() => localStorage.clear());

describe("CookPage", () => {
  it("starts with everything to set out, scaled to the chosen servings", () => {
    renderApp("/recept/kip-uit-de-oven/koken?p=6");

    expect(screen.getByRole("heading", { level: 1, name: "Kip uit de oven" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "Zet klaar" })).toBeDefined();
    expect(ticks()).toContain("1030 gkippendijen");
    expect(screen.getByRole("button", { name: "Begin bij stap 1" })).toBeDefined();
  });

  it("shows one step at a time with the ingredients it needs", async () => {
    renderApp("/recept/tomatenpasta-met-basilicum/koken");

    await userEvent.click(screen.getByRole("button", { name: "Begin bij stap 1" }));
    expect(screen.getByText("Kook de spaghetti volgens de verpakking.")).toBeDefined();
    expect(screen.getByText("1").closest("p")?.textContent).toBe("1 van 4");
    expect(screen.getByRole("heading", { name: "Nodig in deze stap" })).toBeDefined();
    expect(ticks()).toEqual(["200 gspaghetti"]);

    await userEvent.click(screen.getByRole("button", { name: /Volgende/ }));
    expect(
      screen.getByText("Bak de knoflook kort in de olijfolie en voeg de tomaten toe."),
    ).toBeDefined();
    expect(ticks()).toEqual(["400 gtomaten in blik", "2 tenenknoflook", "1-2 elolijfolie"]);

    await userEvent.click(screen.getByRole("button", { name: "Vorige stap" }));
    expect(screen.getByText("Kook de spaghetti volgens de verpakking.")).toBeDefined();
  });

  it("keeps ticks and the current step when the page loads again", async () => {
    const { unmount } = renderApp("/recept/tomatenpasta-met-basilicum/koken");
    await userEvent.click(screen.getByRole("button", { name: /spaghetti/ }));
    await userEvent.click(screen.getByRole("button", { name: "Begin bij stap 1" }));
    unmount();

    renderApp("/recept/tomatenpasta-met-basilicum/koken");
    expect(screen.getByText("Kook de spaghetti volgens de verpakking.")).toBeDefined();
    expect(screen.getByRole("button", { name: /spaghetti/ }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("finishes on the last step and goes back to the recipe", async () => {
    renderApp("/recept/kruidenyoghurtsaus/koken");

    await userEvent.click(screen.getByRole("button", { name: "Begin bij stap 1" }));
    await userEvent.click(screen.getByRole("button", { name: /Volgende/ }));
    await userEvent.click(screen.getByRole("button", { name: /Klaar/ }));

    expect(screen.getByRole("heading", { level: 1, name: "Kruidenyoghurtsaus" })).toBeDefined();
    expect(Object.keys(localStorage).filter((key) => !key.startsWith("install-"))).toEqual([]);
  });

  it("links an ingredient that has its own recipe, next to its tick", () => {
    renderApp("/recept/linzencurry/koken", {
      status: "ready",
      chapters,
      labels,
      units,
      recipes: linkedRecipes,
    });
    const link = screen.getByRole("link", { name: "Recept: Kruidenyoghurtsaus" });
    expect(link.getAttribute("href")).toBe("/recept/kruidenyoghurtsaus");
    expect(link.closest("button")).toBeNull();
  });

  it("lists all ingredients on request", async () => {
    renderApp("/recept/appeltaartje/koken");
    await userEvent.click(screen.getByRole("button", { name: "Begin bij stap 1" }));

    await userEvent.click(screen.getByRole("button", { name: "Alle ingrediënten" }));
    const sheet = screen.getByRole("dialog", { name: "Alle ingrediënten" });
    expect(within(sheet).getAllByRole("button", { pressed: false })).toHaveLength(7);
  });

  it("is reached from the recipe page with the servings", async () => {
    renderApp("/recept/kip-uit-de-oven?p=6");

    const start = screen.getByRole("link", { name: "Start koken" });
    expect(start.getAttribute("href")).toBe("/recept/kip-uit-de-oven/koken?p=6");
  });

  it("follows the chapter's mode in the button and in cook mode", async () => {
    renderApp("/recept/gemberlimonade");
    await userEvent.click(screen.getByRole("link", { name: "Start mixen" }));
    expect(screen.getByRole("button", { name: "Stop met mixen" })).toBeDefined();
  });

  it("falls back to a neutral button for a chapter without a mode", () => {
    const withoutMode = chapters.map(({ mode: _mode, ...chapter }) => chapter) as Chapter[];
    renderApp("/recept/kip-uit-de-oven", {
      status: "ready",
      chapters: withoutMode,
      labels,
      units,
      recipes,
    });
    expect(screen.getByRole("link", { name: "Aan de slag" })).toBeDefined();
  });
});
