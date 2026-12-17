import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MenuIdea } from "../../shared/types.ts";
import { weekDates } from "../../shared/week.ts";
import { renderApp } from "../test/render.tsx";

interface Call {
  method: string;
  url: string;
  body: unknown;
}

function serve(ideas: MenuIdea[]) {
  const calls: Call[] = [];
  let next = 100;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method: init.method ?? "GET", url, body });
    if (url === "/api/menu/ideas" && init.method === "POST") {
      const { kind, items } = body as { kind: MenuIdea["kind"]; items: Omit<MenuIdea, "id">[] };
      const added = items.map((item) => ({ ...item, id: next++, kind }));
      ideas.push(...added);
      return Response.json(added, { status: 201 });
    }
    const patch = /^\/api\/menu\/ideas\/(\d+)$/.exec(url);
    if (patch && init.method === "PATCH") {
      const idea = ideas.find((item) => item.id === Number(patch[1]));
      if (idea) idea.pinned = (body as { pinned: boolean }).pinned;
      ideas.sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.id - b.id);
      return Response.json({ id: idea?.id });
    }
    if (url === "/api/menu/ideas") return Response.json(ideas);
    if (url === "/api/menu/freezer") return Response.json([]);
    const week = /\/api\/menu\/weeks\/(.+)$/.exec(url)?.[1];
    if (week) {
      return Response.json({
        week,
        themes: [null, null, null, null, null, null, null],
        household: [],
        days: weekDates(week).map((date) => ({ date, away: [], guests: 0, dishes: [] })),
      });
    }
    return Response.json({ id: 1 });
  });
  return calls;
}

const laterIdea = (): MenuIdea => ({
  id: 4,
  kind: "idea",
  text: "Linzencurry",
  url: null,
  planned: null,
  pinned: false,
  recipe: {
    slug: "linzencurry",
    title: "Linzencurry",
    chapter: "Hoofdgerechten",
    moment: "maaltijd",
    photoKey: null,
  },
});

