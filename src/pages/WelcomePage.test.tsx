import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderApp } from "../test/render.tsx";

describe("WelcomePage", () => {
  it("asks to create a passkey for an invite link", () => {
    renderApp("/welkom?code=abc12345");

    expect(screen.getByRole("heading", { name: "Welkom" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Maak passkey" })).toBeDefined();
  });

  it("explains that a link without a code does not work", () => {
    renderApp("/welkom");

    expect(screen.getByRole("alert").textContent).toContain("werkt niet");
  });
});
