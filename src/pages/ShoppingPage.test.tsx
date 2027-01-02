import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FixedGrocery, ShoppingLine, ShoppingList } from "../../shared/types.ts";
import { addWeeks, isoWeekOf } from "../../shared/week.ts";
import { today } from "../menu/format.ts";
import { renderApp } from "../test/render.tsx";

interface Call {
  method: string;
  url: string;
  body: unknown;
}

const nextWeek = addWeeks(isoWeekOf(today()), 1);

const row = (line: Partial<ShoppingLine> & Pick<ShoppingLine, "key" | "name">): ShoppingLine => ({
  amount: null,
  unit: null,
  recipes: [],
  links: [],
  needs: [],
  weekCount: null,
  fixedCount: null,
  fixed: false,
  pantry: false,
  removed: false,
  category: "other",
  product: null,
  inCart: false,
  cart: null,
  ...line,
});

function shoppingList(week: string): ShoppingList {
  return {
    week,
    lines: [
      row({ key: "f:1", name: "eieren", fixed: true }),
      row({ key: "f:2", name: "haverdrink", fixed: true, amount: { min: 2, max: null } }),
      row({
        key: "n:yoghurt|el",
        name: "yoghurt",
        category: "dairy",
        amount: { min: 4, max: null },
        unit: "el",
        recipes: [
          { slug: "kip-uit-de-oven", title: "Kip uit de oven" },
          { slug: "linzencurry", title: "Linzencurry" },
        ],
      }),
      row({
        key: "n:rode linzen|g",
        name: "rode linzen",
        category: "pantry",
        amount: { min: 250, max: null },
        unit: "g",
        recipes: [{ slug: "linzencurry", title: "Linzencurry" }],
      }),
    ],
    check: [
      row({
        key: "n:komijn|tl",
        name: "komijn",
        amount: { min: 0.5, max: null },
        unit: "tl",
        pantry: true,
        recipes: [{ slug: "kip-uit-de-oven", title: "Kip uit de oven" }],
      }),
    ],
  };
}

function serve() {
  const calls: Call[] = [];
  const lists = new Map<string, ShoppingList>();
  const fixed: FixedGrocery[] = [
    { id: 1, name: "eieren", count: null },
    { id: 2, name: "haverdrink", count: 2 },
  ];
  let pantry = [
    { name: "bloem", category: "pantry" },
    { name: "komijn", category: "pantry" },
    { name: "zout", category: "pantry" },
    { name: "boter", category: "dairy" },
  ];
  let never = [{ name: "water", category: "other" }];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    const method = init.method ?? "GET";
    calls.push({ method, url, body });
    if (url === "/api/menu/shopping/fixed" && method === "POST") {
      const item = { id: 9, name: body.name, count: body.count, unit: body.unit ?? null };
      fixed.push(item);
      return Response.json(item, { status: 201 });
    }
    if (url === "/api/menu/shopping/fixed") return Response.json(fixed);
    if (url.startsWith("/api/menu/shopping/fixed/")) {
      const id = Number(url.split("/").pop());
      if (method === "DELETE")
        fixed.splice(
          fixed.findIndex((item) => item.id === id),
          1,
        );
      if (method === "PUT") {
        const item = fixed.find((other) => other.id === id);
        if (item) Object.assign(item, body);
        return Response.json(item);
      }
      return Response.json({ id });
    }
    if (url === "/api/menu/shopping/pantry" && method === "PUT") {
      const state = body.state ?? (body.pantry ? "pantry" : "list");
      const known = pantry.find((item) => item.name === body.name);
      const item = { name: body.name, category: known?.category ?? "other" };
      pantry = pantry.filter((other) => other.name !== body.name);
      never = never.filter((other) => other.name !== body.name);
      if (state === "pantry") pantry.push(item);
      if (state === "never") never.push(item);
      return Response.json({ key: body.name, pantry: state === "pantry", state });
    }
    if (url === "/api/menu/shopping/pantry") return Response.json(pantry);
    if (url === "/api/menu/shopping/never") return Response.json(never);
    if (url === "/api/menu/shopping/categories")
      return Response.json({ key: body.name, category: body.category });
    const marks = /\/api\/menu\/shopping\/([^/]+)\/marks$/.exec(url)?.[1];
    if (marks) return Response.json({ week: marks, key: body.key });
    const week = /\/api\/menu\/shopping\/([^/]+)$/.exec(url)?.[1];
    if (week) {
      const list = lists.get(week) ?? shoppingList(week);
      lists.set(week, list);
      return Response.json(list);
    }
    return Response.json([]);
  });
  return { calls, lists };
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const listRows = () => [
  ...document.querySelectorAll<HTMLElement>(".shopping-group .shopping-line"),
];

