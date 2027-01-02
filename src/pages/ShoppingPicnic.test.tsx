import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  PicnicChoice,
  PicnicChoiceProduct,
  PicnicProduct,
  PicnicStatus,
  ShoppingLine,
  ShoppingList,
} from "../../shared/types.ts";
import { addWeeks, isoWeekOf } from "../../shared/week.ts";
import { today } from "../menu/format.ts";
import { renderApp } from "../test/render.tsx";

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

const spinach: PicnicChoice = {
  key: "spinazie",
  productId: "s200",
  name: "Picnic gewassen spinazie",
  brand: "Picnic",
  quantity: "200 gram",
  chosenAt: "2026-12-31T17:40:00Z",
  chosenBy: "Mira",
  products: [
    {
      id: "s200",
      name: "Picnic gewassen spinazie",
      brand: "Picnic",
      quantity: "200 gram",
      count: null,
    },
  ],
};

const list: ShoppingList = {
  week: nextWeek,
  lines: [
    row({ key: "f:1", name: "eieren", fixed: true, category: "dairy" }),
    row({
      key: "n:kokosmelk|ml",
      name: "kokosmelk",
      amount: { min: 400, max: null },
      unit: "ml",
      category: "pantry",
      recipes: [{ slug: "linzencurry", title: "Linzencurry" }],
    }),
    row({
      key: "n:spinazie (vers)|g",
      name: "spinazie (vers)",
      amount: { min: 200, max: null },
      unit: "g",
      category: "produce",
      product: spinach,
    }),
  ],
  check: [],
};

const product = (id: string, name: string, extra: Partial<PicnicProduct> = {}): PicnicProduct => ({
  id,
  name,
  brand: null,
  quantity: "400 ml",
  price: 129,
  unitPrice: "€3,23/l",
  available: true,
  imageUrl: null,
  ...extra,
});

const linked: PicnicStatus = {
  enabled: true,
  state: "linked",
  email: "huis@example.test",
  linkedBy: "Mira",
  linkedAt: "2026-12-31T17:30:00Z",
};

interface Call {
  method: string;
  url: string;
  body: unknown;
}

