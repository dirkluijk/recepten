import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderApp } from "../test/render.tsx";

afterEach(() => {
  sessionStorage.clear();
});

describe("InsetsDebug", () => {
  it("renders nothing without the query parameter", () => {
    renderApp("/");

    expect(screen.queryByRole("status", { name: "Insets debug" })).toBeNull();
  });

  it("shows the live values with ?debug=insets and keeps them on the next pages", () => {
    renderApp("/?debug=insets");

    const panel = screen.getByRole("status", { name: "Insets debug" });
    expect(panel.textContent).toContain("safe-area-inset-bottom");
    expect(panel.textContent).toContain("innerHeight");
    expect(panel.textContent).toContain("tabbar");
    expect(panel.textContent).toContain("width scroll / client / inner");
    expect(panel.textContent).toContain("wider than the page");
    expect(sessionStorage.getItem("recepten-debug-insets")).toBe("1");
  });

  it("stays on for the next pages in the session", () => {
    sessionStorage.setItem("recepten-debug-insets", "1");
    renderApp("/beheer");
    expect(screen.getByRole("status", { name: "Insets debug" })).toBeDefined();
  });

  it("goes off with ?debug=off", () => {
    sessionStorage.setItem("recepten-debug-insets", "1");
    renderApp("/?debug=off");
    expect(screen.queryByRole("status", { name: "Insets debug" })).toBeNull();
    expect(sessionStorage.getItem("recepten-debug-insets")).toBeNull();
  });
});
