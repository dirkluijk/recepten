import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MenuWeek } from "../../shared/types.ts";
import { weekDates } from "../../shared/week.ts";
import { forgetMenu } from "../menu/api.ts";
import { renderApp } from "../test/render.tsx";

const household = [
  { id: "dirk@example.test", name: "Dirk" },
  { id: "sam@example.test", name: "Sam" },
];

function menu(week: string, filled = true): MenuWeek {
  const days = weekDates(week).map((date) => ({
    date,
    away: [] as string[],
    guests: 0,
    dishes: [] as MenuWeek["days"][number]["dishes"],
  }));
  if (filled && days[0] && days[1] && days[2]) {
    days[0].away = ["dirk@example.test"];
    days[0].guests = 2;
    days[0].dishes = [
      {
        recipe: {
          slug: "kip-uit-de-oven",
          title: "Kip uit de oven",
          photoKey: null,
          servings: { min: 3, max: 4 },
        },
        text: "Kip uit de oven",
        url: null,
        source: null,
        servings: 2,
      },
    ];
    days[1].dishes = [
      {
        recipe: null,
        text: "Makreel rijst spul",
        url: "https://www.example.test/makreel",
        source: null,
      },
    ];
    days[2].away = ["dirk@example.test", "sam@example.test"];
  }
  return {
    week,
    household,
    days,
    themes: [null, { emoji: "🧩", name: "Vergeten of makkelijk" }, null, null, null, null, null],
  };
}

