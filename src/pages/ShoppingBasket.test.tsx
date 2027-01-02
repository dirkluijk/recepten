import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  BasketLine,
  BasketProduct,
  CartResult,
  PicnicStatus,
  ShoppingLine,
  ShoppingList,
} from "../../shared/types.ts";
import { addWeeks, isoWeekOf } from "../../shared/week.ts";
import { today } from "../menu/format.ts";
import { renderApp } from "../test/render.tsx";

const nextWeek = addWeeks(isoWeekOf(today()), 1);

const linked: PicnicStatus = {
  enabled: true,
  state: "linked",
  email: "huis@example.test",
  linkedBy: "Mira",
  linkedAt: "2026-12-31T17:30:00Z",
};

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

// Every line has a product here, so 'Naar Picnic' goes straight to the proposal (TASK-100).
const picked = (key: string) => ({
  key,
  productId: `s-${key}`,
  name: key,
  brand: null,
  quantity: "1",
  chosenAt: "2026-12-31T18:00:00Z",
  chosenBy: "Mira",
  products: [{ id: `s-${key}`, name: key, brand: null, quantity: "1", count: null }],
});

const list: ShoppingList = {
  week: nextWeek,
  lines: [
    row({ key: "f:1", name: "eieren", fixed: true, product: picked("eieren") }),
    row({
      key: "n:witte kool|g",
      name: "witte kool",
      amount: { min: 300, max: null },
      unit: "g",
      product: picked("witte kool"),
    }),
    row({
      key: "n:bosui|bos",
      name: "bosui",
      amount: { min: 2, max: null },
      unit: "bos",
      product: picked("bosui"),
    }),
    row({
      key: "n:puntpaprika|",
      name: "puntpaprika",
      amount: { min: 2, max: null },
      product: picked("puntpaprika"),
    }),
  ],
  check: [],
};

const product = (id: string, name: string, extra: Partial<BasketProduct> = {}): BasketProduct => ({
  id,
  name,
  brand: null,
  quantity: "1 stuk",
  price: 199,
  imageUrl: null,
  available: true,
  ...extra,
});

const basket = (key: string, extra: Partial<BasketLine>): BasketLine => ({
  key,
  name: key.slice(2).split("|")[0] ?? key,
  amount: null,
  unit: null,
  fixed: false,
  product: null,
  source: "pending",
  count: 1,
  inCart: false,
  cart: null,
  items: [],
  needs: [],
  ...extra,
});

const pending: BasketLine[] = [
  basket("f:1", {
    name: "eieren",
    fixed: true,
    source: "chosen",
    product: product("s1", "Picnic boerderij-eitjes", {
      quantity: "10 stuks",
      price: null,
      available: null,
    }),
  }),
  basket("n:witte kool|g", {}),
  basket("n:bosui|bos", { count: 2 }),
  basket("n:puntpaprika|", {}),
];

const resolved: Record<string, BasketLine> = {
  "n:witte kool|g": basket("n:witte kool|g", {
    source: "bought-before",
    product: product("s2", "Picnic bio witte kool", { quantity: "300 gram", price: 149 }),
  }),
  "n:bosui|bos": basket("n:bosui|bos", {
    source: "guess",
    count: 2,
    product: product("s3", "Bosui", { quantity: "1 bos", price: 89 }),
  }),
  "n:puntpaprika|": basket("n:puntpaprika|", { source: "none" }),
};

interface Call {
  method: string;
  url: string;
  body: Record<string, unknown> | undefined;
}

