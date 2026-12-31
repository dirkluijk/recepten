import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ShoppingLine, ShoppingList } from "../../shared/types.ts";
import { addWeeks, isoWeekOf } from "../../shared/week.ts";
import { today } from "../menu/format.ts";
import { renderApp } from "../test/render.tsx";

const nextWeek = addWeeks(isoWeekOf(today()), 1);

const row = (line: Partial<ShoppingLine> & Pick<ShoppingLine, "key" | "name">): ShoppingLine => ({
  amount: null,
  unit: null,
  recipes: [],
  fixed: false,
  pantry: false,
  removed: false,
  category: "other",
  product: null,
  inCart: false,
  cart: null,
  links: [],
  needs: [],
  weekCount: null,
  fixedCount: null,
  ...line,
});

const pancakes = { slug: "pannenkoeken", title: "Pannenkoeken" };

const list: ShoppingList = {
  week: nextWeek,
  lines: [
    row({
      key: "f:1",
      name: "eieren",
      fixed: true,
      category: "dairy",
      amount: { min: 10, max: null },
      fixedCount: 10,
      weekCount: null,
      recipes: [pancakes],
      needs: [{ amount: { min: 4, max: null }, unit: null, recipes: [pancakes] }],
    }),
    row({ key: "f:2", name: "haverdrink", fixed: true, category: "dairy" }),
    row({
      key: "n:bloem|g",
      name: "bloem",
      amount: { min: 250, max: null },
      unit: "g",
      recipes: [pancakes],
    }),
  ],
  check: [],
};

function serve() {
  const calls: { method: string; url: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, body });
    if (url.endsWith("/marks")) return Response.json({ ok: true });
    if (url === `/api/menu/shopping/${nextWeek}`) return Response.json(list);
    return Response.json([]);
  });
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("a fixed grocery a recipe needs too", () => {
  it("is one line that says what the recipes need of it", async () => {
    serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    expect(await screen.findByText("vast · 4 voor Pannenkoeken")).toBeDefined();
    expect(screen.getAllByText("eieren")).toHaveLength(1);
  });

  it("sets the number for this week, and back to the standard", async () => {
    const calls = serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await userEvent.click(await screen.findByRole("button", { name: "Meer over eieren" }));
    const sheet = screen.getByRole("dialog", { name: "eieren" });
    const week = within(sheet).getByRole("group", { name: "Deze week" });
    expect(within(week).getByText("standaard 10")).toBeDefined();

    await userEvent.click(within(week).getByRole("button", { name: "Een meer" }));
    expect(calls.at(-1)).toMatchObject({
      method: "PUT",
      body: { key: "f:1", count: 11 },
    });
    expect(within(week).getByText("11")).toBeDefined();

    await userEvent.click(within(week).getByRole("button", { name: "Terug naar standaard" }));
    await waitFor(() => expect(calls.at(-1)?.body).toEqual({ key: "f:1", count: null }));
  });

  it("copies the fixed number with the recipes' need", async () => {
    serve();
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("bloem");
    await userEvent.click(screen.getByRole("button", { name: "Kopieer lijst" }));
    expect(String(writeText.mock.calls[0]?.[0])).toContain("10 eieren (+ 4 voor Pannenkoeken)");
  });
});
