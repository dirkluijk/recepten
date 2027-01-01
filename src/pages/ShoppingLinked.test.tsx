import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ShoppingLine, ShoppingLink, ShoppingList } from "../../shared/types.ts";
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

const link = (mode: "make" | "buy"): ShoppingLink => ({
  key: "r:gyros:tzatziki",
  dish: { slug: "gyros", title: "Gyros" },
  recipe: { slug: "tzatziki", title: "Tzatziki" },
  mode,
  standard: "make",
});

const made: ShoppingList = {
  week: nextWeek,
  lines: [
    row({
      key: "n:komkommer|",
      name: "komkommer",
      amount: { min: 1, max: null },
      recipes: [
        { slug: "gyros", title: "Gyros", via: { slug: "tzatziki", title: "Tzatziki" } },
        { slug: "salade", title: "Griekse salade" },
      ],
      links: [link("make")],
    }),
    row({ key: "n:pita|", name: "pita", recipes: [{ slug: "gyros", title: "Gyros" }] }),
  ],
  check: [],
};

const bought: ShoppingList = {
  week: nextWeek,
  lines: [
    row({
      key: "n:tzatziki|",
      name: "tzatziki",
      recipes: [{ slug: "gyros", title: "Gyros" }],
      links: [link("buy")],
    }),
    row({ key: "n:pita|", name: "pita", recipes: [{ slug: "gyros", title: "Gyros" }] }),
  ],
  check: [],
};

function serve() {
  const calls: { method: string; url: string; body: unknown }[] = [];
  let list = made;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, body });
    if (url.endsWith("/marks")) {
      list = body.mode === "buy" ? bought : made;
      return Response.json({ ok: true });
    }
    if (url === `/api/menu/shopping/${nextWeek}`) return Response.json(list);
    return Response.json([]);
  });
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("a linked recipe on the shopping list", () => {
  it("says which linked recipe an unfolded ingredient is for", async () => {
    serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    const from = await screen.findByText(
      (_, element) =>
        element?.classList.contains("shopping-from") === true &&
        element.textContent === "voor Gyros › Tzatziki · voor Griekse salade",
    );
    // When room runs out the dish gives way, never the linked recipe.
    expect(within(from).getByText("voor Gyros").className).toBe("shopping-dish");
    expect(within(from).getByText("› Tzatziki").className).toBe("shopping-via");
  });

  it("switches it to ready-made for this week, and back", async () => {
    const calls = serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await userEvent.click(await screen.findByRole("button", { name: "Meer over komkommer" }));
    const sheet = screen.getByRole("dialog", { name: "komkommer" });
    const make = within(sheet).getByRole("switch", { name: "Tzatziki zelf maken" });
    expect(make.getAttribute("aria-checked")).toBe("true");

    await userEvent.click(make);
    expect(calls.find((call) => call.url.endsWith("/marks"))?.body).toEqual({
      key: "r:gyros:tzatziki",
      mode: "buy",
    });
    // The list is read again: one line for the tzatziki now.
    expect(await screen.findByText("tzatziki")).toBeDefined();
    expect(screen.queryByText("komkommer")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Meer over tzatziki" }));
    const back = within(screen.getByRole("dialog", { name: "tzatziki" })).getByRole("switch", {
      name: "Tzatziki zelf maken",
    });
    expect(back.getAttribute("aria-checked")).toBe("false");
    await userEvent.click(back);
    // Back to how the recipe has it: the week's mark goes.
    await waitFor(() =>
      expect(calls.filter((call) => call.url.endsWith("/marks")).at(-1)?.body).toEqual({
        key: "r:gyros:tzatziki",
        mode: null,
      }),
    );
  });
});
