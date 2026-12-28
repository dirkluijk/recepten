import { describe, expect, it } from "vitest";
import { renderApp } from "../test/render.tsx";

describe("the book mark", () => {
  it("sits above the login on /inloggen", () => {
    renderApp("/inloggen");
    const mark = document.querySelector(".auth-page > svg.book-mark");
    expect(mark).not.toBeNull();
    expect(mark?.getAttribute("aria-hidden")).toBe("true");
  });

  it("sits above the login on Mijn when signed out", () => {
    renderApp("/beheer", undefined, { editor: "anonymous" });
    expect(document.querySelector(".auth-page > svg.book-mark")).not.toBeNull();
  });
});