const groups = () =>
  [...document.querySelectorAll(".shopping-group h2")].map((heading) => heading.textContent);

describe("ShoppingPage", () => {
  it("shows next week's list: the fixed groceries on top, then the dishes' lines with their recipes", async () => {
    const { calls } = serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });

    await screen.findByText("yoghurt");
    expect(calls.some((call) => call.url === `/api/menu/shopping/${nextWeek}`)).toBe(true);
    expect(screen.getByRole("link", { name: "Boodschappen" }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(listRows().map((item) => item.querySelector(".shopping-text")?.textContent)).toEqual([
      "eieren",
      "2 haverdrink",
      "4 el yoghurt",
      "250 g rode linzen",
    ]);
    expect(
      screen.getByText(
        (_, element) =>
          element?.classList.contains("shopping-from") === true &&
          element.textContent === "voor Kip uit de oven · voor Linzencurry",
      ),
    ).toBeDefined();
    const check = screen.getByRole("region", { name: "Even checken" });
    expect(within(check).getByRole("button", { name: "komijn" })).toBeDefined();
    expect(
      within(check).getByText(
        "Uit de vaste voorraad. Bijna op? Tik erop, dan komt het op de lijst.",
      ),
    ).toBeDefined();
  });

  it("puts the lines under their kind of product, in a fixed order", async () => {
    serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");

    expect(groups()).toEqual(["Vaste boodschappen", "Zuivel, kaas en eieren", "Houdbaar"]);
    const dairy = screen.getByRole("region", { name: "Zuivel, kaas en eieren" });
    expect(within(dairy).getByText("yoghurt")).toBeDefined();
  });

  it("changes the kind of product of a name from its sheet", async () => {
    const { calls } = serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");

    await userEvent.click(screen.getByRole("button", { name: "Meer over rode linzen" }));
    const sheet = screen.getByRole("dialog", { name: "rode linzen" });
    // The kinds wait behind one row, so the sheet stays calm.
    const kind = within(sheet).getByRole("button", { name: "Soort: Houdbaar" });
    expect(kind.getAttribute("aria-expanded")).toBe("false");
    expect(within(sheet).queryByRole("radio", { name: "Groente en fruit" })).toBeNull();

    await userEvent.click(kind);
    expect(kind.getAttribute("aria-expanded")).toBe("true");
    expect(
      (within(sheet).getByRole("radio", { name: "Houdbaar" }) as HTMLInputElement).checked,
    ).toBe(true);
    await userEvent.click(within(sheet).getByRole("radio", { name: "Groente en fruit" }));
    expect(within(sheet).queryByRole("radio", { name: "Groente en fruit" })).toBeNull();
    expect(within(sheet).getByRole("button", { name: "Soort: Groente en fruit" })).toBeDefined();

    expect(calls.at(-1)).toMatchObject({
      method: "PUT",
      url: "/api/menu/shopping/categories",
      body: { name: "rode linzen", category: "produce" },
    });
    expect(groups()).toEqual(["Vaste boodschappen", "Groente en fruit", "Zuivel, kaas en eieren"]);
  });

  it("says when a dish is made for its own number of eaters (TASK-114)", async () => {
    serve();
    const base = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const response = await base(url, init);
      if (url !== `/api/menu/shopping/${nextWeek}`) return response;
      const shopping = (await response.json()) as ShoppingList;
      return Response.json({
        ...shopping,
        lines: shopping.lines.map((line) =>
          line.name === "yoghurt"
            ? {
                ...line,
                recipes: [
                  { slug: "kip-uit-de-oven", title: "Kip uit de oven", servings: 2 },
                  {
                    slug: "gyros",
                    title: "Gyros",
                    via: { slug: "tzatziki", title: "Tzatziki" },
                    servings: 3,
                  },
                ],
              }
            : line,
        ),
      });
    });
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    const from = await screen.findByText(
      (_, element) =>
        element?.classList.contains("shopping-from") === true &&
        element.textContent === "voor Kip uit de oven (2 p) · voor Gyros (3 p) › Tzatziki",
    );
    // The number stays in view when the dish's name gives way.
    expect(
      within(from)
        .getAllByText(/^\(\d p\)$/)
        .map((e) => e.className),
    ).toEqual(["shopping-eaters", "shopping-eaters"]);
  });

  it("copies the list per kind of product", async () => {
    serve();
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");

    await userEvent.click(screen.getByRole("button", { name: "Kopieer lijst" }));

    expect(writeText).toHaveBeenCalledWith(
      "Vaste boodschappen\neieren\n2 haverdrink\n\nZuivel, kaas en eieren\n4 el yoghurt (voor Kip uit de oven · voor Linzencurry)\n\nHoudbaar\n250 g rode linzen (voor Linzencurry)",
    );
  });

  it("shows a calm empty state with a link to the week menu when no recipes are planned", async () => {
    serve();
    const later = addWeeks(nextWeek, 1);
    vi.stubGlobal("fetch", async (url: string) => {
      if (url === `/api/menu/shopping/${later}`)
        return Response.json({
          ...shoppingList(later),
          lines: shoppingList(later).lines.filter((line) => line.fixed),
          check: [],
        });
      return Response.json([]);
    });
    renderApp(`/weekmenu/boodschappen?week=${later}`, undefined, { editor: "editor" });

    const empty = await screen.findByRole("region", {
      name: "Nog geen recepten op het menu voor deze week.",
    });
    expect(
      within(empty).getByRole("link", { name: "Naar het weekmenu" }).getAttribute("href"),
    ).toBe(`/weekmenu?week=${later}`);
    expect(screen.getByText("haverdrink")).toBeDefined();
  });

  it("switches to another week", async () => {
    const { calls } = serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");

    await userEvent.click(screen.getByRole("button", { name: "Volgende week" }));

    await waitFor(() =>
      expect(calls.at(-1)?.url).toBe(`/api/menu/shopping/${addWeeks(nextWeek, 1)}`),
    );
  });

  it("takes a line off for this week and puts it back", async () => {
    const { calls } = serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");

    await userEvent.click(
      screen.getByRole("button", { name: "Haal rode linzen weg voor deze week" }),
    );

    expect(screen.queryByText("rode linzen")).toBeNull();
    expect(calls.at(-1)?.body).toEqual({ key: "n:rode linzen|g", removed: true });
    await userEvent.click(screen.getByRole("button", { name: "1 weggehaald voor deze week" }));
    await userEvent.click(screen.getByRole("button", { name: "Zet rode linzen terug" }));
    expect(calls.at(-1)?.body).toEqual({ key: "n:rode linzen|g", removed: false });
    expect(screen.getByText("rode linzen")).toBeDefined();
  });

  it("puts a pantry ingredient on this week's list from 'Even checken', and takes it off again", async () => {
    const { calls } = serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");

    const chip = within(screen.getByRole("region", { name: "Even checken" })).getByRole("button", {
      name: "komijn",
    });
    await userEvent.click(chip);

    expect(chip.getAttribute("aria-pressed")).toBe("true");
    expect(calls.at(-1)?.body).toEqual({ key: "n:komijn|tl", added: true });
    expect(listRows().map((item) => item.querySelector(".shopping-text")?.textContent)).toContain(
      "½ tl komijn",
    );
    await userEvent.click(chip);
    expect(calls.at(-1)?.body).toEqual({ key: "n:komijn|tl", added: false });
  });

  it("puts an ingredient in the pantry from its line", async () => {
    const { calls } = serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");

    await userEvent.click(screen.getByRole("button", { name: "Meer over yoghurt" }));
    const sheet = screen.getByRole("dialog", { name: "yoghurt" });
    await userEvent.click(within(sheet).getByRole("radio", { name: "Vaste voorraad" }));

    expect(calls.find((call) => call.url === "/api/menu/shopping/pantry")?.body).toEqual({
      name: "yoghurt",
      state: "pantry",
    });
    const check = screen.getByRole("region", { name: "Even checken" });
    expect(within(check).getByRole("button", { name: "yoghurt" })).toBeDefined();
  });

  it("never orders a name, folded away at the bottom of the list, and puts it back", async () => {
    const { calls } = serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");

    await userEvent.click(screen.getByRole("button", { name: "Meer over yoghurt" }));
    const sheet = screen.getByRole("dialog", { name: "yoghurt" });
    await userEvent.click(within(sheet).getByRole("radio", { name: "Nooit bestellen" }));

    expect(calls.at(-1)?.body).toEqual({ name: "yoghurt", state: "never" });
    expect(screen.queryByRole("button", { name: "Meer over yoghurt" })).toBeNull();
    const toggle = screen.getByRole("button", { name: "Nooit bestellen · 1" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(toggle);
    await userEvent.click(screen.getByRole("button", { name: "Zet yoghurt terug op de lijst" }));

    expect(calls.at(-1)?.body).toEqual({ name: "yoghurt", state: "list" });
    expect(await screen.findByRole("button", { name: "Meer over yoghurt" })).toBeDefined();
    expect(screen.queryByRole("button", { name: /^Nooit bestellen/ })).toBeNull();
  });

  it("ticks a line off on this phone, per week, and keeps it after a reload", async () => {
    const { calls } = serve();
    const { unmount } = renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");
    const before = calls.length;

    await userEvent.click(screen.getByRole("button", { name: "Vink yoghurt af" }));

    expect(
      screen.getByRole("button", { name: "Vink yoghurt af" }).getAttribute("aria-pressed"),
    ).toBe("true");
    // Ticking stays on the phone: nothing goes to the server.
    expect(calls.length).toBe(before);
    unmount();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");
    expect(
      screen.getByRole("button", { name: "Vink yoghurt af" }).getAttribute("aria-pressed"),
    ).toBe("true");

    await userEvent.click(screen.getByRole("button", { name: "Volgende week" }));
    await waitFor(() =>
      expect(calls.at(-1)?.url).toBe(`/api/menu/shopping/${addWeeks(nextWeek, 1)}`),
    );
    expect(
      (await screen.findByRole("button", { name: "Vink yoghurt af" })).getAttribute("aria-pressed"),
    ).toBe("false");
  });

  it("takes a line off for this week from its sheet", async () => {
    const { calls } = serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");

    await userEvent.click(screen.getByRole("button", { name: "Meer over rode linzen" }));
    const sheet = screen.getByRole("dialog", { name: "rode linzen" });
    expect(within(sheet).getByText(/250 g · voor Linzencurry/)).toBeDefined();
    // Dogfood (2 Jan): named like the cross on the line.
    expect(within(sheet).queryByRole("button", { name: "Deze week niet" })).toBeNull();
    await userEvent.click(within(sheet).getByRole("button", { name: "Weghalen" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls.at(-1)?.body).toEqual({ key: "n:rode linzen|g", removed: true });
  });

  it("moves every line of a name into the pantry, whatever its unit or brackets", async () => {
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      if ((init.method ?? "GET") !== "GET") return Response.json({});
      if (
        /\/api\/menu\/shopping\/[^/]+$/.test(url) &&
        !url.endsWith("pantry") &&
        !url.endsWith("fixed")
      )
        return Response.json({
          week: nextWeek,
          lines: [
            row({
              key: "n:yoghurt|el",
              name: "yoghurt",
              amount: { min: 4, max: null },
              unit: "el",
            }),
            row({
              key: "n:yoghurt (grieks)|g",
              name: "yoghurt (grieks)",
              amount: { min: 200, max: null },
              unit: "g",
            }),
            row({ key: "n:ui|", name: "ui", amount: { min: 1, max: null } }),
          ],
          check: [],
        });
      return Response.json([]);
    });
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("ui");

    await userEvent.click(screen.getByRole("button", { name: "Meer over yoghurt" }));
    await userEvent.click(screen.getByRole("radio", { name: "Vaste voorraad" }));

    expect(listRows().map((item) => item.querySelector(".shopping-text")?.textContent)).toEqual([
      "1 ui",
    ]);
    const check = screen.getByRole("region", { name: "Even checken" });
    expect(
      within(check)
        .getAllByRole("button")
        .map((chip) => chip.textContent),
    ).toEqual(["yoghurt", "yoghurt (grieks)"]);
  });

  it("returns a pantry line taken off the list to its chip, not to 'weggehaald'", async () => {
    const { calls } = serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");
    const check = () => screen.getByRole("region", { name: "Even checken" });
    await userEvent.click(within(check()).getByRole("button", { name: "komijn" }));

    await userEvent.click(screen.getByRole("button", { name: "Haal komijn weg voor deze week" }));

    expect(calls.at(-1)?.body).toEqual({ key: "n:komijn|tl", added: false });
    expect(
      within(check()).getByRole("button", { name: "komijn" }).getAttribute("aria-pressed"),
    ).toBe("false");
    expect(screen.queryByRole("button", { name: /weggehaald voor deze week/ })).toBeNull();
  });

  it("shows the list of the week it switched to last, even when an earlier answer comes late", async () => {
    const answers = new Map<string, (list: ShoppingList) => void>();
    vi.stubGlobal("fetch", (url: string) => {
      const week = /\/api\/menu\/shopping\/([^/]+)$/.exec(url)?.[1];
      if (!week || week === "pantry" || week === "fixed") return Promise.resolve(Response.json([]));
      return new Promise<Response>((resolve) => {
        answers.set(week, (list) => resolve(Response.json(list)));
      });
    });
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await waitFor(() => expect(answers.has(nextWeek)).toBe(true));
    await userEvent.click(screen.getByRole("button", { name: "Volgende week" }));
    const later = addWeeks(nextWeek, 1);
    await waitFor(() => expect(answers.has(later)).toBe(true));

    answers.get(later)?.({
      ...shoppingList(later),
      lines: [row({ key: "n:prei|", name: "prei" })],
    });
    await screen.findByText("prei");
    answers.get(nextWeek)?.(shoppingList(nextWeek));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText("yoghurt")).toBeNull();
    expect(screen.getByText("prei")).toBeDefined();
  });

  it("copies the lines that are not taken off as plain text", async () => {
    serve();
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");
    await userEvent.click(screen.getByRole("button", { name: "Haal yoghurt weg voor deze week" }));

    await userEvent.click(screen.getByRole("button", { name: "Kopieer lijst" }));

    expect(writeText).toHaveBeenCalledWith(
      "Vaste boodschappen\neieren\n2 haverdrink\n\nHoudbaar\n250 g rode linzen (voor Linzencurry)",
    );
    expect(await screen.findByText("Lijst gekopieerd · 3 regels")).toBeDefined();
  });

  it("leaves the lines ticked off on this phone out of the copy", async () => {
    serve();
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");
    await userEvent.click(screen.getByRole("button", { name: "Vink eieren af" }));

    await userEvent.click(screen.getByRole("button", { name: "Kopieer lijst" }));

    expect(writeText).toHaveBeenCalledWith(
      "Vaste boodschappen\n2 haverdrink\n\nZuivel, kaas en eieren\n4 el yoghurt (voor Kip uit de oven · voor Linzencurry)\n\nHoudbaar\n250 g rode linzen (voor Linzencurry)",
    );
  });

  it("links the fixed groceries to Mijn to change them", async () => {
    serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    const fixed = await screen.findByRole("region", { name: "Vaste boodschappen" });
    expect(within(fixed).getByRole("link", { name: "Wijzig" }).getAttribute("href")).toBe(
      "/beheer/boodschappen",
    );
  });
});

