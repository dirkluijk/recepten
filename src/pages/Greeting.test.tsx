import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { firstNameOf } from "../auth/editor.tsx";
import { renderApp } from "../test/render.tsx";

describe("warm touches", () => {
  it("greets a signed-in editor by first name", () => {
    renderApp("/", undefined, { editor: "editor", firstName: "Sam" });

    expect(
      screen.getByRole("heading", { level: 1, name: "Hoi Sam 💛 wat eten we vandaag?" }),
    ).toBeDefined();
  });

  it("repeats the greeting as a visible line for wider screens", () => {
    renderApp("/", undefined, { editor: "editor", firstName: "Sam" });

    const line = document.querySelector(".wide-greeting");
    expect(line?.textContent).toBe("Hoi Sam 💛 wat eten we vandaag?");
    expect(line?.getAttribute("aria-hidden")).toBe("true");
  });

  it("follows the moment of the chosen chapter", () => {
    renderApp("/?hoofdstuk=desserts", undefined, { editor: "editor", firstName: "Sam" });
    expect(
      screen.getByRole("heading", { level: 1, name: "Hoi Sam 💛 wat snoepen we vandaag?" }),
    ).toBeDefined();
    expect(document.querySelector(".wide-greeting")?.textContent).toBe(
      "Hoi Sam 💛 wat snoepen we vandaag?",
    );
  });

  it("asks what we drink in a drinks chapter, also when signed out", () => {
    renderApp("/?hoofdstuk=dranken");
    expect(
      screen.getByRole("heading", { level: 1, name: "Wat drinken we vandaag?" }),
    ).toBeDefined();
  });

  it("keeps the meal question for a sauce chapter", () => {
    renderApp("/?hoofdstuk=sauzen", undefined, { editor: "editor", firstName: "Sam" });
    expect(
      screen.getByRole("heading", { level: 1, name: "Hoi Sam 💛 wat eten we vandaag?" }),
    ).toBeDefined();
  });

  it("has no greeting when signed out", () => {
    renderApp("/", undefined, { firstName: "Sam" });

    expect(screen.getByRole("heading", { level: 1, name: "Wat eten we vandaag?" })).toBeDefined();
    expect(screen.queryByText(/Hoi/)).toBeNull();
    expect(document.querySelector(".wide-greeting")).toBeNull();
  });

  it("puts a heart after the title, hidden from screen readers", () => {
    renderApp();

    const wordmark = screen.getAllByRole("link", { name: "Ons receptenboek" })[0];
    expect(wordmark?.textContent).toBe("Ons receptenboek ♡");
  });

  it("takes the first word of the user name", () => {
    expect(firstNameOf("  Sam de Vries ")).toBe("Sam");
    expect(firstNameOf("")).toBeNull();
    expect(firstNameOf(undefined)).toBeNull();
  });
});
