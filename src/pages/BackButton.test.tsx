import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { chapters, labels, linkedRecipes, renderApp, units } from "../test/render.tsx";

const book = { status: "ready" as const, chapters, labels, units, recipes: linkedRecipes };

describe("back on a recipe", () => {
  it("goes back to the recipe it came from", async () => {
    renderApp("/recept/linzencurry", book);
    await userEvent.click(screen.getByRole("link", { name: "rode linzen" }));
    expect(screen.getByRole("heading", { level: 1, name: "Kruidenyoghurtsaus" })).toBeDefined();

    await userEvent.click(screen.getByRole("link", { name: "Terug" }));
    expect(screen.getByRole("heading", { level: 1, name: "Linzencurry" })).toBeDefined();
  });

  it("goes back to the list when the recipe was opened directly", async () => {
    renderApp("/recept/linzencurry", book);
    const back = screen.getByRole("link", { name: "Terug" });
    expect(back.getAttribute("href")).toBe("/");
    await userEvent.click(back);
    expect(screen.queryByRole("heading", { level: 1, name: "Linzencurry" })).toBeNull();
    expect(screen.getByRole("searchbox")).toBeDefined();
  });

  it("goes back to the book after a recipe was opened from it", async () => {
    renderApp("/", book);
    await userEvent.click(
      screen.getAllByRole("link", { name: /Kip uit de oven/ })[0] as HTMLElement,
    );
    await userEvent.click(screen.getByRole("link", { name: "Terug" }));
    expect(screen.getByRole("searchbox")).toBeDefined();
  });
});

describe("back from cook mode", () => {
  it("returns to the recipe page it was started from", async () => {
    renderApp("/recept/linzencurry/koken", book);
    await userEvent.click(screen.getByRole("button", { name: /^Stop met / }));
    expect(screen.getByRole("heading", { level: 1, name: "Linzencurry" })).toBeDefined();
    // Opened directly: back on the recipe goes to the list, not to cook mode.
    await userEvent.click(screen.getByRole("link", { name: "Terug" }));
    expect(screen.getByRole("searchbox")).toBeDefined();
  });

  it("does not lead back into cook mode after cooking", async () => {
    renderApp("/", book);
    await userEvent.click(screen.getAllByRole("link", { name: /Linzencurry/ })[0] as HTMLElement);
    await userEvent.click(screen.getByRole("link", { name: /^Start / }));
    await userEvent.click(screen.getByRole("button", { name: /^Stop met / }));
    expect(screen.getByRole("heading", { level: 1, name: "Linzencurry" })).toBeDefined();
    await userEvent.click(screen.getByRole("link", { name: "Terug" }));
    expect(screen.getByRole("searchbox")).toBeDefined();
  });
});