const ideas = (): MenuIdea[] => [
  { id: 1, kind: "idea", text: "Pho", url: null, planned: null, pinned: false, recipe: null },
  {
    id: 2,
    kind: "idea",
    text: "Shakshuka",
    url: "https://www.example.test/shakshuka",
    planned: "2026-12-16",
    pinned: false,
    recipe: null,
  },
  {
    id: 3,
    kind: "easy",
    text: "Hamburgers",
    url: null,
    planned: null,
    pinned: false,
    recipe: null,
  },
];

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("InspirationPage", () => {
  it("shows ideas and easy dishes in their own section", async () => {
    serve(ideas());
    renderApp("/weekmenu/inspiratie", undefined, { editor: "editor" });

    const tabs = screen.getByRole("navigation", { name: "Weekmenu" });
    expect(
      within(tabs).getByRole("link", { name: "Inspiratie" }).getAttribute("aria-current"),
    ).toBe("page");
    const idea = await screen.findByRole("region", { name: "Ideetjes" });
    expect(
      within(idea)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["PhoPlan", "Shakshukaexample.testwo 16"]);
    expect(
      within(idea).getByRole("img", { name: "Gepland op woensdag 16 december" }),
    ).toBeDefined();
    expect(within(idea).getByRole("link", { name: "example.test" }).getAttribute("href")).toBe(
      "https://www.example.test/shakshuka",
    );
    const easy = screen.getByRole("region", { name: "Makkelijk" });
    expect(
      within(easy)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["HamburgersPlan"]);
  });

  it("offers Plan on every row, except an idea that is already planned", async () => {
    serve([
      ...ideas(),
      {
        id: 4,
        kind: "easy",
        text: "Pannenkoeken",
        url: null,
        planned: "2026-12-18",
        pinned: false,
        recipe: null,
      },
    ]);
    renderApp("/weekmenu/inspiratie", undefined, { editor: "editor" });

    expect(await screen.findByRole("button", { name: "Plan Pho" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Plan Hamburgers" })).toBeDefined();
    // An easy dish stays on its list, so it can be planned again.
    expect(screen.getByRole("button", { name: "Plan Pannenkoeken" })).toBeDefined();
    // An idea is tried once: planned, it only shows its day.
    expect(screen.queryByRole("button", { name: "Plan Shakshuka" })).toBeNull();
  });

  it("opens the day sheet from Plan", async () => {
    serve(ideas());
    renderApp("/weekmenu/inspiratie", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "Plan Pho" }));
    expect(screen.getByRole("dialog", { name: "Pho op het menu" })).toBeDefined();
  });

  it("adds an idea with Enter and keeps the field ready for the next", async () => {
    const calls = serve(ideas());
    renderApp("/weekmenu/inspiratie", undefined, { editor: "editor" });
    const field = await screen.findByRole("textbox", { name: "Nieuw ideetje" });

    await userEvent.type(field, "Bibimbap{Enter}");

    await waitFor(() =>
      expect(calls.find((call) => call.method === "POST")?.body).toEqual({
        kind: "idea",
        items: [{ text: "Bibimbap", url: null }],
      }),
    );
    const section = screen.getByRole("region", { name: "Ideetjes" });
    expect(await within(section).findByText("Bibimbap")).toBeDefined();
    expect(field).toHaveProperty("value", "");
    expect(document.activeElement).toBe(field);
  });

  it("pastes a list in one request and skips items already on it", async () => {
    const calls = serve(ideas());
    renderApp("/weekmenu/inspiratie", undefined, { editor: "editor" });
    const easy = await screen.findByRole("region", { name: "Makkelijk" });

    await userEvent.click(within(easy).getByRole("button", { name: "Plak een lijst" }));
    const sheet = screen.getByRole("dialog", { name: "Plak een lijst" });
    expect(
      within(sheet).getByRole("button", { name: "Makkelijk" }).getAttribute("aria-pressed"),
    ).toBe("true");
    await userEvent.click(within(sheet).getByRole("textbox"));
    await userEvent.paste("☐ Shoarma pita\n☐ hamburgers\n\n☐ Wraps met kip");
    expect(within(sheet).getByText("2 regels worden:")).toBeDefined();
    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 2 toe" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls.filter((call) => call.method === "POST")).toEqual([
      {
        method: "POST",
        url: "/api/menu/ideas",
        body: {
          kind: "easy",
          items: [
            { text: "Shoarma pita", url: null },
            { text: "Wraps met kip", url: null },
          ],
        },
      },
    ]);
    expect(await within(easy).findByText("Wraps met kip")).toBeDefined();
  });

  it("edits and removes an idea in its sheet", async () => {
    const calls = serve(ideas());
    renderApp("/weekmenu/inspiratie", undefined, { editor: "editor" });

    await userEvent.click(await screen.findByRole("button", { name: "Pas Pho aan" }));
    let sheet = screen.getByRole("dialog", { name: "Ideetje" });
    const text = within(sheet).getByRole("textbox", { name: "Gerecht" });
    await userEvent.clear(text);
    await userEvent.type(text, "Pho met kip");
    await userEvent.type(
      within(sheet).getByRole("textbox", { name: "Link" }),
      "https://example.test/pho",
    );
    await userEvent.click(within(sheet).getByRole("button", { name: "Bewaar" }));

    await waitFor(() =>
      expect(calls.find((call) => call.method === "PUT")).toEqual({
        method: "PUT",
        url: "/api/menu/ideas/1",
        body: { kind: "idea", text: "Pho met kip", url: "https://example.test/pho" },
      }),
    );

    await userEvent.click(await screen.findByRole("button", { name: "Pas Hamburgers aan" }));
    sheet = screen.getByRole("dialog", { name: "Makkelijk gerecht" });
    expect(within(sheet).queryByRole("textbox", { name: "Link" })).toBeNull();
    await userEvent.click(within(sheet).getByRole("button", { name: "Verwijder" }));
    await waitFor(() =>
      expect(calls.find((call) => call.method === "DELETE")?.url).toBe("/api/menu/ideas/3"),
    );
  });

  it("shows a recipe for later with its chapter and opens the recipe", async () => {
    serve([
      ...ideas(),
      {
        id: 4,
        kind: "idea",
        text: "Linzencurry",
        url: null,
        planned: null,
        pinned: false,
        recipe: {
          slug: "linzencurry",
          title: "Linzencurry",
          chapter: "Hoofdgerechten",
          moment: "maaltijd",
          photoKey: null,
        },
      },
    ]);
    renderApp("/weekmenu/inspiratie", undefined, { editor: "editor" });

    const section = await screen.findByRole("region", { name: "Ideetjes" });
    const row = (await within(section).findAllByRole("listitem")).at(-1) as HTMLElement;
    expect(row.textContent).toBe("LinzencurryRecept · HoofdgerechtenPlan");
    const link = within(row).getByRole("link", { name: "Linzencurry" });
    expect(link.getAttribute("href")).toBe("/recept/linzencurry");
    expect(within(row).queryByRole("button", { name: /Pas .* aan/ })).toBeNull();
  });

  it("takes a recipe for later off the list, with a way back", async () => {
    const calls = serve([...ideas(), laterIdea()]);
    renderApp("/weekmenu/inspiratie", undefined, { editor: "editor" });

    await userEvent.click(
      await screen.findByRole("button", { name: "Haal Linzencurry van de lijst" }),
    );
    const section = screen.getByRole("region", { name: "Ideetjes" });
    expect(within(section).queryByText("Linzencurry")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Van de lijst gehaald");

    await userEvent.click(screen.getByRole("button", { name: "Ongedaan maken" }));
    expect(within(section).getByText("Linzencurry")).toBeDefined();
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
  });

  it("only removes a recipe for later once the way back is gone", async () => {
    const calls = serve([...ideas(), laterIdea()]);
    const view = renderApp("/weekmenu/inspiratie", undefined, { editor: "editor" });

    await userEvent.click(
      await screen.findByRole("button", { name: "Haal Linzencurry van de lijst" }),
    );
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
    // Leaving the page lets it go through at once.
    view.unmount();
    await waitFor(() =>
      expect(calls.find((call) => call.method === "DELETE")?.url).toBe(
        "/api/menu/recipes/linzencurry/idea",
      ),
    );
  });

  it("has no remove button on a plain idea, which is removed in its sheet", async () => {
    serve(ideas());
    renderApp("/weekmenu/inspiratie", undefined, { editor: "editor" });
    await screen.findByRole("button", { name: "Plan Pho" });
    expect(screen.queryByRole("button", { name: /van de lijst$/ })).toBeNull();
  });

  it("asks visitors to log in and brings them back here", async () => {
    const calls = serve(ideas());
    const requestEdit = vi.fn();
    renderApp("/weekmenu/inspiratie", undefined, { editor: "anonymous", requestEdit });

    await userEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(requestEdit).toHaveBeenCalledWith("/weekmenu/inspiratie");
    expect(calls).toHaveLength(0);
  });
});

