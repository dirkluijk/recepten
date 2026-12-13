import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderApp } from "../test/render.tsx";

describe("personal place", () => {
  it("shows the editor's initial in the top bar and the tab", () => {
    renderApp("/", undefined, { editor: "editor", firstName: "Mira" });

    const button = document.querySelector(".user-button") as HTMLElement;
    expect(button.getAttribute("aria-label")).toBe("Mijn");
    expect(button.getAttribute("href")).toBe("/beheer");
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
