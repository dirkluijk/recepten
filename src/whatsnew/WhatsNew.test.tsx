import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { renderApp } from "../test/render.tsx";
import { changelog, latestMarker } from "./changelog.ts";

describe("Wat is er nieuw", () => {
  beforeEach(() => localStorage.clear());

  it("is linked from the overview, also when signed out, with a dot for unread news", async () => {
    renderApp("/");

    const link = screen.getByRole("link", { name: /Wat is er nieuw/ });
    expect(screen.getByRole("img", { name: "nieuw" })).toBeDefined();

    await userEvent.click(link);
    expect(await screen.findByRole("heading", { level: 1, name: "Wat is er nieuw" })).toBeDefined();
    expect(screen.getByRole("heading", { level: 2, name: "Zaterdag 12 december" })).toBeDefined();
    const times = [...document.querySelectorAll(".whats-new time")].map((t) => t.textContent);
    expect(times.length).toBe(changelog.flatMap((day) => day.items).length);
    expect(times.every((t) => /^\d\d:\d\d$/.test(t ?? ""))).toBe(true);
    expect(localStorage.getItem("whats-new-seen")).toBe(latestMarker);
  });

  it("drops the dot once the news was read", () => {
    localStorage.setItem("whats-new-seen", latestMarker);
    renderApp("/");

    expect(screen.queryByRole("img", { name: "nieuw" })).toBeNull();
  });

  it("brings the dot back when a line is added on the same day", () => {
    localStorage.setItem(
      "whats-new-seen",
      `${changelog[0]?.date}#${(changelog[0]?.items.length ?? 1) - 1}`,
    );
    renderApp("/");

    expect(screen.getByRole("img", { name: "nieuw" })).toBeDefined();
  });

  it("lists the newest day and the newest time first", () => {
    const dates = changelog.map((day) => day.date);
    expect(dates).toEqual([...dates].sort().reverse());
    for (const day of changelog) {
      const times = day.items.map((item) => item.time);
      expect(times).toEqual([...times].sort().reverse());
    }
  });

  it("speaks plain Dutch without technical words", () => {
    const text = changelog
      .flatMap((day) => day.items.map((item) => item.text))
      .join(" ")
      .toLowerCase();
    for (const word of ["endpoint", "migratie", "deploy", "api", "worker", "commit"]) {
      expect(text).not.toContain(word);
    }
  });
});
