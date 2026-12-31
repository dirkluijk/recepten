import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MenuWeek } from "../../shared/types.ts";
import { weekDates } from "../../shared/week.ts";
import { renderApp } from "../test/render.tsx";

const household = [
  { id: "dirk@example.test", name: "Dirk" },
  { id: "sam@example.test", name: "Sam" },
];

function serve(planned: (week: string) => number = () => 0) {
  const calls: { method: string; url: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    calls.push({
      method: init.method ?? "GET",
      url,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    const match = /\/api\/menu\/weeks\/(.+)$/.exec(url);
    if (match?.[1] && (init.method ?? "GET") === "GET") {
      const week = match[1];
      const menu: MenuWeek = {
        week,
        themes: [null, null, { emoji: "✨", name: "Nieuw recept" }, null, null, null, null],
        household,
        days: weekDates(week).map((date, index) => ({
          date,
          away: [],
          guests: 0,
          dishes:
            index < planned(week)
              ? [{ recipe: null, text: "Restjes", url: null, source: null }]
              : [],
        })),
      };
      return Response.json(menu);
    }
    return Response.json({ ok: true });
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

describe("PlanPage", () => {
  it("plans a whole week and saves it at once", async () => {
    const calls = serve();
    renderApp("/weekmenu/plannen?week=2026-W52", undefined, { editor: "editor" });

    expect(await screen.findByRole("heading", { name: "Plan volgende week" })).toBeDefined();
    expect(screen.getByText("21 t/m 27 december")).toBeDefined();
    expect(screen.getByText("✨ Nieuw recept")).toBeDefined();
    const cards = screen.getAllByRole("group");
    expect(cards).toHaveLength(7);
    const monday = cards[0] as HTMLElement;
    await userEvent.type(within(monday).getByRole("combobox"), "Restjes{enter}");
    const sunday = cards[6] as HTMLElement;
    await userEvent.click(within(sunday).getByRole("button", { name: "Dirk" }));
    await userEvent.click(within(sunday).getByRole("button", { name: "Sam" }));
    expect(within(sunday).getByText("Niemand thuis.")).toBeDefined();

    await userEvent.click(screen.getByRole("button", { name: "Bewaar week" }));

    await waitFor(() => expect(calls.some((call) => call.method === "PUT")).toBe(true));
    const put = calls.find((call) => call.method === "PUT");
    expect(put?.url).toBe("/api/menu/weeks/2026-W52");
    const days = (put?.body as { days: unknown[] } | undefined)?.days ?? [];
    expect(days).toHaveLength(7);
    expect(days[0]).toEqual({
      away: [],
      guests: 0,
      dishes: [{ recipe: null, text: "Restjes", url: null, source: null }],
    });
    expect(days[6]).toEqual({
      away: ["dirk@example.test", "sam@example.test"],
      guests: 0,
      dishes: [],
    });
    expect(localStorage.getItem("recepten-plan-2026-W52")).toBeNull();
  });

  it("keeps a draft on this device until it is saved", async () => {
    serve();
    const first = renderApp("/weekmenu/plannen?week=2026-W52", undefined, { editor: "editor" });
    await screen.findByRole("heading", { name: "Plan volgende week" });
    expect(screen.getByText("Concept staat op dit toestel tot je bewaart.")).toBeDefined();
    await userEvent.type(screen.getAllByRole("combobox")[2] as HTMLElement, "Pannenkoeken{enter}");
    first.unmount();

    renderApp("/weekmenu/plannen?week=2026-W52", undefined, { editor: "editor" });

    const wednesday = (await screen.findAllByRole("group"))[2] as HTMLElement;
    expect(within(wednesday).getByText("Pannenkoeken")).toBeDefined();
  });

  it("asks before throwing a draft away", async () => {
    serve();
    renderApp("/weekmenu/plannen?week=2026-W52", undefined, { editor: "editor" });
    await screen.findByRole("heading", { name: "Plan volgende week" });
    await userEvent.type(screen.getAllByRole("combobox")[0] as HTMLElement, "Soep{enter}");

    await userEvent.click(screen.getByRole("button", { name: "Annuleer" }));
    const dialog = screen.getByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Weggaan" }));

    expect(localStorage.getItem("recepten-plan-2026-W52")).toBeNull();
  });
});

describe("plan bar", () => {
  it("offers to plan next week from Wednesday while it is not full", async () => {
    serve((week) => (week === "2026-W52" ? 3 : 7));
    renderApp("/weekmenu", undefined, { editor: "editor" });

    const bar = await screen.findByRole("region", { name: "Plan volgende week" });
    expect(within(bar).getByText("3 van 7 dagen gepland")).toBeDefined();
    expect(within(bar).getByRole("link", { name: "Plan" }).getAttribute("href")).toBe(
      "/weekmenu/plannen?week=2026-W52",
    );
  });

  it("leads to the shopping list of next week once it is full", async () => {
    serve(() => 7);
    renderApp("/weekmenu", undefined, { editor: "editor" });

    const bar = await screen.findByRole("region", { name: "Klaar met plannen" });
    expect(
      within(bar).getByRole("link", { name: "Naar de boodschappen" }).getAttribute("href"),
    ).toBe("/weekmenu/boodschappen");
    expect(screen.queryByRole("region", { name: "Plan volgende week" })).toBeNull();
  });

  it("leads to the shopping list from next week itself, and of a later week with its week", async () => {
    serve(() => 7);
    renderApp("/weekmenu?week=2026-W52", undefined, { editor: "editor" });
    const bar = await screen.findByRole("region", { name: "Klaar met plannen" });
    expect(
      within(bar).getByRole("link", { name: "Naar de boodschappen" }).getAttribute("href"),
    ).toBe("/weekmenu/boodschappen");
  });

  it("also goes straight to Picnic when it is linked", async () => {
    serve(() => 7);
    const menuFetch = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
      url === "/api/menu/picnic"
        ? Response.json({
            enabled: true,
            state: "linked",
            email: null,
            linkedBy: null,
            linkedAt: null,
          })
        : menuFetch(url, init),
    );
    renderApp("/weekmenu", undefined, { editor: "editor" });

    const bar = await screen.findByRole("region", { name: "Klaar met plannen" });
    expect(
      (await within(bar).findByRole("link", { name: "Naar Picnic" })).getAttribute("href"),
    ).toBe("/weekmenu/boodschappen?picnic=1");
  });

  it("goes on to the shopping list after planning next week full", async () => {
    serve((week) => (week === "2026-W52" ? 0 : 7));
    renderApp("/weekmenu/plannen?week=2026-W52", undefined, { editor: "editor" });
    await screen.findByRole("heading", { name: "Plan volgende week" });
    const monday = screen.getAllByRole("group")[0] as HTMLElement;
    await userEvent.type(within(monday).getByRole("combobox"), "Restjes{enter}");
    // The server answers the saved week as full from now on.
    serve(() => 7);
    await userEvent.click(screen.getByRole("button", { name: "Bewaar week" }));

    const bar = await screen.findByRole("region", { name: "Klaar met plannen" });
    expect(within(bar).getByRole("link", { name: "Naar de boodschappen" })).toBeDefined();
  });

  it("offers to plan this week when it is empty", async () => {
    vi.setSystemTime(new Date("2026-12-14T10:00:00"));
    serve(() => 0);
    renderApp("/weekmenu", undefined, { editor: "editor" });

    const bar = await screen.findByRole("region", { name: "Plan deze week" });
    expect(within(bar).getByRole("link", { name: "Plan deze week" })).toBeDefined();
    expect(screen.queryByRole("region", { name: "Plan volgende week" })).toBeNull();
  });
});