function serve({
  inBasket = { total: 0, fromApp: 0 },
  replaced = [] as { productId: string; count: number; status: string }[],
  cart = (items: { key: string; productId: string }[]): Response =>
    Response.json({
      results: items.map(
        (item) =>
          ({ key: item.key, productId: item.productId, status: "added" }) satisfies CartResult,
      ),
    }),
} = {}) {
  const calls: Call[] = [];
  let shopping = list;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, body });
    if (url === "/api/menu/picnic") return Response.json(linked);
    if (url === "/api/menu/picnic/basket") return Response.json({ week: nextWeek, lines: pending });
    if (url === "/api/menu/picnic/basket/resolve") {
      return Response.json({
        lines: (body.keys as string[]).map((key) => resolved[key]).filter(Boolean),
      });
    }
    if (url === "/api/menu/picnic/cart" && method === "GET") return Response.json(inBasket);
    if (url === "/api/menu/picnic/cart/replace") return Response.json({ results: replaced });
    if (url === "/api/menu/picnic/cart") {
      const response = cart(body.items);
      const results = ((await response.clone().json()) as { results?: CartResult[] }).results ?? [];
      const added = new Set(results.filter((r) => r.status !== "failed").map((r) => r.key));
      shopping = {
        ...shopping,
        lines: shopping.lines.map((line) =>
          added.has(line.key) ? { ...line, inCart: true } : line,
        ),
      };
      return response;
    }
    if (url === `/api/menu/shopping/${nextWeek}`) return Response.json(shopping);
    return Response.json([]);
  });
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

async function openProposal() {
  renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
  await userEvent.click(await screen.findByRole("button", { name: /^Naar Picnic/ }));
  const sheet = screen.getByRole("dialog", { name: /toevoegen aan je volgende bestelling\?$/ });
  await within(sheet).findByText("Bosui");
  return sheet;
}

