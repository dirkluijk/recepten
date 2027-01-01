import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderApp } from "../test/render.tsx";
import { changelog, countUnseen, itemId, newestStamp, spotlight } from "./changelog.ts";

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
    expect(localStorage.getItem("whats-new-cutoff")).toBe(newestStamp);
  });

  it("drops the dot once the news was read", () => {
    localStorage.setItem("whats-new-cutoff", newestStamp);
    renderApp("/");

    expect(screen.queryByRole("img", { name: "nieuw" })).toBeNull();
  });

  it("brings the dot back when a line is added on the same day", () => {
    localStorage.setItem("whats-new-cutoff", `${changelog[0]?.date} 00:00`);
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
    localStorage.setItem("whats-new-cutoff", "2000-01-01 00:00");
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

describe("reading Wat is er nieuw item by item", () => {
  let observed: { element: Element; callback: (entries: unknown[]) => void }[] = [];
  beforeEach(() => {
    localStorage.clear();
    observed = [];
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"], shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${changelog[0]?.date}T20:00:00`));
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        callback: (entries: unknown[]) => void;
        constructor(callback: (entries: unknown[]) => void) {
          this.callback = callback;
        }
        observe(element: Element) {
          observed.push({ element, callback: this.callback });
        }
        unobserve() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const show = (element: Element, visible: boolean) => {
    for (const entry of observed.filter((item) => item.element === element)) {
      entry.callback([
        { target: element, isIntersecting: visible, intersectionRatio: visible ? 1 : 0 },
      ]);
    }
  };
  const newest = () => document.querySelector(".whats-new li") as HTMLElement;

  it("drops the tab dot at once on opening, and keeps it while a new item is still unread", async () => {
    localStorage.setItem("whats-new-cutoff", `${changelog[1]?.date} 23:59`);
    renderApp("/wat-is-er-nieuw", undefined, { editor: "editor" });
    await screen.findByRole("heading", { level: 1, name: "Wat is er nieuw" });

    const unread = document.querySelectorAll(".whats-new li[data-unread]");
    expect(unread.length).toBe(changelog[0]?.items.length);
    const tab = () =>
      within(screen.getByRole("navigation", { name: "Menu" })).getByRole("button", {
        name: "Mijn",
      });
    expect(tab().querySelector("[data-news]")).not.toBeNull();

    for (const item of unread) show(item, true);
    await act(async () => {
      vi.advanceTimersByTime(1100);
    });

    expect(document.querySelectorAll(".whats-new li[data-unread]").length).toBe(0);
    expect(tab().querySelector("[data-news]")).toBeNull();
  });

  it("only counts an item as read after about a second in view", async () => {
    localStorage.setItem("whats-new-cutoff", `${changelog[1]?.date} 23:59`);
    renderApp("/wat-is-er-nieuw", undefined, { editor: "editor" });
    await screen.findByRole("heading", { level: 1, name: "Wat is er nieuw" });

    show(newest(), true);
    await act(async () => {
      vi.advanceTimersByTime(400);
    });
    show(newest(), false);
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(newest().hasAttribute("data-unread")).toBe(true);

    show(newest(), true);
    await act(async () => {
      vi.advanceTimersByTime(1100);
    });
    expect(newest().hasAttribute("data-unread")).toBe(false);
    const day = changelog[0];
    const read = JSON.parse(localStorage.getItem("whats-new-unread") ?? "[]") as string[];
    expect(read).not.toContain(itemId(day?.date ?? "", day?.items[0] ?? { time: "", text: "" }));
  });

  it("remembers unread items on this device for the next visit", async () => {
    localStorage.setItem("whats-new-cutoff", `${changelog[1]?.date} 23:59`);
    const first = renderApp("/wat-is-er-nieuw", undefined, { editor: "editor" });
    await screen.findByRole("heading", { level: 1, name: "Wat is er nieuw" });
    first.unmount();

    renderApp("/wat-is-er-nieuw", undefined, { editor: "editor" });
    await screen.findByRole("heading", { level: 1, name: "Wat is er nieuw" });
    expect(document.querySelectorAll(".whats-new li[data-unread]").length).toBe(
      changelog[0]?.items.length,
    );
  });

  it("does not mark every old line as new on a first visit", async () => {
    renderApp("/wat-is-er-nieuw", undefined, { editor: "editor" });
    await screen.findByRole("heading", { level: 1, name: "Wat is er nieuw" });

    const unread = document.querySelectorAll(".whats-new li[data-unread]").length;
    expect(unread).toBeGreaterThan(0);
    expect(unread).toBeLessThan(changelog.flatMap((day) => day.items).length);
  });
});

describe("the news row on top of Mijn", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${changelog[0]?.date}T20:00:00`));
  });
  afterEach(() => vi.useRealTimers());

  const row = () => screen.queryByRole("link", { name: /^Nieuw in de app/ });

  it("shows how many updates are unread and opens Wat is er nieuw", async () => {
    localStorage.setItem("whats-new-cutoff", `${changelog[1]?.date} 23:59`);
    const unread = changelog[0]?.items.length ?? 0;
    expect(countUnseen()).toBe(unread);
    renderApp("/beheer", undefined, { editor: "editor" });

    const link = await screen.findByRole("link", { name: /^Nieuw in de app/ });
    expect(link.textContent).toContain(unread === 1 ? "1 update" : `${unread} updates`);
    const rows = [...document.querySelectorAll(".mijn a")];
    expect(rows.indexOf(link)).toBe(0);

    await userEvent.click(link);
    expect(await screen.findByRole("heading", { level: 1, name: "Wat is er nieuw" })).toBeDefined();
  });

  it("is gone once everything is read, with the link at the bottom still there", async () => {
    localStorage.setItem("whats-new-cutoff", newestStamp);
    renderApp("/beheer", undefined, { editor: "editor" });

    expect(await screen.findByRole("link", { name: /Wat is er nieuw/ })).toBeDefined();
    expect(row()).toBeNull();
  });
});
