import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FreezerItem, MenuWeek } from "../../shared/types.ts";
import { weekDates } from "../../shared/week.ts";
import { renderApp } from "../test/render.tsx";

interface Call {
  method: string;
  url: string;
  body: unknown;
}

function serve(items: FreezerItem[]) {
  const calls: Call[] = [];
  let next = 100;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method: init.method ?? "GET", url, body });
    if (url === "/api/menu/freezer" && init.method === "POST") {
      const added = (body as { items: Omit<FreezerItem, "id">[] }).items.map((item) => ({
        id: next++,
        ...item,
      }));
      items.push(...added);
      return Response.json(added, { status: 201 });
    }
    if (url === "/api/menu/freezer") return Response.json(items);
    if (url === "/api/menu/ideas") return Response.json([]);
    const week = /\/api\/menu\/weeks\/(.+)$/.exec(url)?.[1];
    if (week) return Response.json(menuWeek(week));
    if (url.startsWith("/api/menu/days/")) return Response.json({ ok: true });
    if (!url.startsWith("/api/menu/freezer/")) return Response.json([]);
    const id = Number(url.split("/").pop());
    const index = items.findIndex((item) => item.id === id);
    if (init.method === "PUT") items[index] = { id, ...(body as Omit<FreezerItem, "id">) };
    if (init.method === "DELETE") items.splice(index, 1);
    return Response.json({ id });
  });
  return calls;
}

const household = [
  { id: "dirk@example.test", name: "Dirk" },
  { id: "sam@example.test", name: "Sam" },
];

/** Next week has Gyoza on Monday and nobody home on Friday. */
function menuWeek(week: string): MenuWeek {
  return {
    week,
    themes: [null, null, null, null, null, null, null],
    household,
    days: weekDates(week).map((date, index) => ({
      date,
      away: index === 4 ? household.map((member) => member.id) : [],
      guests: index === 4 ? 0 : 1,
      dishes: index === 0 ? [{ recipe: null, text: "Gyoza", url: null, source: null }] : [],
    })),
  };
}

