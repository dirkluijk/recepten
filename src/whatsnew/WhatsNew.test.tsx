import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderApp } from "../test/render.tsx";
import { changelog, latestMarker, spotlight } from "./changelog.ts";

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

describe("the nudge towards Wat is er nieuw", () => {
  const newest = changelog[0]?.date ?? "";
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${newest}T20:00:00`));
  });
  afterEach(() => vi.useRealTimers());

  const card = () => screen.queryByRole("complementary", { name: "Nieuw in de app" });
  const mijn = () =>
    within(screen.getByRole("navigation", { name: "Menu" })).getByRole("button", { name: "Mijn" });

  it("puts a dot on the Mijn tab and a card on the book for an editor with unread news", async () => {
    renderApp("/", undefined, { editor: "editor", firstName: "Mira" });

    expect(mijn().querySelector("[data-news]")).not.toBeNull();
    const news = card();
    expect(news?.textContent).toContain(`Nieuw: ${spotlight.text}`);
    await userEvent.click(within(news as HTMLElement).getByRole("link", { name: /Bekijk/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "Wat is er nieuw" })).toBeDefined();
  });

  it("shows the card once: after closing it stays away, the dot stays until the news is read", async () => {
    const first = renderApp("/", undefined, { editor: "editor" });
    await userEvent.click(screen.getByRole("button", { name: "Sluit" }));
    expect(card()).toBeNull();
    first.unmount();

    renderApp("/", undefined, { editor: "editor" });
    expect(card()).toBeNull();
    expect(mijn().querySelector("[data-news]")).not.toBeNull();
  });

  it("does not come back after the news was opened, also when a line is added later", () => {
    localStorage.setItem("whats-new-seen", `${newest}#0`);
    localStorage.setItem("whats-new-card", spotlight.date);
    renderApp("/", undefined, { editor: "editor" });

    expect(card()).toBeNull();
  });

  it("is on the week menu too", async () => {
    renderApp("/weekmenu", undefined, { editor: "editor" });

    expect(await screen.findByRole("complementary", { name: "Nieuw in de app" })).toBeDefined();
  });

  it("leaves visitors and week-old news alone", () => {
    const visitor = renderApp("/");
    expect(card()).toBeNull();
    expect(mijn().querySelector("[data-news]")).toBeNull();
    visitor.unmount();

    vi.setSystemTime(new Date(`${newest}T12:00:00`).getTime() + 8 * 86_400_000);
    renderApp("/", undefined, { editor: "editor" });
    expect(card()).toBeNull();
    expect(mijn().querySelector("[data-news]")).not.toBeNull();
  });
});
