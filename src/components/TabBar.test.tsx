import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "../test/render.tsx";

const searchField = () => screen.getByRole("searchbox", { name: "Zoek op recept of ingrediënt" });

describe("search tab", () => {
  it("focuses the search field right away on the overview", async () => {
    renderApp("/");

    await userEvent.click(screen.getByRole("button", { name: "Zoeken" }));
    expect(document.activeElement).toBe(searchField());
  });

  it("holds the keyboard on a stand-in field and hands over to the search field", async () => {
    // Editors get Weekmenu instead of Zoeken; a visitor on another page still has Zoeken.
    renderApp("/bestaat-niet");

    await userEvent.click(screen.getByRole("button", { name: "Zoeken" }));
    expect(await screen.findByRole("heading", { name: "Wat eten we vandaag?" })).toBeDefined();
    expect(document.activeElement).toBe(searchField());
    expect(document.querySelectorAll("input[aria-hidden='true']")).toHaveLength(0);
  });
});