const items = (): FreezerItem[] => [
  {
    id: 1,
    name: "Boontjes",
    count: 2,
    unit: "zakken",
    forWhom: null,
    planned: null,
    plannedAmount: 0,
    // A leftover from the week menu: its recipe and day never go back in a save.
    recipe: { slug: "boontjes", title: "Boontjes" },
    fromDate: "2026-12-14",
  },
  {
    id: 2,
    name: "Pizzadeeg",
    count: null,
    unit: null,
    forWhom: null,
    planned: null,
    plannedAmount: 0,
    recipe: null,
    fromDate: null,
  },
  {
    id: 3,
    name: "Pastasaus",
    count: 1,
    unit: "bakje",
    forWhom: "Pip",
    planned: null,
    plannedAmount: 0,
    recipe: null,
    fromDate: null,
  },
];

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("FreezerPage", () => {
  it("groups the items and shows a stepper only with a count", async () => {
    serve(items());
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });

    const freezer = await screen.findByRole("region", { name: "Vriezer" });
    const rows = within(freezer).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Boontjes2 zakkenPlanvan Boontjes",
      "PizzadeegPlan",
    ]);
    expect(within(rows[1] as HTMLElement).queryByRole("button", { name: /Minder/ })).toBeNull();
    const setAside = screen.getByRole("region", { name: "Voor Pip" });
    expect(within(setAside).getByText("Pastasaus")).toBeDefined();
    expect(within(setAside).getByRole("heading").textContent).toBe("Voor Pip 💛");
    expect(within(setAside).getAllByRole("listitem")[0]?.textContent).toBe(
      "💛Pastasaus1 bakjePlan",
    );
  });

  it("links a leftover to the recipe it is of (TASK-121)", async () => {
    serve(items());
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });
    const link = await screen.findByRole("link", { name: "van Boontjes" });
    expect(link.getAttribute("href")).toBe("/recept/boontjes");
    expect(screen.getAllByRole("link", { name: /^van / })).toHaveLength(1);
  });

  it("shows how much of an item is planned", async () => {
    const list = items();
    list[0] = { ...(list[0] as FreezerItem), planned: "2026-12-18", plannedAmount: 1 };
    list[1] = { ...(list[1] as FreezerItem), planned: "2026-12-18", plannedAmount: 1 };
    serve(list);
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });

    const freezer = await screen.findByRole("region", { name: "Vriezer" });
    const rows = within(freezer).getAllByRole("listitem");
    expect(rows[0]?.textContent).toContain("gepland 1 van 2");
    expect(
      within(rows[1] as HTMLElement)
        .getByRole("img")
        .getAttribute("aria-label"),
    ).toBe("Gepland op vrijdag 18 december");
  });

  it("counts up and down with the stepper", async () => {
    const calls = serve(items());
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "Meer Boontjes" }));

    await waitFor(() =>
      expect(calls.find((call) => call.method === "PUT")).toEqual({
        method: "PUT",
        url: "/api/menu/freezer/1",
        body: { name: "Boontjes", count: 3, unit: "zakken", forWhom: null },
      }),
    );
    expect(screen.getByText("3 zakken")).toBeDefined();
  });

  it("saves fast taps one after the other and keeps the count on screen", async () => {
    const calls = serve(items());
    let active = 0;
    let overlap = false;
    const fetch = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      if (init.method !== "PUT") return fetch(url, init);
      active += 1;
      overlap ||= active > 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      active -= 1;
      return fetch(url, init);
    });
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });
    const more = await screen.findByRole("button", { name: "Meer Boontjes" });

    await userEvent.click(more);
    await userEvent.click(more);
    await userEvent.click(more);
    expect(screen.getByText("5 zakken")).toBeDefined();

    await waitFor(() =>
      expect(
        calls
          .filter((call) => call.method === "PUT")
          .map((call) => (call.body as { count: number }).count),
      ).toEqual([3, 4, 5]),
    );
    expect(overlap).toBe(false);
    await waitFor(() =>
      expect(calls.filter((call) => call.method === "GET").length).toBeGreaterThan(1),
    );
    expect(screen.getByText("5 zakken")).toBeDefined();
  });

  it("removes an item after the last one is used, unless undone", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const calls = serve(items());
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    await user.click(await screen.findByRole("button", { name: "Minder Pastasaus" }));
    expect(screen.getByRole("status").textContent).toContain("Pastasaus is op");
    expect(screen.queryByText("Pastasaus")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Ongedaan maken" }));
    expect(screen.getByText("Pastasaus")).toBeDefined();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);

    await user.click(screen.getByRole("button", { name: "Minder Pastasaus" }));
    await user.click(screen.getByRole("button", { name: "Meer Boontjes" }));
    await waitFor(() => expect(calls.filter((call) => call.method === "GET")).toHaveLength(2));
    expect(screen.queryByText("Pastasaus")).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(calls.filter((call) => call.method === "DELETE").map((call) => call.url)).toEqual([
      "/api/menu/freezer/3",
    ]);
  });

  it("adds with a parsed count, in the group it was typed in", async () => {
    const calls = serve(items());
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });

    await userEvent.type(
      await screen.findByRole("textbox", { name: "Nieuw voor Pip" }),
      "pompoenpuree 4 blokjes{Enter}",
    );

    await waitFor(() =>
      expect(calls.find((call) => call.method === "POST")?.body).toEqual({
        items: [{ name: "Pompoenpuree", count: 4, unit: "blokjes", forWhom: "Pip" }],
      }),
    );
    const setAside = screen.getByRole("region", { name: "Voor Pip" });
    expect(await within(setAside).findByText("Pompoenpuree")).toBeDefined();
  });

  it("shows no extra group when nothing is set aside", async () => {
    serve(items().filter((item) => item.forWhom === null));
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });

    await screen.findByRole("region", { name: "Vriezer" });
    expect(screen.getAllByRole("region")).toHaveLength(1);
  });

  it("sets an item aside for someone new in its sheet", async () => {
    const calls = serve(items());
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "Pas Boontjes aan" }));
    const sheet = screen.getByRole("dialog", { name: "Boontjes" });
    const group = within(sheet).getByRole("combobox", { name: "Voor wie" });
    expect(
      within(group)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Vriezer", "Voor Pip", "Voor iemand anders…"]);
    await userEvent.selectOptions(group, "Voor iemand anders…");
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Wie is het voor?" }), "Bo");
    await userEvent.click(within(sheet).getByRole("button", { name: "Bewaar" }));

    await waitFor(() =>
      expect(calls.find((call) => call.method === "PUT")?.body).toMatchObject({ forWhom: "Bo" }),
    );
    expect(await screen.findByRole("region", { name: "Voor Bo" })).toBeDefined();
  });

  it("pastes a list for an existing or a new person", async () => {
    const calls = serve(items());
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });
    const pip = await screen.findByRole("region", { name: "Voor Pip" });

    await userEvent.click(within(pip).getByRole("button", { name: "Plak een lijst" }));
    const sheet = screen.getByRole("dialog", { name: "Plak een lijst" });
    expect(
      await within(sheet).findByRole("button", { name: "Voor Pip", pressed: true }),
    ).toBeDefined();
    await userEvent.click(within(sheet).getByRole("button", { name: "Voor iemand anders…" }));
    await userEvent.click(within(sheet).getByRole("textbox", { name: "Lijst" }));
    await userEvent.paste("soep 2 bakjes");
    expect(within(sheet).getByRole("button", { name: "Voeg 1 toe" })).toHaveProperty(
      "disabled",
      true,
    );
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Voor wie" }), "Bo");
    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 1 toe" }));

    await waitFor(() =>
      expect(calls.find((call) => call.method === "POST")?.body).toEqual({
        items: [{ name: "Soep", count: 2, unit: "bakjes", forWhom: "Bo" }],
      }),
    );
  });

  it("moves an item to the other group in its sheet", async () => {
    const calls = serve(items());
    renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "Pas Pizzadeeg aan" }));
    const sheet = screen.getByRole("dialog", { name: "Pizzadeeg" });
    await userEvent.type(within(sheet).getByRole("spinbutton", { name: "Aantal" }), "2");
    await userEvent.type(within(sheet).getByRole("textbox", { name: "Eenheid" }), "bollen");
    await userEvent.selectOptions(within(sheet).getByRole("combobox", { name: "Voor wie" }), "Pip");
    await userEvent.click(within(sheet).getByRole("button", { name: "Bewaar" }));

    await waitFor(() =>
      expect(calls.find((call) => call.method === "PUT")?.body).toEqual({
        name: "Pizzadeeg",
        count: 2,
        unit: "bollen",
        forWhom: "Pip",
      }),
    );
  });

  describe("Plan", () => {
    const today = () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-12-16T10:00:00"));
    };

    it("puts an item on a day of next week with an amount and thaws it onto the week", async () => {
      today();
      const calls = serve(items());
      renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });

      await userEvent.click(await screen.findByRole("button", { name: "Plan Boontjes" }));
      const sheet = screen.getByRole("dialog", { name: "Boontjes op het menu" });
      expect(
        within(sheet).getByRole("button", { name: "Volgende week" }).getAttribute("aria-pressed"),
      ).toBe("true");
      expect(within(sheet).getByText("1 van 2 zakken")).toBeDefined();
      await userEvent.click(within(sheet).getByRole("button", { name: "Meer porties" }));
      expect(within(sheet).getByText("2 van 2 zakken")).toBeDefined();
      expect(within(sheet).getByRole("button", { name: "Meer porties" })).toHaveProperty(
        "disabled",
        true,
      );
      await userEvent.click(await within(sheet).findByRole("button", { name: /Ma 21/ }));
      await userEvent.click(within(sheet).getByRole("button", { name: "Zet op maandag" }));

      await waitFor(() =>
        expect(calls.find((call) => call.method === "PUT")).toEqual({
          method: "PUT",
          url: "/api/menu/days/2026-12-21",
          body: {
            away: [],
            guests: 1,
            dishes: [
              { recipe: null, text: "Gyoza", url: null, source: null },
              {
                recipe: null,
                text: "Boontjes",
                url: null,
                source: { kind: "freezer", id: 1, amount: 2 },
              },
            ],
          },
        }),
      );
      expect(await screen.findByRole("heading", { level: 1, name: "Weekmenu" })).toBeDefined();
      expect(calls.some((call) => call.url === "/api/menu/weeks/2026-W52")).toBe(true);
    });

    it("plans an item without a count without asking how many", async () => {
      today();
      const calls = serve(items());
      renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });

      await userEvent.click(await screen.findByRole("button", { name: "Plan Pizzadeeg" }));
      const sheet = screen.getByRole("dialog", { name: "Pizzadeeg op het menu" });
      expect(within(sheet).queryByRole("button", { name: "Meer porties" })).toBeNull();
      expect(await within(sheet).findByRole("button", { name: /Vr 25/ })).toHaveProperty(
        "disabled",
        true,
      );
      await userEvent.click(within(sheet).getByRole("button", { name: /Wo 23/ }));
      await userEvent.click(within(sheet).getByRole("button", { name: "Zet op woensdag" }));

      await waitFor(() =>
        expect(
          (calls.find((call) => call.method === "PUT")?.body as { dishes: unknown[] } | undefined)
            ?.dishes,
        ).toEqual([
          {
            recipe: null,
            text: "Pizzadeeg",
            url: null,
            source: { kind: "freezer", id: 2, amount: null },
          },
        ]),
      );
    });

    it("cannot plan what is already all on the menu", async () => {
      today();
      const all = items().map((item) =>
        item.id === 1 ? { ...item, planned: "2026-12-17", plannedAmount: 2 } : item,
      );
      serve(all);
      renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });

      expect(await screen.findByRole("button", { name: "Plan Boontjes" })).toHaveProperty(
        "disabled",
        true,
      );
    });

    it("closes with Escape and gives the focus back to the Plan button", async () => {
      today();
      serve(items());
      renderApp("/weekmenu/vriezer", undefined, { editor: "editor" });

      const plan = await screen.findByRole("button", { name: "Plan Boontjes" });
      await userEvent.click(plan);
      expect(screen.getByRole("dialog")).toBeDefined();
      await userEvent.keyboard("{Escape}");

      expect(screen.queryByRole("dialog")).toBeNull();
      expect(document.activeElement).toBe(plan);
    });
  });
});
