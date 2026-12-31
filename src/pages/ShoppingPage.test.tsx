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
  fixed: false,
  pantry: false,
  removed: false,
  ticked: false,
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
  let pantry = ["bloem", "komijn", "zout"];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    const method = init.method ?? "GET";
    calls.push({ method, url, body });
    if (url === "/api/menu/shopping/fixed" && method === "POST") {
      const item = { id: 9, name: body.name, count: body.count };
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
      return Response.json({ id });
    }
    if (url === "/api/menu/shopping/pantry" && method === "PUT") {
      pantry = body.pantry ? [...pantry, body.name] : pantry.filter((name) => name !== body.name);
      return Response.json({ key: body.name, pantry: body.pantry });
    }
    if (url === "/api/menu/shopping/pantry") return Response.json(pantry);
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

const listRows = () =>
  within(screen.getByRole("region", { name: "Boodschappen" })).getAllByRole("listitem");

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
    expect(screen.getByText("Kip uit de oven · Linzencurry")).toBeDefined();
    const check = screen.getByRole("region", { name: "Even checken" });
    expect(within(check).getByRole("button", { name: "komijn" })).toBeDefined();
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

  it("ticks a line off and keeps that for the household", async () => {
    const { calls } = serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");

    await userEvent.click(screen.getByRole("button", { name: "Vink yoghurt af" }));

    expect(
      screen.getByRole("button", { name: "Vink yoghurt af" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(calls.at(-1)).toEqual({
      method: "PUT",
      url: `/api/menu/shopping/${nextWeek}/marks`,
      body: { key: "n:yoghurt|el", ticked: true },
    });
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
    await userEvent.click(screen.getByRole("checkbox", { name: "In de voorraadkast" }));

    expect(calls.find((call) => call.url === "/api/menu/shopping/pantry")?.body).toEqual({
      name: "yoghurt",
      pantry: true,
    });
    const check = screen.getByRole("region", { name: "Even checken" });
    expect(within(check).getByRole("button", { name: "yoghurt" })).toBeDefined();
  });

  it("copies the open lines as plain text", async () => {
    serve();
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("yoghurt");
    await userEvent.click(screen.getByRole("button", { name: "Vink yoghurt af" }));

    await userEvent.click(screen.getByRole("button", { name: "Kopieer lijst" }));

    expect(writeText).toHaveBeenCalledWith("eieren\n2 haverdrink\n250 g rode linzen");
    expect(await screen.findByText("Lijst gekopieerd · 3 regels")).toBeDefined();
  });
});

describe("Boodschappen in Mijn", () => {
  it("adds and removes fixed groceries and takes a name out of the pantry", async () => {
    const { calls } = serve();
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });

    const fixedList = await screen.findByRole("region", { name: "Vaste boodschappen" });
    expect(within(fixedList).getByText("haverdrink")).toBeDefined();
    await userEvent.type(screen.getByRole("textbox", { name: "Nieuwe vaste boodschap" }), "brood");
    await userEvent.click(screen.getByRole("button", { name: "Voeg toe" }));
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      name: "brood",
      count: null,
    });
    expect(await within(fixedList).findByText("brood")).toBeDefined();

    await userEvent.click(screen.getByRole("button", { name: "Haal eieren weg" }));
    expect(calls.at(-1)).toMatchObject({ method: "DELETE", url: "/api/menu/shopping/fixed/1" });

    const pantry = screen.getByRole("region", { name: "Voorraadkast" });
    await userEvent.click(
      within(pantry).getByRole("button", { name: "Haal komijn uit de voorraadkast" }),
    );
    expect(calls.at(-1)?.body).toEqual({ name: "komijn", pantry: false });
    expect(within(pantry).queryByText("komijn")).toBeNull();
  });
});
