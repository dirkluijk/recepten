import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { chapters, recipes, renderApp } from "../test/render.tsx";

describe("BookPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("has a cover, a table of contents and every recipe per chapter", () => {
    renderApp("/boek");

    expect(screen.getByRole("heading", { level: 1, name: "Ons receptenboek" })).toBeDefined();
    const toc = screen.getByRole("navigation", { name: "Inhoud" });
    for (const chapter of chapters) {
      expect(within(toc).getByText(chapter.name)).toBeDefined();
    }
    expect(
      within(toc)
        .getByRole("link", { name: /Kip uit de oven/ })
        .getAttribute("href"),
    ).toBe("#recept-kip-uit-de-oven");
    expect(within(toc).getByRole("link", { name: /Kip uit de oven/ }).textContent).toContain("1·2");

    const titlePages = screen.getAllByRole("heading", { level: 2, name: /^\d{2} / });
    expect(titlePages.map((heading) => heading.textContent)).toEqual([
      "01 Hoofdgerechten",
      "02 Soepen",
      "03 Sauzen",
      "04 Desserts",
      "05 Dranken",
    ]);
    expect(document.querySelectorAll(".print-recipe")).toHaveLength(recipes.length);
  });

  it("keeps the chapter order and the recipe numbers", () => {
    renderApp("/boek");

    const titles = [...document.querySelectorAll(".print-recipe .paper-title")].map(
      (title) => title.textContent,
    );
    expect(titles.slice(0, 4)).toEqual([
      "Tomatenpasta met basilicum",
      "Kip uit de oven",
      "Linzencurry",
      "Pompoensoep",
    ]);
  });

  it("prints with one button", async () => {
    const print = vi.fn();
    vi.stubGlobal("print", print);
    renderApp("/boek");

    await userEvent.click(screen.getByRole("button", { name: "Hele boek afdrukken" }));

    expect(print).toHaveBeenCalledOnce();
  });

  it("is reachable from the overview", () => {
    renderApp("/");

    expect(screen.getByRole("link", { name: "Hele boek afdrukken" }).getAttribute("href")).toBe(
      "/boek",
    );
  });

  it("shows one recipe page for the PDF of that recipe", () => {
    renderApp("/boek?recept=kip-uit-de-oven&p=6");

    expect(document.querySelectorAll(".print-recipe")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Kip uit de oven" })).toBeDefined();
    expect(screen.getByText("6 personen")).toBeDefined();
    expect(screen.queryByRole("navigation", { name: "Inhoud" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Hele boek afdrukken" })).toBeNull();
  });

  it("offers the book as PDF", () => {
    renderApp("/boek");

    expect(screen.getByRole("button", { name: "Download PDF" })).toBeDefined();
  });
});