function serveMenu() {
  const calls: { method: string; url: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    calls.push({
      method: init.method ?? "GET",
      url,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    const match = /\/api\/menu\/weeks\/(.+)$/.exec(url);
    if (match?.[1]) return Response.json(menu(match[1]));
    return Response.json({ date: "x" });
  });
  return calls;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-16T10:00:00"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("week menu while it loads", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the page and the tab bar while the session is still checked", () => {
    renderApp("/weekmenu", undefined, { editor: "unknown" });

    expect(screen.getByRole("heading", { level: 1, name: "Weekmenu" })).toBeDefined();
    expect(screen.getByRole("navigation", { name: "Menu" })).toBeDefined();
    expect(screen.getByRole("status", { name: "Weekmenu laden" })).toBeDefined();
    expect(document.querySelector(".skeleton-photo")).toBeNull();
  });

  it("shows rows, not a recipe photo, while the week loads", () => {
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    renderApp("/weekmenu", undefined, { editor: "editor" });

    expect(screen.getByRole("status", { name: "Weekmenu laden" })).toBeDefined();
    expect(document.querySelector(".skeleton-photo")).toBeNull();
    expect(screen.getByRole("navigation", { name: "Menu" })).toBeDefined();
  });

  it("shows a placeholder row per day of the week while it loads", () => {
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    renderApp("/weekmenu?week=2026-W51", undefined, { editor: "editor" });

    const loading = screen.getByRole("status", { name: "Weekmenu laden" });
    expect([...loading.querySelectorAll(".menu-day-name")].map((row) => row.textContent)).toEqual([
      "Ma14 dec",
      "Di15 dec",
      "Wo16 dec",
      "Do17 dec",
      "Vr18 dec",
      "Za19 dec",
      "Zo20 dec",
    ]);
    expect(loading.querySelectorAll(".skeleton-text")).toHaveLength(7);
  });

  it("shows the remembered day themes on the first load, and forgets them at logout", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      const week = /\/api\/menu\/weeks\/(.+)$/.exec(url)?.[1] ?? "";
      return Response.json(menu(week));
    });
    const view = renderApp("/weekmenu", undefined, { editor: "editor" });
    await screen.findByText("Kip uit de oven");
    view.unmount();

    vi.stubGlobal("fetch", () => new Promise(() => {}));
    renderApp("/weekmenu", undefined, { editor: "editor" });
    const loading = screen.getByRole("status", { name: "Weekmenu laden" });
    expect(loading.querySelector(".theme-hint")?.textContent).toBe("🧩 Vergeten of makkelijk");

    forgetMenu();
    expect(localStorage.getItem("recepten-menu-themes")).toBeNull();
  });

  it("shows the rows of the other week while switching", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      const week = /\/api\/menu\/weeks\/(.+)$/.exec(url)?.[1];
      if (week === "2026-W51") return Response.json(menu(week));
      return new Promise(() => {});
    });
    renderApp("/weekmenu", undefined, { editor: "editor" });
    await screen.findByText("Kip uit de oven");

    await userEvent.click(screen.getByRole("button", { name: "Volgende week" }));

    const loading = screen.getByRole("status", { name: "Weekmenu laden" });
    expect([...loading.querySelectorAll(".menu-day-name")].map((row) => row.textContent)).toEqual([
      "Ma21 dec",
      "Di22 dec",
      "Wo23 dec",
      "Do24 dec",
      "Vr25 dec",
      "Za26 dec",
      "Zo27 dec",
    ]);
    // The themes are the same every week, so the rows already show them.
    expect(loading.querySelector(".theme-hint")?.textContent).toBe("🧩 Vergeten of makkelijk");
  });

  it("keeps the day rows right under the switch, with or without a plan bar", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      const week = /\/api\/menu\/weeks\/(.+)$/.exec(url)?.[1] ?? "";
      // This week is empty, so "Plan deze week" shows; next week is full, so no bar there.
      return Response.json(menu(week, week !== "2026-W51"));
    });
    renderApp("/weekmenu", undefined, { editor: "editor" });
    const switchRow = () => document.querySelector(".week-switch");

    expect(switchRow()?.nextElementSibling?.getAttribute("aria-label")).toBe("Weekmenu laden");
    await screen.findByRole("region", { name: "Plan deze week" });
    expect(switchRow()?.nextElementSibling?.classList.contains("menu-days")).toBe(true);
  });

  it("shows the week label before the week loads, so the switch does not move", () => {
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    renderApp("/weekmenu?week=2026-W50", undefined, { editor: "editor" });

    const label = document.querySelector(".week-switch .shopping-range");
    expect(label?.textContent).toBe("Vorige week7 t/m 13 december");
    expect(
      document.querySelector(".week-switch")?.nextElementSibling?.getAttribute("aria-label"),
    ).toBe("Weekmenu laden");
  });

  it("walks through the weeks with the same switch as Boodschappen, from this week", async () => {
    serveMenu();
    renderApp("/weekmenu", undefined, { editor: "editor" });
    const range = () => document.querySelector(".week-switch .shopping-range")?.textContent;
    await screen.findByText("Kip uit de oven");
    expect(range()).toBe("Deze week14 t/m 20 december");

    await userEvent.click(screen.getByRole("button", { name: "Volgende week" }));
    await waitFor(() => expect(range()).toBe("Volgende week21 t/m 27 december"));
    await userEvent.click(screen.getByRole("button", { name: "Volgende week" }));
    await waitFor(() => expect(range()).toBe("Week 5328 december t/m 3 januari"));
    await userEvent.click(screen.getByRole("button", { name: "Vorige week" }));
    await userEvent.click(screen.getByRole("button", { name: "Vorige week" }));
    await userEvent.click(screen.getByRole("button", { name: "Vorige week" }));
    await waitFor(() => expect(range()).toBe("Vorige week7 t/m 13 december"));
  });
});