describe("pinning an idea", () => {
  it("pins an idea to the top at once and tells the server", async () => {
    const list = ideas();
    const calls = serve(list);
    renderApp("/weekmenu/inspiratie", undefined, { editor: "editor" });

    const section = await screen.findByRole("region", { name: "Ideetjes" });
    const pinButton = within(section).getByRole("button", { name: "Pin Shakshuka vast" });
    expect(pinButton.getAttribute("aria-pressed")).toBe("false");
    await userEvent.click(pinButton);

    const rows = within(section).getAllByRole("listitem");
    expect(rows[0]?.textContent).toContain("Shakshuka");
    expect(rows[0]?.hasAttribute("data-pinned")).toBe(true);
    expect(
      within(section)
        .getByRole("button", { name: "Maak Shakshuka los" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: "PATCH",
        url: "/api/menu/ideas/2",
        body: { pinned: true },
      }),
    );
  });
});

describe("repin", () => {
  const list = (): MenuIdea[] =>
    [1, 2, 3].map((id) => ({
      id,
      kind: "idea",
      text: `Idee ${id}`,
      url: null,
      planned: null,
      pinned: id === 3,
      recipe: null,
    }));

  it("puts a newly pinned idea first and an unpinned one back in its place", async () => {
    const { repin } = await import("./InspirationPage.tsx");
    expect(repin(list(), 2, true).map((idea) => idea.id)).toEqual([2, 3, 1]);
    const pinnedFirst = [list()[2], list()[0], list()[1]] as MenuIdea[];
    expect(repin(pinnedFirst, 3, false).map((idea) => idea.id)).toEqual([1, 2, 3]);
  });
});
