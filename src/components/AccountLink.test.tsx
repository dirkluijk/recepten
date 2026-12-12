import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderApp } from "../test/render.tsx";

describe("way to the account page", () => {
  it("starts the management page with an account row", () => {
    renderApp("/beheer", undefined, { editor: "editor" });

    const row = screen.getByRole("link", { name: /^Account ./ });
    expect(row.getAttribute("href")).toBe("/account");
  });

  it("puts an account button in the top bar for editors only", () => {
    const editor = renderApp("/", undefined, { editor: "editor" });
    expect(screen.getByRole("link", { name: "Account" }).getAttribute("href")).toBe("/account");
    editor.unmount();

    renderApp("/", undefined, { editor: "anonymous" });
    expect(screen.queryByRole("link", { name: "Account" })).toBeNull();
  });
});
