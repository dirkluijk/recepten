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

function serve(
  info: {
    lastEaten: string | null;
    timesThisYear: number;
    nextPlanned: string | null;
    idea?: number | null;
  } = {
    lastEaten: "2026-11-29",
    timesThisYear: 4,
    nextPlanned: "2026-12-20",
  },
) {
  const calls: { method: string; url: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    calls.push({
      method: init.method ?? "GET",
      url,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (url.endsWith("/idea") && init.method === "POST")
      return Response.json({ id: 7, kind: "idea", text: "Linzencurry" }, { status: 201 });
    if (url.endsWith("/idea") && init.method === "DELETE") return Response.json({ removed: 1 });
    if (url.startsWith("/api/menu/recipes/")) return Response.json({ idea: null, ...info });
    const week = /\/api\/menu\/weeks\/(.+)$/.exec(url)?.[1];
    if (week) {
      const menu: MenuWeek = {
        week,
        themes: [null, null, null, null, null, null, null],
        household,
        days: weekDates(week).map((date, index) => ({
          date,
          away: index === 4 ? household.map((member) => member.id) : [],
          guests: 0,
          dishes:
            index === 3
              ? [
                  { recipe: null, text: "Gyoza", url: null, source: null },
                  { recipe: null, text: "Rijst", url: null, source: null },
                ]
              : [],
        })),
      };
      return Response.json(menu);
    }
    return Response.json({ ok: true }, { status: 201 });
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

describe("recipe page and the week menu", () => {
  it("shows when the recipe was eaten and when it is planned", async () => {
    const calls = serve();
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    const block = await screen.findByRole("region", { name: "Weekmenu" });
    expect(block.textContent).toContain("Laatst gegeten zo 29 nov · dit jaar 4 keer");
    expect(within(block).getByRole("link", { name: "Wat aten we?" }).getAttribute("href")).toBe(
      "/weekmenu/geschiedenis?datum=2026-11-29",
    );
    expect(block.textContent).toContain("Op het menu zo 20 dec");
    expect(calls[0]?.url).toBe("/api/menu/recipes/linzencurry?today=2026-12-16");
  });

  it("says a drink was drunk and links to that day", async () => {
    serve();
    renderApp("/recept/gemberlimonade", undefined, { editor: "editor" });

    const block = await screen.findByRole("region", { name: "Weekmenu" });
    expect(block.textContent).toContain("Laatst gedronken zo 29 nov · dit jaar 4 keer");
    expect(within(block).getByRole("link", { name: "Bekijk die dag" }).getAttribute("href")).toBe(
      "/weekmenu/geschiedenis?datum=2026-11-29",
    );
  });

  it("shows nothing and asks nothing for visitors", () => {
    const calls = serve();
    renderApp("/recept/linzencurry");

    expect(screen.queryByRole("region", { name: "Weekmenu" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Zet op het weekmenu" })).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("hides itself when the session is gone", async () => {
    const calls = serve();
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push({ method: "GET", url, body: undefined });
      return Response.json({ error: "Log in" }, { status: 401 });
    });
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    await waitFor(() =>
      expect(calls.filter((call) => call.url.startsWith("/api/menu/"))).toHaveLength(1),
    );
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Zet op het weekmenu" })).toBeNull(),
    );
    expect(screen.queryByRole("region", { name: "Weekmenu" })).toBeNull();
    // The comments hide themselves too.
    await waitFor(() => expect(screen.queryByRole("region", { name: "Opmerkingen" })).toBeNull());
  });

  it("puts the recipe on Ideetjes for later, with a way back", async () => {
    const calls = serve();
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "Voor later" }));
    expect(calls.at(-1)).toMatchObject({
      method: "POST",
      url: "/api/menu/recipes/linzencurry/idea",
    });
    const onList = await screen.findByRole("button", { name: "In ideetjes" });
    expect(onList.getAttribute("aria-pressed")).toBe("true");
    expect(await screen.findByText("Bij ideetjes gezet")).toBeDefined();

    await userEvent.click(screen.getByRole("button", { name: "Ongedaan maken" }));
    expect(calls.at(-1)).toMatchObject({
      method: "DELETE",
      url: "/api/menu/recipes/linzencurry/idea",
    });
    expect(
      (await screen.findByRole("button", { name: "Voor later" })).getAttribute("aria-pressed"),
    ).toBe("false");
  });

  it("says a recipe is on Ideetjes already and takes it off with another tap", async () => {
    const calls = serve({ lastEaten: null, timesThisYear: 0, nextPlanned: null, idea: 5 });
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "In ideetjes" }));
    expect(calls.at(-1)).toMatchObject({
      method: "DELETE",
      url: "/api/menu/recipes/linzencurry/idea",
    });
    expect(await screen.findByRole("button", { name: "Voor later" })).toBeDefined();
  });

  it("closes the toast once taking it off is undone", async () => {
    const calls = serve({ lastEaten: null, timesThisYear: 0, nextPlanned: null, idea: 5 });
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "In ideetjes" }));
    expect(await screen.findByText("Van ideetjes gehaald")).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Ongedaan maken" }));

    expect(calls.at(-1)).toMatchObject({ method: "POST" });
    expect(await screen.findByRole("button", { name: "In ideetjes" })).toBeDefined();
    expect(screen.queryByText("Van ideetjes gehaald")).toBeNull();
    expect(screen.queryByRole("button", { name: "Ongedaan maken" })).toBeNull();
  });

  it("keeps the button as it was when saving fails", async () => {
    serve();
    const served = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
      url.endsWith("/idea")
        ? Response.json({ error: "Dit recept bestaat niet (meer)." }, { status: 404 })
        : served(url, init),
    );
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "Voor later" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Dit recept bestaat niet (meer).");
    expect(screen.getByRole("button", { name: "Voor later" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
  });

  it("opens the sheet on next week, with this week one tap away", async () => {
    serve({ lastEaten: null, timesThisYear: 0, nextPlanned: null });
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "Zet op het weekmenu" }));
    const sheet = screen.getByRole("dialog", { name: "Linzencurry op het menu" });
    expect(
      within(sheet).getByRole("button", { name: "Volgende week" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(await within(sheet).findByRole("button", { name: /Ma 21/ })).toBeDefined();

    await userEvent.click(within(sheet).getByRole("button", { name: "Deze week" }));
    expect(await within(sheet).findByRole("button", { name: /Ma 14/ })).toBeDefined();
  });

  it("shows what is already planned on each day", async () => {
    serve({ lastEaten: null, timesThisYear: 0, nextPlanned: null });
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "Zet op het weekmenu" }));
    const sheet = screen.getByRole("dialog", { name: "Linzencurry op het menu" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Volgende week" }));

    const thursday = await within(sheet).findByRole("button", { name: /Do 24/ });
    expect(thursday.textContent).toBe("Do 24Gyoza, Rijst");
    expect(within(sheet).getByRole("button", { name: /Wo 23/ }).textContent).toBe("Wo 23nog niets");
    const friday = within(sheet).getByRole("button", { name: /Vr 25/ });
    expect(friday.textContent).toBe("Vr 25niemand thuis");
    expect(friday).toHaveProperty("disabled", true);
  });

  it("keeps seven day rows while the other week loads", async () => {
    serve({ lastEaten: null, timesThisYear: 0, nextPlanned: null });
    const served = globalThis.fetch;
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url.endsWith("2026-W51")) await gate;
      return served(url, init);
    });
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "Zet op het weekmenu" }));
    const sheet = screen.getByRole("dialog", { name: "Linzencurry op het menu" });
    await within(sheet).findByRole("button", { name: /Do 24/ });
    const loadedRows = sheet.querySelectorAll(".add-menu-day");
    expect(loadedRows).toHaveLength(7);

    await userEvent.click(within(sheet).getByRole("button", { name: "Deze week" }));
    const days = sheet.querySelector(".add-menu-days");
    expect(days?.getAttribute("aria-busy")).toBe("true");
    const loadingRows = [...sheet.querySelectorAll(".add-menu-day")];
    expect(loadingRows).toHaveLength(7);
    expect(loadingRows.map((row) => row.querySelector(".add-menu-day-name")?.textContent)).toEqual([
      "Ma 14",
      "Di 15",
      "Wo 16",
      "Do 17",
      "Vr 18",
      "Za 19",
      "Zo 20",
    ]);
    expect(loadingRows.every((row) => row.querySelector(".add-menu-day-plan"))).toBe(true);

    release();
    expect(await within(sheet).findByRole("button", { name: /Do 17/ })).toBeDefined();
    expect(days?.getAttribute("aria-busy")).toBe("false");
    expect(sheet.querySelectorAll(".add-menu-day")).toHaveLength(7);
  });

  it("forgets a failed load when the week changes or the sheet opens again", async () => {
    serve({ lastEaten: null, timesThisYear: 0, nextPlanned: null });
    const served = globalThis.fetch;
    let failNextWeek = true;
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url.endsWith("2026-W52") && failNextWeek) return new Response("{}", { status: 500 });
      if (url.endsWith("2026-W51")) await gate;
      return served(url, init);
    });
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "Zet op het weekmenu" }));
    let sheet = screen.getByRole("dialog", { name: "Linzencurry op het menu" });
    expect((await within(sheet).findByRole("alert")).textContent).toBe(
      "Het weekmenu laden lukt niet.",
    );

    await userEvent.click(within(sheet).getByRole("button", { name: "Deze week" }));
    expect(within(sheet).queryByRole("alert")).toBeNull();
    expect(sheet.querySelector(".add-menu-days")?.getAttribute("aria-busy")).toBe("true");
    expect(sheet.querySelectorAll(".add-menu-day")).toHaveLength(7);
    release();
    expect(await within(sheet).findByRole("button", { name: /Do 17/ })).toBeDefined();

    await userEvent.click(within(sheet).getByRole("button", { name: "Annuleer" }));
    failNextWeek = false;
    await userEvent.click(screen.getByRole("button", { name: "Zet op het weekmenu" }));
    sheet = screen.getByRole("dialog", { name: "Linzencurry op het menu" });
    expect(await within(sheet).findByRole("button", { name: /Do 24/ })).toBeDefined();
    expect(within(sheet).queryByRole("alert")).toBeNull();
  });

  it("puts the recipe on a day of the menu", async () => {
    const calls = serve({ lastEaten: null, timesThisYear: 0, nextPlanned: null });
    renderApp("/recept/linzencurry", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "Zet op het weekmenu" }));
    const sheet = screen.getByRole("dialog", { name: "Linzencurry op het menu" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Volgende week" }));
    expect(await within(sheet).findByRole("button", { name: /Vr 25/ })).toHaveProperty(
      "disabled",
      true,
    );
    await userEvent.click(within(sheet).getByRole("button", { name: /Wo 23/ }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Zet op woensdag" }));

    await waitFor(() => expect(calls.some((call) => call.method === "POST")).toBe(true));
    expect(calls.find((call) => call.method === "POST")).toEqual({
      method: "POST",
      url: "/api/menu/days/2026-12-23/recipes",
      body: { recipe: "linzencurry" },
    });
    expect(await screen.findByText("Op het menu gezet")).toBeDefined();
  });
});
