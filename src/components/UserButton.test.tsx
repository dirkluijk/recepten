import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderApp } from "../test/render.tsx";

describe("personal place", () => {
  it("shows the editor's initial in the top bar and the tab", () => {
    renderApp("/", undefined, { editor: "editor", firstName: "Mira" });

    const button = document.querySelector(".user-button") as HTMLElement;
    expect(button.getAttribute("aria-label")).toBe("Mijn menu");
    expect(button.getAttribute("aria-haspopup")).toBe("true");
    expect(button.textContent).toBe("M");
    expect(screen.getByRole("button", { name: "Mijn" }).textContent).toContain("M");
  });

  it("offers Inloggen in the top bar when signed out", async () => {
    const requestEdit = vi.fn();
    renderApp("/", undefined, { requestEdit });

    await userEvent.click(screen.getByRole("button", { name: "Inloggen" }));
    expect(requestEdit).toHaveBeenCalledWith("/beheer");
  });

  it("names the personal place after the editor", () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 200 }));
    renderApp("/beheer", undefined, { editor: "editor", firstName: "Mira" });

    expect(screen.getByRole("heading", { level: 1, name: "Mira" })).toBeDefined();
    vi.unstubAllGlobals();
  });
});

describe("menu behind the initial", () => {
  it("opens with Weergave on top and the way to Account, Meldingen, Beheer, Wat is er nieuw and Log uit", async () => {
    renderApp("/", undefined, { editor: "editor", firstName: "Mira" });
    const button = screen.getByRole("button", { name: "Mijn menu" });
    expect(button.getAttribute("aria-expanded")).toBe("false");

    await userEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const menu = screen.getByRole("region", { name: "Mijn" });
    expect(menu.textContent).toContain("Weergave");
    for (const name of ["Account", "Meldingen", "Beheer"]) {
      expect(within(menu).getByRole("link", { name })).toBeDefined();
    }
    expect(within(menu).getByRole("button", { name: "Log uit" })).toBeDefined();
    // Wat is er nieuw goes to the same page as on Mijn, after Beheer and before Log uit.
    const news = within(menu).getByRole("link", { name: /^Wat is er nieuw/ });
    expect(news.getAttribute("href")).toBe("/wat-is-er-nieuw");
    expect(
      within(menu)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Account", "Meldingen", "Beheer", news.textContent, "Log uit"]);
    // The first control has the focus; Escape closes and the focus goes back to the initial.
    expect(menu.contains(document.activeElement)).toBe(true);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "Mijn" })).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("sets the theme from the menu", async () => {
    renderApp("/", undefined, { editor: "editor", firstName: "Mira" });
    await userEvent.click(screen.getByRole("button", { name: "Mijn menu" }));
    await userEvent.click(screen.getByRole("button", { name: "Donker" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByRole("button", { name: "Donker" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    localStorage.removeItem("recepten.theme");
    delete document.documentElement.dataset.theme;
  });
});