describe("Naar Picnic", () => {
  it("adds straight away to an empty basket, after one look at it", async () => {
    const calls = serve();
    const sheet = await openProposal();

    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 3 toe" }));

    await waitFor(() =>
      expect(
        calls.some((call) => call.url === "/api/menu/picnic/cart" && call.method === "POST"),
      ).toBe(true),
    );
    expect(
      calls.filter((call) => call.url === "/api/menu/picnic/cart").map((call) => call.method),
    ).toEqual(["GET", "POST"]);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("asks when the basket has hand-added products, and only offers to add", async () => {
    const calls = serve({ inBasket: { total: 2, fromApp: 0 } });
    const sheet = await openProposal();

    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 3 toe" }));
    const ask = await screen.findByRole("alertdialog", {
      name: "Er liggen al 2 producten in jullie mandje",
    });
    expect(
      within(ask).queryByRole("button", { name: "Vervang wat de app eerder toevoegde" }),
    ).toBeNull();
    await userEvent.click(within(ask).getByRole("button", { name: "Voeg toe" }));

    await waitFor(() =>
      expect(
        calls.some((call) => call.url === "/api/menu/picnic/cart" && call.method === "POST"),
      ).toBe(true),
    );
    expect(calls.some((call) => call.url === "/api/menu/picnic/cart/replace")).toBe(false);
  });

  it("replaces what the app added before, then adds", async () => {
    const calls = serve({
      inBasket: { total: 3, fromApp: 1 },
      replaced: [{ productId: "s9", count: 1, status: "removed" }],
    });
    const sheet = await openProposal();

    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 3 toe" }));
    const ask = await screen.findByRole("alertdialog", {
      name: "Er liggen al 3 producten in jullie mandje",
    });
    await userEvent.click(
      within(ask).getByRole("button", { name: "Vervang wat de app eerder toevoegde" }),
    );

    await waitFor(() =>
      expect(
        calls.some((call) => call.url === "/api/menu/picnic/cart" && call.method === "POST"),
      ).toBe(true),
    );
    const order = calls
      .filter((call) => call.url.startsWith("/api/menu/picnic/cart"))
      .map((call) => `${call.method} ${call.url}`);
    expect(order).toEqual([
      "GET /api/menu/picnic/cart",
      "POST /api/menu/picnic/cart/replace",
      "POST /api/menu/picnic/cart",
    ]);
  });

  it("adds nothing when not everything could be taken out", async () => {
    const calls = serve({
      inBasket: { total: 3, fromApp: 2 },
      replaced: [
        { productId: "s8", count: 1, status: "removed" },
        { productId: "s9", count: 1, status: "uncertain" },
      ],
    });
    const sheet = await openProposal();

    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 3 toe" }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Vervang wat de app eerder toevoegde" }),
    );

    expect(await within(sheet).findByText(/Niet alles wat de app eerder toevoegde/)).toBeDefined();
    expect(
      calls.some((call) => call.url === "/api/menu/picnic/cart" && call.method === "POST"),
    ).toBe(false);

    // Probeer opnieuw looks at the basket again and asks, instead of adding.
    await userEvent.click(within(sheet).getByRole("button", { name: "Probeer opnieuw" }));
    expect(await screen.findByRole("alertdialog", { name: /in jullie mandje$/ })).toBeDefined();
    expect(
      calls.filter((call) => call.url === "/api/menu/picnic/cart" && call.method === "GET"),
    ).toHaveLength(2);
  });

  it("closes only the question with Escape", async () => {
    serve({ inBasket: { total: 2, fromApp: 0 } });
    const sheet = await openProposal();

    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 3 toe" }));
    await screen.findByRole("alertdialog", { name: /in jullie mandje$/ });
    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(sheet.isConnected).toBe(true);
  });

  it("shows the button only when Picnic is linked, with the number of open lines", async () => {
    serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    expect(await screen.findByRole("button", { name: "Naar Picnic · 4" })).toBeDefined();
  });

  it("proposes a product per line, looks the rest up in threes, and marks a guess", async () => {
    const calls = serve();
    const sheet = await openProposal();

    // Remembered products are looked up too, for their price and whether they can be delivered.
    const resolves = calls.filter((call) => call.url === "/api/menu/picnic/basket/resolve");
    expect(resolves.map((call) => call.body?.keys)).toEqual([
      ["f:1", "n:witte kool|g", "n:bosui|bos"],
      ["n:puntpaprika|"],
    ]);
    const bosui = within(sheet).getByRole("listitem", { name: "bosui" });
    expect(within(bosui).getByText("Gok")).toBeDefined();
    expect(within(bosui).getByRole("button", { name: "Wissel bosui" })).toBeDefined();
    // A line without a product is off and asks to choose.
    const paprika = within(sheet).getByRole("listitem", { name: "puntpaprika" });
    expect(
      within(paprika).getByRole("button", { name: "Kies product voor puntpaprika" }),
    ).toBeDefined();
    expect(within(sheet).getByRole("heading", { level: 2 }).textContent).toBe(
      "Deze 3 producten toevoegen aan je volgende bestelling?",
    );
    expect(within(sheet).getByRole("button", { name: "Voeg 3 toe" })).toBeDefined();
  });

  it("leaves a line out with its cross and changes the number of packs", async () => {
    const calls = serve();
    const sheet = await openProposal();

    await userEvent.click(within(sheet).getByRole("button", { name: "Laat witte kool weg" }));
    const bosui = within(sheet).getByRole("listitem", { name: "bosui" });
    await userEvent.click(within(bosui).getByRole("button", { name: "Een meer" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 2 toe" }));

    const cart = calls.find(
      (call) => call.url === "/api/menu/picnic/cart" && call.method === "POST",
    );
    expect(cart?.body).toEqual({
      week: nextWeek,
      items: [
        { key: "f:1", productId: "s1", count: 1 },
        { key: "n:bosui|bos", productId: "s3", count: 3 },
      ],
    });
  });

  it("tells how many products are in the basket and offers to open Picnic", async () => {
    serve();
    const sheet = await openProposal();
    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 3 toe" }));

    expect(
      await within(sheet).findByRole("heading", { name: "3 producten in je mandje" }),
    ).toBeDefined();
    expect(
      within(sheet)
        .getByRole("link", { name: /Open Picnic/ })
        .getAttribute("href"),
    ).toBe("https://picnic.app/nl/link/cart");
    await userEvent.click(within(sheet).getByRole("button", { name: "Klaar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await screen.findAllByText("In je Picnic-mandje")).toHaveLength(3);
  });

  it("names what did not go into the basket and keeps it open", async () => {
    serve({
      cart: (items) =>
        Response.json({
          results: items.map((item) =>
            item.key === "n:bosui|bos"
              ? { key: item.key, status: "failed", error: "Niet leverbaar" }
              : { key: item.key, status: "added" },
          ),
        }),
    });
    const sheet = await openProposal();
    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 3 toe" }));

    expect(
      await within(sheet).findByRole("heading", { name: "2 van 3 in je mandje" }),
    ).toBeDefined();
    expect(within(sheet).getByText("bosui lukte niet.")).toBeDefined();
    expect(within(sheet).getByRole("button", { name: "Probeer opnieuw" })).toBeDefined();
  });

  it("asks before adding again what may already be in the basket", async () => {
    const calls = serve({
      cart: (items) =>
        Response.json({
          results: items.map((item) =>
            item.key === "n:bosui|bos" && !(item as { force?: boolean }).force
              ? { key: item.key, status: "uncertain", error: "Misschien" }
              : { key: item.key, status: "added" },
          ),
        }),
    });
    const sheet = await openProposal();
    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 3 toe" }));

    expect(
      await within(sheet).findByRole("heading", { name: "2 van 3 in je mandje" }),
    ).toBeDefined();
    expect(
      within(sheet).getByText(
        "Misschien staat bosui al in je mandje. Kijk in Picnic of voeg het toch toe.",
      ),
    ).toBeDefined();
    await userEvent.click(within(sheet).getByRole("button", { name: "Toch toevoegen" }));

    const last = calls.filter((call) => call.url === "/api/menu/picnic/cart").at(-1);
    expect(last?.body?.items).toEqual([
      { key: "n:bosui|bos", productId: "s3", count: 2, force: true },
    ]);
    expect(
      await within(sheet).findByRole("heading", { name: "1 product in je mandje" }),
    ).toBeDefined();
  });

  it("shows a line that may already be in the basket as 'Onzeker', on the list and in the sheet", async () => {
    const calls = serve();
    const uncertain = {
      ...list,
      lines: list.lines.map((line) =>
        line.key === "n:bosui|bos" ? { ...line, cart: "uncertain" as const } : line,
      ),
    };
    const fetcher = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url === `/api/menu/shopping/${nextWeek}`) return Response.json(uncertain);
      if (url === "/api/menu/picnic/basket") {
        calls.push({ method: "POST", url, body: undefined });
        return Response.json({
          week: nextWeek,
          lines: pending.map((line) =>
            line.key === "n:bosui|bos"
              ? { ...resolved["n:bosui|bos"], cart: "uncertain" as const }
              : line,
          ),
        });
      }
      return fetcher(url, init);
    });
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    expect(await screen.findByText("Onzeker in Picnic")).toBeDefined();

    await userEvent.click(screen.getByRole("button", { name: /^Naar Picnic/ }));
    const sheet = screen.getByRole("dialog", { name: /toevoegen aan je volgende bestelling\?$/ });
    const unsure = await within(sheet).findByRole("region", { name: "Onzeker" });
    expect(within(unsure).getByText("Misschien staat bosui al in je mandje.")).toBeDefined();
    expect(
      within(unsure)
        .getByRole("link", { name: /Kijk in Picnic/ })
        .getAttribute("href"),
    ).toBe("https://picnic.app/nl/link/cart");
    await userEvent.click(within(unsure).getByRole("button", { name: "Toch toevoegen" }));
    const cart = calls.filter((call) => call.url === "/api/menu/picnic/cart").at(-1);
    expect(cart?.body?.items).toEqual([
      { key: "n:bosui|bos", productId: "s3", count: 2, force: true },
    ]);
    // Not proposed a second time in the normal list.
    expect(within(sheet).queryByRole("listitem", { name: "bosui" })).toBeNull();
  });

  it("says when a line is being added already", async () => {
    serve({
      cart: (items) =>
        Response.json({
          results: items.map((item) =>
            item.key === "n:bosui|bos"
              ? { key: item.key, status: "adding", error: "Dit wordt nu al toegevoegd." }
              : { key: item.key, status: "added" },
          ),
        }),
    });
    const sheet = await openProposal();
    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 3 toe" }));

    expect(
      await within(sheet).findByRole("heading", { name: "2 van 3 in je mandje" }),
    ).toBeDefined();
    expect(
      within(sheet).getByText("bosui wordt nu al toegevoegd. Kijk zo nog eens."),
    ).toBeDefined();
    expect(within(sheet).queryByRole("button", { name: "Toch toevoegen" })).toBeNull();
  });

  it("puts each product of a line with more products in the basket on its own", async () => {
    const calls = serve();
    const two = basket("n:witte kool|g", {
      source: "chosen",
      product: product("s2", "Picnic bio witte kool", { quantity: "300 gram", price: null }),
      items: [
        {
          product: product("s2", "Picnic bio witte kool", { quantity: "300 gram", price: null }),
          count: 1,
          cart: null,
        },
        {
          product: product("s7", "Spitskool", { quantity: "1 stuk", price: null }),
          count: 2,
          cart: null,
        },
      ],
    });
    const fetcher = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url === "/api/menu/picnic/basket") {
        return Response.json({
          week: nextWeek,
          lines: pending.map((line) => (line.key === "n:witte kool|g" ? two : line)),
        });
      }
      if (url === "/api/menu/picnic/basket/resolve") {
        const keys = JSON.parse(String(init?.body)).keys as string[];
        return Response.json({
          lines: keys
            .map((key) => (key === "n:witte kool|g" ? two : resolved[key]))
            .filter(Boolean),
        });
      }
      if (url === "/api/menu/picnic/cart") {
        const body = JSON.parse(String(init?.body));
        calls.push({ method: "POST", url, body });
        return Response.json({
          results: body.items.map((item: { key: string; productId: string }) => ({
            key: item.key,
            productId: item.productId,
            status: item.productId === "s7" ? "failed" : "added",
          })),
        });
      }
      return fetcher(url, init);
    });
    const sheet = await openProposal();

    const spitskool = within(sheet).getByRole("listitem", { name: "Spitskool" });
    expect(within(spitskool).getByText(/voor witte kool/)).toBeDefined();
    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 4 toe" }));

    const cart = calls.filter((call) => call.url === "/api/menu/picnic/cart").at(-1);
    expect(cart?.body?.items).toEqual(
      expect.arrayContaining([
        { key: "n:witte kool|g", productId: "s2", count: 1 },
        { key: "n:witte kool|g", productId: "s7", count: 2 },
      ]),
    );
    expect(await within(sheet).findByText("Spitskool lukte niet.")).toBeDefined();
  });

  it("keeps the packs and the cross set by hand when a late search answer comes in", async () => {
    const calls = serve();
    let answer: (response: Response) => void = () => {};
    const fetcher = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url === "/api/menu/picnic/basket/resolve") {
        const keys = JSON.parse(String(init?.body)).keys as string[];
        if (keys.includes("f:1")) {
          return new Promise<Response>((resolve) => {
            answer = resolve;
          });
        }
      }
      return fetcher(url, init);
    });
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await userEvent.click(await screen.findByRole("button", { name: /^Naar Picnic/ }));
    const sheet = screen.getByRole("dialog", { name: /toevoegen aan je volgende bestelling\?$/ });
    const eggs = await within(sheet).findByRole("listitem", { name: "eieren" });
    await userEvent.click(within(eggs).getByRole("button", { name: "Een meer" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Laat eieren weg" }));

    answer(
      Response.json({
        lines: [
          basket("f:1", {
            name: "eieren",
            fixed: true,
            source: "chosen",
            count: 1,
            product: product("s1", "Picnic boerderij-eitjes", { quantity: "10 stuks", price: 329 }),
          }),
        ],
      }),
    );
    // The price comes in, the hand-made changes stay.
    expect(await within(sheet).findByText(/€ 3,29/)).toBeDefined();
    const row = within(sheet).getByRole("listitem", { name: "eieren" });
    expect(within(row).getByRole("button", { name: "Neem eieren mee" })).toBeDefined();
    await userEvent.click(within(row).getByRole("button", { name: "Neem eieren mee" }));
    await userEvent.click(within(sheet).getByRole("button", { name: /^Voeg \d+ toe$/ }));
    const cart = calls.filter((call) => call.url === "/api/menu/picnic/cart").at(-1);
    expect(cart?.body?.items).toContainEqual({ key: "f:1", productId: "s1", count: 2 });
  });

  it("works out the packs again for a product chosen with Wissel", async () => {
    const calls = serve();
    const fetcher = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url.startsWith("/api/menu/picnic/search")) {
        return Response.json({
          query: "bosui",
          boughtBefore: [],
          results: [
            {
              id: "s9",
              name: "Bosui groot",
              brand: null,
              quantity: "2 bos",
              price: 149,
              unitPrice: null,
              available: true,
              imageUrl: null,
            },
          ],
          proposal: null,
        });
      }
      if (url === "/api/menu/picnic/products") {
        const body = JSON.parse(String(init?.body));
        const first = body.products[0];
        return Response.json({
          key: body.name,
          productId: first.id,
          name: first.name,
          brand: null,
          quantity: first.quantity,
          chosenAt: "",
          chosenBy: "Dirk",
          products: body.products,
        });
      }
      if (url === "/api/menu/picnic/basket/resolve") {
        const keys = JSON.parse(String(init?.body)).keys as string[];
        if (keys.length === 1 && keys[0] === "n:bosui|bos") {
          calls.push({ method: "POST", url: "resolve-after-swap", body: { keys } });
          return Response.json({
            lines: [
              basket("n:bosui|bos", {
                source: "chosen",
                count: 1,
                product: product("s9", "Bosui groot", { quantity: "2 bos", price: 149 }),
              }),
            ],
          });
        }
      }
      return fetcher(url, init);
    });
    const sheet = await openProposal();
    await userEvent.click(within(sheet).getByRole("button", { name: "Wissel bosui" }));
    const chooser = screen.getByRole("dialog", { name: "Kies product" });
    await userEvent.click(await within(chooser).findByRole("button", { name: /Bosui groot/ }));
    await userEvent.click(within(chooser).getByRole("button", { name: "Bewaar" }));

    await waitFor(() => expect(calls.some((call) => call.url === "resolve-after-swap")).toBe(true));
    const row = await within(sheet).findByRole("listitem", { name: "bosui" });
    await waitFor(() => expect(within(row).getByText("Bosui groot")).toBeDefined());
    // Two bunches per pack: one pack, not the two of the old product.
    expect(within(row).getByText("1")).toBeDefined();
  });

  it("offers only the uncertain product of a set again, with force", async () => {
    const calls = serve();
    const set = basket("n:witte kool|g", {
      source: "chosen",
      product: product("s2", "Picnic bio witte kool"),
      items: [
        { product: product("s2", "Picnic bio witte kool"), count: 1, cart: "added" },
        { product: product("s7", "Spitskool"), count: 2, cart: "uncertain" },
      ],
    });
    const fetcher = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url === "/api/menu/picnic/basket") {
        return Response.json({
          week: nextWeek,
          lines: pending.map((line) => (line.key === "n:witte kool|g" ? set : line)),
        });
      }
      if (url === "/api/menu/picnic/basket/resolve") {
        const keys = JSON.parse(String(init?.body)).keys as string[];
        return Response.json({
          lines: keys
            .map((key) => (key === "n:witte kool|g" ? set : resolved[key]))
            .filter(Boolean),
        });
      }
      return fetcher(url, init);
    });
    const sheet = await openProposal();

    const unsure = within(sheet).getByRole("region", { name: "Onzeker" });
    expect(within(unsure).getByText("Misschien staat Spitskool al in je mandje.")).toBeDefined();
    expect(within(sheet).queryByRole("listitem", { name: "Spitskool" })).toBeNull();
    expect(within(sheet).queryByRole("listitem", { name: "Picnic bio witte kool" })).toBeNull();

    await userEvent.click(within(unsure).getByRole("button", { name: "Toch toevoegen" }));
    const cart = calls.filter((call) => call.url === "/api/menu/picnic/cart").at(-1);
    expect(cart?.body?.items).toEqual([
      { key: "n:witte kool|g", productId: "s7", count: 2, force: true },
    ]);
  });

  // TASK-113: a line in grams with a product sold per piece of unknown weight.
  const perPiece = () => {
    const calls = serve();
    const fetcher = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const response = await fetcher(url, init);
      if (url !== "/api/menu/picnic/basket/resolve") return response;
      const { lines } = (await response.json()) as { lines: BasketLine[] };
      return Response.json({
        lines: lines.map((line) => {
          if (line.key !== "n:witte kool|g") return line;
          const product = { ...(line.product as BasketProduct), quantity: "Per stuk" };
          return {
            ...line,
            amount: { min: 1.4, max: null },
            unit: "kg",
            product,
            count: 1,
            items: [
              {
                product,
                count: 1,
                cart: null,
                weight: { needGrams: 1400, pieceGrams: null },
                needsCount: true,
              },
            ],
          };
        }),
      });
    });
    return calls;
  };

  it("asks to check the pieces of a line in grams whose piece weight is unknown", async () => {
    const calls = perPiece();
    const sheet = await openProposal();
    const kool = within(sheet).getByRole("listitem", { name: "witte kool" });
    expect(within(kool).getByText("1400 g → ? stuks · controleer aantal")).toBeDefined();

    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 3 toe" }));
    const ask = screen.getByRole("alertdialog", { name: "Klopt het aantal stuks?" });
    expect(within(ask).getByText(/witte kool/)).toBeDefined();
    await userEvent.click(within(ask).getByRole("button", { name: "Terug" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(calls.some((call) => call.url === "/api/menu/picnic/cart")).toBe(false);

    // Setting the pieces by hand is the check.
    await userEvent.click(within(kool).getByRole("button", { name: "Een meer" }));
    await userEvent.click(within(kool).getByRole("button", { name: "Een meer" }));
    expect(within(kool).queryByText(/controleer aantal/)).toBeNull();
    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 3 toe" }));

    await waitFor(() =>
      expect(
        calls.some((call) => call.url === "/api/menu/picnic/cart" && call.method === "POST"),
      ).toBe(true),
    );
    const cart = calls.find(
      (call) => call.url === "/api/menu/picnic/cart" && call.method === "POST",
    );
    expect(cart?.body?.items).toContainEqual({
      key: "n:witte kool|g",
      productId: "s2",
      count: 3,
    });
  });

  it("adds the pieces as they are when the check says so", async () => {
    const calls = perPiece();
    const sheet = await openProposal();

    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 3 toe" }));
    const ask = screen.getByRole("alertdialog", { name: "Klopt het aantal stuks?" });
    await userEvent.click(within(ask).getByRole("button", { name: "Voeg toe" }));

    await waitFor(() =>
      expect(
        calls.some((call) => call.url === "/api/menu/picnic/cart" && call.method === "POST"),
      ).toBe(true),
    );
    const cart = calls.find(
      (call) => call.url === "/api/menu/picnic/cart" && call.method === "POST",
    );
    expect(cart?.body?.items).toContainEqual({
      key: "n:witte kool|g",
      productId: "s2",
      count: 1,
    });
  });

  it("says in the proposal which recipe a product is for", async () => {
    serve();
    const fetcher = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
      url === `/api/menu/shopping/${nextWeek}`
        ? Response.json({
            ...list,
            lines: list.lines.map((line) =>
              line.key === "n:bosui|bos"
                ? {
                    ...line,
                    recipes: [
                      {
                        slug: "gyros",
                        title: "Gyros",
                        via: { slug: "tzatziki", title: "Tzatziki" },
                      },
                    ],
                  }
                : line,
            ),
          })
        : fetcher(url, init),
    );
    const sheet = await openProposal();
    const bosui = within(sheet).getByRole("listitem", { name: "bosui" });
    expect(within(bosui).getByText(/voor Gyros › Tzatziki/)).toBeDefined();
  });

  it("says plainly when Picnic does not work, and offers to copy the list", async () => {
    serve({ cart: () => Response.json({ error: "Picnic doet het nu niet." }, { status: 502 }) });
    const sheet = await openProposal();
    await userEvent.click(within(sheet).getByRole("button", { name: "Voeg 3 toe" }));

    expect(
      await within(sheet).findByRole("heading", { name: "Picnic doet het nu niet" }),
    ).toBeDefined();
    expect(within(sheet).getByText("Er is niets aan je mandje toegevoegd.")).toBeDefined();
    expect(within(sheet).getByRole("button", { name: "Probeer opnieuw" })).toBeDefined();
    expect(within(sheet).getByRole("button", { name: "Kopieer lijst" })).toBeDefined();
  });

  it("does not look up a line ticked off on this phone until it is taken along", async () => {
    localStorage.setItem(
      "recepten.shopping.ticked",
      JSON.stringify({ [nextWeek]: ["n:witte kool|g"] }),
    );
    const calls = serve();
    const sheet = await openProposal();
    const keys = () =>
      calls
        .filter((call) => call.url === "/api/menu/picnic/basket/resolve")
        .flatMap((call) => call.body?.keys as string[]);
    expect(keys()).not.toContain("n:witte kool|g");

    await userEvent.click(within(sheet).getByRole("button", { name: "Neem witte kool mee" }));
    expect(await within(sheet).findByText("Picnic bio witte kool")).toBeDefined();
    expect(keys()).toContain("n:witte kool|g");
  });

  it("leaves lines ticked off on this phone out by default", async () => {
    localStorage.setItem("recepten.shopping.ticked", JSON.stringify({ [nextWeek]: ["f:1"] }));
    serve();
    const sheet = await openProposal();
    const eggs = within(sheet).getByRole("listitem", { name: "eieren" });
    expect(within(eggs).getByRole("button", { name: "Neem eieren mee" })).toBeDefined();
    expect(within(sheet).getByRole("button", { name: "Voeg 2 toe" })).toBeDefined();
  });

  it("blocks adding while a product is not deliverable, until it is swapped or left out", async () => {
    resolved["n:bosui|bos"] = basket("n:bosui|bos", {
      source: "guess",
      count: 2,
      unavailable: true,
      product: product("s3", "Bosui", { quantity: "1 bos", price: 89, available: false }),
    });
    try {
      serve();
      const sheet = await openProposal();

      const row = within(sheet).getByRole("listitem", { name: "bosui" });
      expect(within(row).getByText("Niet leverbaar")).toBeDefined();
      expect(within(row).getByRole("button", { name: "Wissel bosui" })).toBeDefined();
      const add = within(sheet).getByRole("button", { name: /^Voeg \d+ toe$/ });
      expect((add as HTMLButtonElement).disabled).toBe(true);
      expect(within(sheet).getByText("Wissel of laat weg wat niet leverbaar is.")).toBeDefined();

      await userEvent.click(within(row).getByRole("button", { name: /^Laat .* weg$/ }));
      expect(
        (within(sheet).getByRole("button", { name: /^Voeg \d+ toe$/ }) as HTMLButtonElement)
          .disabled,
      ).toBe(false);
    } finally {
      resolved["n:bosui|bos"] = basket("n:bosui|bos", {
        source: "guess",
        count: 2,
        product: product("s3", "Bosui", { quantity: "1 bos", price: 89 }),
      });
    }
  });
});