describe("MenuPage", () => {
  it("clears the freezer reminder badge when the week menu opens", async () => {
    serveMenu();
    const clearAppBadge = vi.fn(async () => {});
    Object.defineProperty(navigator, "clearAppBadge", { value: clearAppBadge, configurable: true });
    try {
      renderApp("/weekmenu", undefined, { editor: "editor" });
      await waitFor(() => expect(clearAppBadge).toHaveBeenCalled());
    } finally {
      Reflect.deleteProperty(navigator, "clearAppBadge");
    }
  });

  it("leaves the badge alone for visitors who cannot see the menu", () => {
    serveMenu();
    const clearAppBadge = vi.fn(async () => {});
    Object.defineProperty(navigator, "clearAppBadge", { value: clearAppBadge, configurable: true });
    try {
      renderApp("/weekmenu");
      expect(clearAppBadge).not.toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(navigator, "clearAppBadge");
    }
  });

  it("asks anonymous visitors to log in and loads nothing", async () => {
    const calls = serveMenu();
    const requestEdit = vi.fn();
    renderApp("/weekmenu", undefined, { requestEdit });

    await userEvent.click(screen.getByRole("button", { name: "Log in" }));

    expect(requestEdit).toHaveBeenCalledWith("/weekmenu");
    expect(calls).toHaveLength(0);
  });

  it("shows this week with dishes, presence and today", async () => {
    serveMenu();
    renderApp("/weekmenu", undefined, { editor: "editor" });

    expect(await screen.findByText("14 t/m 20 december")).toBeDefined();
    const days = screen
      .getAllByRole("listitem")
      .filter((item) => item.classList.contains("menu-day"));
    expect(days).toHaveLength(7);
    expect(
      within(days[0] as HTMLElement)
        .getByRole("link", { name: "Kip uit de oven" })
        .getAttribute("href"),
    ).toBe("/recept/kip-uit-de-oven?p=2");
    // TASK-114: a dish set for its own eaters says so on its row.
    expect(within(days[0] as HTMLElement).getByText("2 p")).toBeDefined();
    expect(
      within(days[0] as HTMLElement).getByText("Dirk weg · 2 gasten · 3 personen"),
    ).toBeDefined();
    expect(
      within(days[1] as HTMLElement)
        .getByRole("link", { name: /Makreel rijst spul/ })
        .getAttribute("href"),
    ).toBe("https://www.example.test/makreel");
    expect(within(days[1] as HTMLElement).getByText("example.test")).toBeDefined();
    expect(within(days[2] as HTMLElement).getByText("Beiden weg")).toBeDefined();
    expect(within(days[2] as HTMLElement).queryByText("Nog niets")).toBeNull();
    expect(within(days[3] as HTMLElement).getByText("Nog niets")).toBeDefined();
    expect(within(days[1] as HTMLElement).getByText("🧩 Vergeten of makkelijk")).toBeDefined();
    expect(within(days[2] as HTMLElement).queryByText(/Vergeten/)).toBeNull();
    expect(days[2]?.getAttribute("aria-current")).toBe("date");
  });

  it("fetches next week in the background, so it reads offline later", async () => {
    const calls = serveMenu();
    renderApp("/weekmenu", undefined, { editor: "editor" });
    await screen.findByText("14 t/m 20 december");

    await waitFor(() =>
      expect(calls.map((call) => call.url)).toEqual([
        "/api/menu/weeks/2026-W51",
        "/api/menu/weeks/2026-W52",
      ]),
    );
    expect(screen.getByText("14 t/m 20 december")).toBeDefined();
  });

  it("switches to next week", async () => {
    const calls = serveMenu();
    renderApp("/weekmenu", undefined, { editor: "editor" });
    await screen.findByText("14 t/m 20 december");

    await userEvent.click(screen.getByRole("button", { name: "Volgende week" }));

    expect(await screen.findByText("21 t/m 27 december")).toBeDefined();
    expect(calls.at(-1)?.url).toBe("/api/menu/weeks/2026-W52");
  });

  it("edits one day in the day sheet", async () => {
    const calls = serveMenu();
    renderApp("/weekmenu", undefined, { editor: "editor" });
    await screen.findByText("14 t/m 20 december");

    await userEvent.click(screen.getByRole("button", { name: "Donderdag 17 december aanpassen" }));
    const sheet = screen.getByRole("dialog", { name: "Donderdag 17 december" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Sam" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Meer gasten" }));
    const picker = within(sheet).getByRole("combobox", { name: "Recept of eigen tekst" });
    await userEvent.type(picker, "linzen");
    await userEvent.click(within(sheet).getByRole("option", { name: /Linzencurry/ }));
    await userEvent.type(
      within(sheet).getByRole("combobox", { name: "Nog een gerecht" }),
      "Restjes{enter}",
    );
    await userEvent.click(within(sheet).getByRole("button", { name: "Bewaar" }));

    await waitFor(() => expect(calls.some((call) => call.method === "PUT")).toBe(true));
    expect(calls.find((call) => call.method === "PUT")).toEqual({
      method: "PUT",
      url: "/api/menu/days/2026-12-17",
      body: {
        away: ["sam@example.test"],
        guests: 1,
        dishes: [
          { recipe: "linzencurry", text: "Linzencurry", url: null, source: null },
          { recipe: null, text: "Restjes", url: null, source: null },
        ],
      },
    });
  });

  it("browses for a day and adds the picked dishes", async () => {
    const calls = serveMenu();
    renderApp("/weekmenu", undefined, { editor: "editor" });
    await screen.findByText("14 t/m 20 december");

    await userEvent.click(screen.getByRole("button", { name: "Donderdag 17 december aanpassen" }));
    await userEvent.click(screen.getByRole("button", { name: "Blader" }));
    const browse = screen.getByRole("dialog", { name: "Blader" });
    expect(
      within(browse).getByRole("button", { name: "Recepten" }).getAttribute("aria-pressed"),
    ).toBe("true");
    // Meals first; a drink shows under Drankje only.
    expect(within(browse).queryByText("Gemberlimonade")).toBeNull();
    await userEvent.click(within(browse).getByRole("button", { name: "Voeg Linzencurry toe" }));
    expect(
      within(browse)
        .getByRole("button", { name: "Voeg Linzencurry toe" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    await userEvent.click(within(browse).getByRole("button", { name: "Drankje" }));
    await userEvent.click(within(browse).getByRole("button", { name: "Voeg Gemberlimonade toe" }));
    await userEvent.click(within(browse).getByRole("button", { name: "Klaar · 2 erbij" }));

    const sheet = screen.getByRole("dialog", { name: "Donderdag 17 december" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Bewaar" }));
    await waitFor(() => expect(calls.some((call) => call.method === "PUT")).toBe(true));
    expect(
      (
        (calls.find((call) => call.method === "PUT")?.body ?? { dishes: [] }) as {
          dishes: { recipe: string }[];
        }
      ).dishes.map((dish) => dish.recipe),
    ).toEqual(["linzencurry", "gemberlimonade"]);
  });

  it("rolls the dice in Blader and ticks what it lands on", async () => {
    serveMenu();
    renderApp("/weekmenu", undefined, { editor: "editor" });
    await screen.findByText("14 t/m 20 december");
    await userEvent.click(screen.getByRole("button", { name: "Donderdag 17 december aanpassen" }));
    await userEvent.click(screen.getByRole("button", { name: "Blader" }));
    const browse = screen.getByRole("dialog", { name: "Blader" });

    await userEvent.click(within(browse).getByRole("button", { name: "Verras me" }));
    await waitFor(() =>
      expect(within(browse).getByRole("button", { name: "Klaar · 1 erbij" })).toBeDefined(),
    );
    // Rolling again swaps the pick instead of adding one.
    await userEvent.click(within(browse).getByRole("button", { name: "Verras me" }));
    await waitFor(() =>
      expect(within(browse).getByRole("button", { name: "Klaar · 1 erbij" })).toBeDefined(),
    );
    await userEvent.click(within(browse).getByRole("button", { name: "Klaar · 1 erbij" }));
    expect(screen.getByRole("dialog", { name: "Donderdag 17 december" })).toBeDefined();
  });

  it("puts Weekmenu in the tab bar for editors only", () => {
    serveMenu();
    renderApp("/", undefined, { editor: "editor" });
    expect(screen.getByRole("navigation", { name: "Menu" }).textContent).toContain("Weekmenu");
    expect(screen.getByRole("navigation", { name: "Menu" }).textContent).not.toContain("Zoeken");
  });

  it("keeps Zoeken in the tab bar for visitors", () => {
    renderApp("/");
    expect(screen.getByRole("navigation", { name: "Menu" }).textContent).toContain("Zoeken");
  });
});

describe("a freezer dish thawing onto the week", () => {
  it("marks a dish that was just planned from the freezer and shows what is left, once", async () => {
    const week = menu("2026-W51", false);
    const wednesday = week.days[2];
    if (wednesday) {
      wednesday.dishes = [
        {
          recipe: null,
          text: "Erwtensoep",
          url: null,
          source: { kind: "freezer", id: 7, amount: 1 },
        },
      ];
    }
    vi.stubGlobal("fetch", async (url: string) =>
      /\/api\/menu\/weeks\//.test(url) ? Response.json(week) : Response.json([]),
    );
    sessionStorage.setItem(
      "menu-thaw",
      JSON.stringify([{ date: "2026-12-16", id: 7, left: 2, unit: "porties" }]),
    );
    renderApp("/weekmenu", undefined, { editor: "editor" });

    const left = await screen.findByText(/in de vriezer/);
    expect(left.textContent).toBe("Nog 2 porties in de vriezer");
    expect(left.closest("li")?.hasAttribute("data-thaw")).toBe(true);
    expect(sessionStorage.getItem("menu-thaw")).toBeNull();
  });
});

describe("Restje invriezen (TASK-121)", () => {
  function serveLeftover() {
    const calls = serveMenu();
    const base = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      if (url === "/api/menu/freezer/leftover") {
        calls.push({ method: "POST", url, body: JSON.parse(String(init.body)) });
        return Response.json(
          {
            id: 12,
            name: "Kip uit de oven",
            count: 3,
            unit: "porties",
            forWhom: null,
            planned: null,
            plannedAmount: 0,
            recipe: { slug: "kip-uit-de-oven", title: "Kip uit de oven" },
            fromDate: "2026-12-14",
          },
          { status: 201 },
        );
      }
      return base(url, init);
    });
    return calls;
  }

  it("freezes a leftover of a dish from earlier this week, from its row", async () => {
    const calls = serveLeftover();
    renderApp("/weekmenu", undefined, { editor: "editor" });
    await screen.findByText("Kip uit de oven");

    await userEvent.click(
      screen.getByRole("button", { name: "Restje van Kip uit de oven invriezen" }),
    );
    const sheet = screen.getByRole("dialog", { name: "Restje invriezen" });
    expect(within(sheet).getByText("2 porties")).toBeDefined();
    await userEvent.click(within(sheet).getByRole("button", { name: "Meer porties" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Bewaar" }));

    expect(calls.find((call) => call.url === "/api/menu/freezer/leftover")?.body).toEqual({
      date: "2026-12-14",
      recipe: "kip-uit-de-oven",
      count: 3,
    });
    expect(await screen.findByText("In de vriezer: 3 porties Kip uit de oven")).toBeDefined();
    expect(screen.getByRole("button", { name: "Bekijk" })).toBeDefined();
    expect(screen.queryByRole("dialog", { name: "Restje invriezen" })).toBeNull();
  });

  it("offers it only for recipe dishes of today or earlier this week", async () => {
    serveLeftover();
    renderApp("/weekmenu", undefined, { editor: "editor" });
    await screen.findByText("Kip uit de oven");
    expect(screen.getAllByRole("button", { name: /^Restje van .* invriezen$/ })).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "Volgende week" }));
    await screen.findByText("21 t/m 27 december");
    await screen.findByText("Kip uit de oven");
    expect(screen.queryByRole("button", { name: /^Restje van .* invriezen$/ })).toBeNull();
  });

  it("freezes a leftover from the day sheet too", async () => {
    const calls = serveLeftover();
    renderApp("/weekmenu", undefined, { editor: "editor" });
    await screen.findByText("Kip uit de oven");
    await userEvent.click(screen.getByRole("button", { name: "Maandag 14 december aanpassen" }));
    const day = screen.getByRole("dialog", { name: "Maandag 14 december" });

    await userEvent.click(within(day).getByRole("button", { name: "Restje invriezen" }));
    const sheet = screen.getByRole("dialog", { name: "Restje invriezen" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Bewaar" }));
    expect(calls.find((call) => call.url === "/api/menu/freezer/leftover")?.body).toMatchObject({
      date: "2026-12-14",
      count: 2,
    });
  });
});
