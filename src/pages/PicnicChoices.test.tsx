import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PicnicChoice, PicnicStatus } from "../../shared/types.ts";
import { renderApp } from "../test/render.tsx";

const linked: PicnicStatus = {
  enabled: true,
  state: "linked",
  email: "huis@example.test",
  linkedBy: "Dirk",
  linkedAt: "2026-12-31T19:05:00.000Z",
};

const choice = (key: string, name: string, quantity = "1 stuk"): PicnicChoice => ({
  key,
  productId: `s-${key}`,
  name,
  brand: null,
  quantity,
  chosenAt: "2026-12-31T19:10:00.000Z",
  chosenBy: "Mira",
  products: [{ id: `s-${key}`, name, brand: null, quantity, count: null }],
});

const many: Record<string, PicnicChoice> = Object.fromEntries(
  [
    choice("eieren", "Picnic boerderij-eitjes M/L", "10 stuks"),
    choice("kokosmelk", "Picnic kokosmelk", "400 ml"),
    choice("haverdrink", "Picnic haverdrink ongezoet", "1 liter"),
    ...Array.from({ length: 9 }, (_, index) => choice(`kruid ${index + 1}`, `Kruid ${index + 1}`)),
  ].map((item) => [item.key, item]),
);

function serve(choices: Record<string, PicnicChoice> = many) {
  const calls: { method: string; url: string; body: unknown }[] = [];
  const current = { ...choices };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, body });
    if (url === "/api/menu/picnic" || url === "/api/menu/picnic/check")
      return Response.json(linked);
    if (url === "/api/menu/picnic/products" && method === "GET") return Response.json(current);
    if (url === "/api/menu/picnic/products") {
      const first = body.products?.[0] ?? body.product;
      if (!first) {
        delete current[body.name];
        return Response.json(null);
      }
      const saved = {
        ...choice(body.name, first.name, first.quantity),
        productId: first.id,
        products: body.products ?? [{ ...first, count: null }],
      };
      current[body.name] = saved;
      return Response.json(saved);
    }
    return Response.json([]);
  });
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

async function open() {
  renderApp("/beheer/boodschappen", undefined, { editor: "editor" });
  await userEvent.click(
    await screen.findByRole("button", { name: /^Toon \d+ gekoppelde producten$/ }),
  );
  return screen.getByRole("region", { name: "Gekoppelde producten" });
}

describe("Gekoppelde producten", () => {
  it("lists every remembered product by ingredient, A to Z", async () => {
    serve();
    const list = await open();
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(12);
    expect(rows[0]?.getAttribute("aria-label")).toBe("eieren");
    expect(within(rows[0] as HTMLElement).getByText("Picnic boerderij-eitjes M/L")).toBeDefined();
    expect(within(rows[0] as HTMLElement).getByText("10 stuks")).toBeDefined();
  });

  it("shows each product's photo, the first of a set, or an empty square without one", async () => {
    const withPhoto = choice("eieren", "Picnic boerderij-eitjes M/L", "10 stuks");
    withPhoto.products = [
      {
        ...(withPhoto.products?.[0] as NonNullable<PicnicChoice["products"]>[number]),
        imageUrl: "https://example.test/eieren.png",
      },
      {
        id: "s-tweede",
        name: "Tweede",
        brand: null,
        quantity: "6 stuks",
        count: 1,
        imageUrl: "https://example.test/tweede.png",
      },
    ];
    serve({ eieren: withPhoto, kokosmelk: choice("kokosmelk", "Picnic kokosmelk", "400 ml") });
    await open();

    const eieren = screen.getByRole("listitem", { name: "eieren" });
    const photos = eieren.querySelectorAll(".product-image img");
    expect([...photos].map((img) => img.getAttribute("src"))).toEqual([
      "https://example.test/eieren.png",
    ]);
    const kokosmelk = screen.getByRole("listitem", { name: "kokosmelk" });
    expect(kokosmelk.querySelector(".product-image")).not.toBeNull();
    expect(kokosmelk.querySelector(".product-image img")).toBeNull();
  });

  it("filters on ingredient or product", async () => {
    serve();
    const list = await open();
    await userEvent.type(within(list).getByRole("searchbox", { name: "Zoek" }), "melk");
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((row) => row.getAttribute("aria-label")),
    ).toEqual(["kokosmelk"]);
  });

  it("forgets a product, and puts it back with Ongedaan maken", async () => {
    const calls = serve();
    const list = await open();
    await userEvent.click(within(list).getByRole("button", { name: "Wis kokosmelk" }));

    expect(calls.at(-1)).toMatchObject({
      method: "PUT",
      url: "/api/menu/picnic/products",
      body: { name: "kokosmelk", product: null },
    });
    expect(within(list).queryByRole("listitem", { name: "kokosmelk" })).toBeNull();
    await userEvent.click(within(list).getByRole("button", { name: "Ongedaan maken" }));

    expect(calls.at(-1)?.body).toEqual({
      name: "kokosmelk",
      products: [
        {
          id: "s-kokosmelk",
          name: "Picnic kokosmelk",
          brand: null,
          quantity: "400 ml",
          count: null,
        },
      ],
    });
    await waitFor(() =>
      expect(within(list).getByRole("listitem", { name: "kokosmelk" })).toBeDefined(),
    );
  });

  it("puts a whole set back with Ongedaan maken, with its counts", async () => {
    const set: PicnicChoice = {
      ...choice("groente", "Paprika rood", "Per stuk"),
      products: [
        { id: "p1", name: "Paprika rood", brand: null, quantity: "Per stuk", count: 2 },
        { id: "c1", name: "Courgette", brand: "Picnic", quantity: "Per stuk", count: null },
      ],
    };
    const calls = serve({ ...many, groente: set });
    const list = await open();
    await userEvent.click(within(list).getByRole("button", { name: "Wis groente" }));
    await userEvent.click(within(list).getByRole("button", { name: "Ongedaan maken" }));

    expect(calls.at(-1)?.body).toEqual({ name: "groente", products: set.products });
  });

  it("offers nothing to show when there are no products yet", async () => {
    serve({});
    renderApp("/beheer/boodschappen", undefined, { editor: "editor" });
    await screen.findByRole("button", { name: "Slim koppelen" });
    expect(screen.queryByRole("button", { name: /gekoppelde producten$/ })).toBeNull();
  });
});