function serve({
  list: shopping = list,
  status = linked,
  search = (_query: string): Response =>
    Response.json({
      query: _query,
      boughtBefore: [product("s1", "Picnic kokosmelk", { brand: "Picnic" })],
      results: [
        product("s2", "Go-Tan kokosmelk", { brand: "Go-Tan", price: 219 }),
        product("s3", "Kokosmelk light", { available: false }),
      ],
      proposal: null,
    }),
} = {}) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, body });
    if (url === "/api/menu/picnic") return Response.json(status);
    if (url === "/api/menu/picnic/products") {
      const first = body.products?.[0] ?? body.product;
      return Response.json(
        first
          ? {
              key: body.name,
              productId: first.id,
              name: first.name,
              brand: first.brand,
              quantity: first.quantity,
              chosenAt: "2026-12-31T18:00:00Z",
              chosenBy: "Dirk",
              products: body.products,
            }
          : null,
      );
    }
    if (url.startsWith("/api/menu/picnic/search")) {
      return search(new URL(url, "http://x").searchParams.get("q") ?? "");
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

async function openLine(name: string) {
  renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
  await userEvent.click(await screen.findByRole("button", { name: `Meer over ${name}` }));
  return screen.getByRole("dialog", { name });
}

describe("Picnic product of a shopping line", () => {
  it("shows the product remembered for the name, brackets left out", async () => {
    serve();
    const sheet = await openLine("spinazie (vers)");

    const picnic = await within(sheet).findByRole("region", { name: "Picnic-product" });
    expect(within(picnic).getByText("Picnic gewassen spinazie")).toBeDefined();
    expect(within(picnic).getByText("200 gram")).toBeDefined();
  });

  it("shows the product's photo in its card, larger than on the list, and none without one", async () => {
    serve();
    let sheet = await openLine("spinazie (vers)");
    let picnic = await within(sheet).findByRole("region", { name: "Picnic-product" });
    // The spinach in the fixtures has no photo: the card stays as it was.
    expect(picnic.querySelector("img")).toBeNull();

    const photo = "https://storefront-prod.nl.picnicinternational.com/static/images/sp1/small.png";
    vi.unstubAllGlobals();
    cleanup();
    serve({
      list: {
        ...list,
        lines: list.lines.map((line) =>
          line.key === "n:spinazie (vers)|g"
            ? {
                ...line,
                product: {
                  ...spinach,
                  products: [{ ...(spinach.products[0] as PicnicChoiceProduct), imageUrl: photo }],
                },
              }
            : line,
        ),
      },
    });
    sheet = await openLine("spinazie (vers)");
    picnic = await within(sheet).findByRole("region", { name: "Picnic-product" });
    const image = picnic.querySelector("img");
    expect(image?.getAttribute("src")).toBe(photo);
    expect(image?.getAttribute("width")).toBe("46");
  });

  describe("weight per piece (TASK-113)", () => {
    const broccoli = (pieceGrams: number | null): PicnicChoice => ({
      key: "broccoli",
      productId: "s450",
      name: "Picnic broccoli",
      brand: "Picnic",
      quantity: "Per stuk",
      chosenAt: "2026-12-31T17:40:00Z",
      chosenBy: "Mira",
      products: [
        {
          id: "s450",
          name: "Picnic broccoli",
          brand: "Picnic",
          quantity: "Per stuk",
          count: null,
          pieceGrams,
        },
      ],
    });
    const withBroccoli = (pieceGrams: number | null) => ({
      ...list,
      lines: [
        ...list.lines,
        row({
          key: "n:broccoli|g",
          name: "broccoli",
          amount: { min: 1400, max: null },
          unit: "g",
          category: "produce",
          product: broccoli(pieceGrams),
        }),
      ],
    });

    it("shows the weight per piece in the line's sheet", async () => {
      serve({ list: withBroccoli(450) });
      const sheet = await openLine("broccoli");
      const picnic = await within(sheet).findByRole("region", { name: "Picnic-product" });
      expect(within(picnic).getByText("ca. 450 g per stuk")).toBeDefined();
    });

    it("changes the weight per piece in the chooser, and only sends it when changed", async () => {
      const calls = serve({ list: withBroccoli(450) });
      const sheet = await openLine("broccoli");
      await userEvent.click(await within(sheet).findByRole("button", { name: "Wijzig product" }));
      let chooser = screen.getByRole("dialog", { name: "Kies product" });
      const picked = within(chooser).getByRole("region", { name: "Gekozen" });
      const weight = within(picked).getByRole("spinbutton", {
        name: "Gewicht per stuk van Picnic broccoli, in gram",
      }) as HTMLInputElement;
      expect(weight.value).toBe("450");

      await userEvent.clear(weight);
      await userEvent.type(weight, "500");
      await userEvent.click(within(chooser).getByRole("button", { name: "Bewaar" }));
      expect(calls.at(-1)?.body).toMatchObject({
        name: "broccoli",
        products: [{ id: "s450", pieceGrams: 500 }],
      });

      // Only the packs changed: the stored weight is left alone.
      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: "Kies product" })).toBeNull(),
      );
      const back = await screen.findByRole("dialog", { name: "broccoli" });
      await userEvent.click(within(back).getByRole("button", { name: "Wijzig product" }));
      chooser = await screen.findByRole("dialog", { name: "Kies product" });
      await userEvent.click(within(chooser).getByRole("button", { name: "Meer Picnic broccoli" }));
      await userEvent.click(within(chooser).getByRole("button", { name: "Bewaar" }));
      const first = (calls.at(-1)?.body as { products: PicnicChoiceProduct[] } | undefined)
        ?.products[0];
      expect(first).not.toHaveProperty("pieceGrams");
    });

    it("leaves the weight empty when it is not known, and shows no field for a pack", async () => {
      serve({ list: withBroccoli(null) });
      let sheet = await openLine("broccoli");
      await userEvent.click(await within(sheet).findByRole("button", { name: "Wijzig product" }));
      let chooser = screen.getByRole("dialog", { name: "Kies product" });
      const weight = within(chooser).getByRole("spinbutton", {
        name: "Gewicht per stuk van Picnic broccoli, in gram",
      }) as HTMLInputElement;
      expect(weight.value).toBe("");

      vi.unstubAllGlobals();
      cleanup();
      serve();
      sheet = await openLine("spinazie (vers)");
      await userEvent.click(await within(sheet).findByRole("button", { name: "Wijzig product" }));
      chooser = screen.getByRole("dialog", { name: "Kies product" });
      expect(within(chooser).queryByRole("spinbutton")).toBeNull();
    });
  });

  it("offers to choose a product when none is remembered", async () => {
    serve();
    const sheet = await openLine("kokosmelk");
    const picnic = await within(sheet).findByRole("region", { name: "Picnic-product" });
    expect(within(picnic).getByRole("button", { name: "Kies product" })).toBeDefined();
  });

  it("shows no Picnic part when Picnic is not linked", async () => {
    const calls = serve({ status: { ...linked, state: "unlinked", email: null } });
    const sheet = await openLine("kokosmelk");
    await waitFor(() => expect(calls.some((call) => call.url === "/api/menu/picnic")).toBe(true));
    expect(within(sheet).queryByRole("region", { name: "Picnic-product" })).toBeNull();
  });

  it("chooses from 'Eerder gekocht' first, then the search results, and remembers it", async () => {
    const calls = serve();
    const sheet = await openLine("kokosmelk");
    await userEvent.click(await within(sheet).findByRole("button", { name: "Kies product" }));

    const chooser = screen.getByRole("dialog", { name: "Kies product" });
    expect((within(chooser).getByRole("searchbox") as HTMLInputElement).value).toBe("kokosmelk");
    const before = await within(chooser).findByRole("region", { name: "Eerder gekocht" });
    expect(within(before).getByRole("button", { name: /Picnic kokosmelk/ })).toBeDefined();
    const results = within(chooser).getByRole("region", { name: "Zoekresultaten" });
    expect(within(results).getByText("€ 2,19")).toBeDefined();
    // Not deliverable: shown, but not to choose.
    expect(
      (within(results).getByRole("button", { name: /Kokosmelk light/ }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    await userEvent.click(within(results).getByRole("button", { name: /Go-Tan kokosmelk/ }));
    await userEvent.click(within(chooser).getByRole("button", { name: "Bewaar" }));

    expect(calls.at(-1)).toMatchObject({
      method: "PUT",
      url: "/api/menu/picnic/products",
      body: {
        name: "kokosmelk",
        products: [
          { id: "s2", name: "Go-Tan kokosmelk", brand: "Go-Tan", quantity: "400 ml", count: null },
        ],
      },
    });
    expect(screen.queryByRole("dialog", { name: "Kies product" })).toBeNull();
    const picnic = within(screen.getByRole("dialog", { name: "kokosmelk" })).getByRole("region", {
      name: "Picnic-product",
    });
    expect(within(picnic).getByText("Go-Tan kokosmelk")).toBeDefined();
  });

  it("remembers two products for one name, each with its own number of packs", async () => {
    const calls = serve();
    const sheet = await openLine("kokosmelk");
    await userEvent.click(await within(sheet).findByRole("button", { name: "Kies product" }));
    const chooser = screen.getByRole("dialog", { name: "Kies product" });
    await userEvent.click(await within(chooser).findByRole("button", { name: /Picnic kokosmelk/ }));
    await userEvent.click(within(chooser).getByRole("button", { name: "Nog een product" }));
    await userEvent.click(within(chooser).getByRole("button", { name: /Go-Tan kokosmelk/ }));
    await userEvent.click(within(chooser).getByRole("button", { name: "Meer Go-Tan kokosmelk" }));
    await userEvent.click(within(chooser).getByRole("button", { name: "Meer Go-Tan kokosmelk" }));
    await userEvent.click(within(chooser).getByRole("button", { name: "Bewaar 2" }));

    expect(calls.at(-1)?.body).toEqual({
      name: "kokosmelk",
      products: [
        { id: "s1", name: "Picnic kokosmelk", brand: "Picnic", quantity: "400 ml", count: null },
        { id: "s2", name: "Go-Tan kokosmelk", brand: "Go-Tan", quantity: "400 ml", count: 2 },
      ],
    });
    const picnic = within(screen.getByRole("dialog", { name: "kokosmelk" })).getByRole("region", {
      name: "Picnic-product",
    });
    expect(within(picnic).getByText("2 producten")).toBeDefined();
  });

  it("shows rows in the shape of the results while Picnic searches", async () => {
    serve();
    const base = globalThis.fetch;
    const answers: (() => void)[] = [];
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      url.startsWith("/api/menu/picnic/search")
        ? new Promise<Response>((resolve) => {
            answers.push(() => void base(url, init).then(resolve));
          })
        : base(url, init),
    );
    const sheet = await openLine("kokosmelk");
    await userEvent.click(within(sheet).getByRole("button", { name: "Kies product" }));
    const chooser = screen.getByRole("dialog", { name: "Kies product" });

    const waiting = await within(chooser).findByRole("status", { name: "Zoeken bij Picnic" });
    expect(waiting.querySelectorAll(".product-skeleton-row").length).toBe(4);
    expect(within(chooser).queryByText("Zoeken bij Picnic…")).toBeNull();

    await waitFor(() => expect(answers.length).toBeGreaterThan(0));
    for (const answer of answers) answer();
    expect(await within(chooser).findByText("Go-Tan kokosmelk")).toBeDefined();
    expect(within(chooser).queryByRole("status", { name: "Zoeken bij Picnic" })).toBeNull();
  });

  it("searches again for what is typed", async () => {
    const calls = serve();
    const sheet = await openLine("kokosmelk");
    await userEvent.click(await within(sheet).findByRole("button", { name: "Kies product" }));
    const field = within(screen.getByRole("dialog", { name: "Kies product" })).getByRole(
      "searchbox",
    );

    await userEvent.clear(field);
    await userEvent.type(field, "kokosroom");

    await waitFor(() => expect(calls.at(-1)?.url).toBe("/api/menu/picnic/search?q=kokosroom"));
  });

  it("replaces the one chosen product with a single tap on another", async () => {
    const calls = serve();
    const sheet = await openLine("spinazie (vers)");
    await userEvent.click(await within(sheet).findByRole("button", { name: "Wijzig product" }));
    const chooser = screen.getByRole("dialog", { name: "Kies product" });

    await userEvent.click(await within(chooser).findByRole("button", { name: /Go-Tan kokosmelk/ }));
    const picked = within(chooser).getByRole("region", { name: "Gekozen" });
    expect(within(picked).queryByText("Picnic gewassen spinazie")).toBeNull();
    expect(within(picked).getByText("Go-Tan kokosmelk")).toBeDefined();
    await userEvent.click(within(chooser).getByRole("button", { name: "Bewaar" }));

    expect(calls.at(-1)?.body).toMatchObject({
      name: "spinazie (vers)",
      products: [{ id: "s2", name: "Go-Tan kokosmelk" }],
    });
  });

  it("clears the remembered product with the cross next to it", async () => {
    const calls = serve();
    const sheet = await openLine("spinazie (vers)");
    await userEvent.click(await within(sheet).findByRole("button", { name: "Wijzig product" }));
    const chooser = screen.getByRole("dialog", { name: "Kies product" });

    expect(within(chooser).queryByRole("button", { name: "Wis keuze" })).toBeNull();
    await userEvent.click(
      within(chooser).getByRole("button", { name: "Haal Picnic gewassen spinazie weg" }),
    );
    await userEvent.click(within(chooser).getByRole("button", { name: "Bewaar" }));

    expect(calls.at(-1)).toMatchObject({
      method: "PUT",
      url: "/api/menu/picnic/products",
      body: { name: "spinazie (vers)", product: null },
    });
    const picnic = within(screen.getByRole("dialog", { name: "spinazie (vers)" })).getByRole(
      "region",
      { name: "Picnic-product" },
    );
    expect(within(picnic).getByRole("button", { name: "Kies product" })).toBeDefined();
  });

  it("says so in a short line when Picnic does not work, and the list keeps working", async () => {
    serve({ search: () => Response.json({ error: "Picnic doet het nu niet." }, { status: 502 }) });
    const sheet = await openLine("kokosmelk");
    await userEvent.click(await within(sheet).findByRole("button", { name: "Kies product" }));

    const chooser = screen.getByRole("dialog", { name: "Kies product" });
    expect(await within(chooser).findByText("Picnic doet het nu niet.")).toBeDefined();
  });

  it("points to Mijn when the link expired", async () => {
    serve({
      search: () =>
        Response.json({ error: "De koppeling met Picnic is verlopen." }, { status: 409 }),
    });
    const sheet = await openLine("kokosmelk");
    await userEvent.click(await within(sheet).findByRole("button", { name: "Kies product" }));

    const chooser = screen.getByRole("dialog", { name: "Kies product" });
    expect(await within(chooser).findByText("De koppeling met Picnic is verlopen.")).toBeDefined();
    expect(within(chooser).getByRole("link", { name: "Koppel opnieuw" }).getAttribute("href")).toBe(
      "/beheer/boodschappen",
    );
  });
});