describe("Boodschappen in Mijn", () => {
  it("adds and removes fixed groceries and takes a name out of the pantry", async () => {
    const { calls } = serve();
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });

    const fixedList = await screen.findByRole("region", { name: "Vaste boodschappen" });
    expect(within(fixedList).getByRole("button", { name: "Wijzig haverdrink" })).toBeDefined();
    await userEvent.type(screen.getByRole("textbox", { name: "Nieuwe vaste boodschap" }), "brood");
    await userEvent.click(screen.getByRole("button", { name: "Voeg toe" }));
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      name: "brood",
      count: null,
      unit: null,
    });
    expect(await within(fixedList).findByText("brood")).toBeDefined();

    await userEvent.click(screen.getByRole("button", { name: "Haal eieren weg" }));
    expect(calls.at(-1)).toMatchObject({ method: "DELETE", url: "/api/menu/shopping/fixed/1" });

    const pantry = screen.getByRole("region", { name: "Vaste voorraad" });
    await userEvent.click(
      await within(pantry).findByRole("button", { name: "Zet komijn terug op de lijst" }),
    );
    expect(calls.at(-1)?.body).toEqual({ name: "komijn", state: "list" });
    expect(within(pantry).queryByText("komijn")).toBeNull();
    expect(await screen.findByText("Komt weer op de lijst.")).toBeDefined();
  });

  it("reads each fixed grocery as text and adds one in the same order", async () => {
    const { calls } = serve();
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });
    const fixedList = await screen.findByRole("region", { name: "Vaste boodschappen" });

    await within(fixedList).findByText("eieren");
    const rows = within(fixedList)
      .getAllByRole("button", { name: /^Wijzig / })
      .map((row) => row.textContent);
    expect(rows).toEqual(["eieren", "2 haverdrink"]);
    expect(fixedList.querySelector(".fixed-list select")).toBeNull();

    const form = within(fixedList).getByRole("form", { name: "Nieuwe vaste boodschap" });
    expect(
      within(form)
        .getAllByRole("textbox")
        .concat(within(form).getAllByRole("combobox"))
        .map((field) => field.getAttribute("aria-label")),
    ).toEqual(["Aantal", "Nieuwe vaste boodschap", "Eenheid"]);
    const order = [...form.querySelectorAll("input, select")].map((field) =>
      field.getAttribute("aria-label"),
    );
    expect(order).toEqual(["Aantal", "Eenheid", "Nieuwe vaste boodschap"]);

    await userEvent.type(within(form).getByRole("textbox", { name: "Aantal" }), "6");
    await userEvent.selectOptions(within(form).getByRole("combobox", { name: "Eenheid" }), "pak");
    await userEvent.type(
      within(form).getByRole("textbox", { name: "Nieuwe vaste boodschap" }),
      "appels",
    );
    await userEvent.click(within(form).getByRole("button", { name: "Voeg toe" }));
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      name: "appels",
      count: 6,
      unit: "pak",
    });
    expect(await within(fixedList).findByRole("button", { name: "Wijzig appels" })).toHaveProperty(
      "textContent",
      "6 pakken appels",
    );
  });

  it("writes no unit for pieces, and edits a fixed grocery in place", async () => {
    const { calls } = serve();
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });
    const fixedList = await screen.findByRole("region", { name: "Vaste boodschappen" });

    await userEvent.click(
      await within(fixedList).findByRole("button", { name: "Wijzig haverdrink" }),
    );
    const edit = within(fixedList).getByRole("form", { name: "Wijzig haverdrink" });
    expect(within(edit).getByRole("textbox", { name: "Naam" })).toHaveProperty(
      "value",
      "haverdrink",
    );
    await userEvent.clear(within(edit).getByRole("textbox", { name: "Aantal" }));
    await userEvent.type(within(edit).getByRole("textbox", { name: "Aantal" }), "6");
    await userEvent.selectOptions(within(edit).getByRole("combobox", { name: "Eenheid" }), "stuk");
    await userEvent.click(within(edit).getByRole("button", { name: "Bewaar" }));

    expect(calls.at(-1)).toMatchObject({
      method: "PUT",
      url: "/api/menu/shopping/fixed/2",
      body: { name: "haverdrink", count: 6, unit: "stuk" },
    });
    expect(
      await within(fixedList).findByRole("button", { name: "Wijzig haverdrink" }),
    ).toHaveProperty("textContent", "6 haverdrink");

    await userEvent.click(within(fixedList).getByRole("button", { name: "Wijzig eieren" }));
    await userEvent.keyboard("{Escape}");
    expect(within(fixedList).queryByRole("form", { name: "Wijzig eieren" })).toBeNull();
    expect(document.activeElement).toBe(
      within(fixedList).getByRole("button", { name: "Wijzig eieren" }),
    );
  });

  it("shows the fixed stock per kind, with Nooit bestellen in the same place", async () => {
    const { calls } = serve();
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });
    const pantry = await screen.findByRole("region", { name: "Vaste voorraad" });

    await within(pantry).findByText("komijn");
    expect(
      within(pantry)
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(["Zuivel, kaas en eieren", "Houdbaar", "Nooit bestellen"]);

    await userEvent.click(within(pantry).getByRole("button", { name: "Nooit boter bestellen" }));
    expect(calls.at(-1)?.body).toEqual({ name: "boter", state: "never" });
    const never = within(pantry).getByRole("list", { name: "Nooit bestellen" });
    expect(within(never).getByText("boter")).toBeDefined();

    await userEvent.click(
      within(never).getByRole("button", { name: "Zet water in de vaste voorraad" }),
    );
    expect(calls.at(-1)?.body).toEqual({ name: "water", state: "pantry" });
  });

  it("names Boodschappen in Mijn after the fixed groceries and the fixed stock", async () => {
    serve();
    renderApp("/beheer", undefined, { editor: "editor" });
    expect(await screen.findByText("Vaste boodschappen en de vaste voorraad")).toBeDefined();
  });
});
