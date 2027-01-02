import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  PicnicChoice,
  PicnicProduct,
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

const chosen = (key: string, name: string, quantity: string): PicnicChoice => ({
  key,
  productId: `s-${key}`,
  name,
  brand: null,
  quantity,
  chosenAt: "2026-12-31T18:00:00Z",
  chosenBy: "Mira",
  products: [{ id: `s-${key}`, name, brand: null, quantity, count: null }],
});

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

const list: ShoppingList = {
  week: nextWeek,
  lines: [
    row({
      key: "f:1",
      name: "eieren",
      fixed: true,
      product: chosen("eieren", "Picnic eitjes", "10 stuks"),
      unavailable: true,
    }),
    row({ key: "n:bosui|", name: "bosui" }),
    row({ key: "n:witlof|", name: "witlof" }),
    row({ key: "n:komijn|", name: "komijn", pantry: true }),
    row({
      key: "n:boter|g",
      name: "boter",
      unit: "g",
      amount: { min: 50, max: null },
      pantry: true,
      product: chosen("boter", "Picnic roomboter", "250 g"),
    }),
    row({ key: "n:prei|", name: "prei", removed: true }),
    row({ key: "n:kool|", name: "kool" }),
  ],
  check: [],
};

const product = (id: string, name: string): PicnicProduct => ({
  id,
  name,
  brand: null,
  quantity: "1 bos",
  price: 99,
  unitPrice: null,
  available: true,
  imageUrl: null,
});

function serve(status: PicnicStatus = linked) {
  const calls: { method: string; url: string; body: Record<string, unknown> | undefined }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, body });
    if (url === "/api/menu/picnic") return Response.json(status);
    if (url.startsWith("/api/menu/picnic/search")) {
      const q = new URL(url, "http://x").searchParams.get("q") ?? "";
      return Response.json({
        query: q,
        boughtBefore: [product(`s-${q}`, `Picnic ${q}`)],
        results: [],
        proposal: null,
      });
    }
    if (url === "/api/menu/picnic/products") {
      return Response.json({
        ...chosen(
          String(body?.name),
          String(
            (
              (body?.products as { name?: string }[] | undefined)?.[0] ??
              (body?.product as { name?: string } | undefined)
            )?.name,
          ),
          "1 bos",
        ),
      });
    }
    if (url === "/api/menu/picnic/basket") return Response.json({ week: nextWeek, lines: [] });
    if (url === `/api/menu/shopping/${nextWeek}`) return Response.json(list);
    return Response.json([]);
  });
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const line = (name: string) =>
  [...document.querySelectorAll<HTMLElement>(".shopping-line")].find((item) =>
    item.textContent?.includes(name),
  ) as HTMLElement;

describe("the Picnic product on each line", () => {
  it("shows the chosen product, or 'Kies product' where it is missing", async () => {
    serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("bosui");

    expect(within(line("eieren")).getByText("Picnic eitjes")).toBeDefined();
    expect(
      within(line("bosui")).getByRole("button", { name: "Kies product voor bosui" }),
    ).toBeDefined();
  });

  it("marks a line whose product Picnic cannot deliver, with Wissel to choose another", async () => {
    serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("bosui");

    expect(within(line("eieren")).getByText("Niet leverbaar")).toBeDefined();
    await userEvent.click(within(line("eieren")).getByRole("button", { name: "Wissel eieren" }));
    expect(await screen.findByRole("dialog", { name: "Kies product" })).toBeDefined();
    expect(within(line("kool")).queryByText("Niet leverbaar")).toBeNull();
  });

  it("shows the product of a pantry line too, without asking for one where it is missing", async () => {
    serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("bosui");

    expect(within(line("boter")).getByText("Picnic roomboter")).toBeDefined();
    expect(within(line("boter")).getByText(/250 g/)).toBeDefined();
    expect(within(line("komijn")).queryByRole("button", { name: /Kies product/ })).toBeNull();
  });

  it("counts the lines without a product, leaving out pantry, removed and ticked lines", async () => {
    localStorage.setItem("recepten.shopping.ticked", JSON.stringify({ [nextWeek]: ["n:kool|"] }));
    serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    const bar = await screen.findByRole("region", { name: "2 regels zonder product" });
    expect(within(bar).getByRole("button", { name: "Kies nu" })).toBeDefined();
    expect(within(line("kool")).queryByRole("button", { name: /Kies product/ })).toBeNull();
  });

  it("goes through them one by one, and closes after the last", async () => {
    const calls = serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await userEvent.click(await screen.findByRole("button", { name: "Kies nu" }));

    let sheet = screen.getByRole("dialog", { name: "Kies product" });
    expect(within(sheet).getByText("1 van 3")).toBeDefined();
    await userEvent.click(await within(sheet).findByRole("button", { name: /Picnic bosui/ }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Bewaar" }));
    expect(calls.at(-1)?.body).toMatchObject({ name: "bosui" });

    sheet = await screen.findByRole("dialog", { name: "Kies product" });
    expect(within(sheet).getByText("2 van 3")).toBeDefined();
    await userEvent.click(within(sheet).getByRole("button", { name: "Overslaan" }));

    sheet = await screen.findByRole("dialog", { name: "Kies product" });
    expect(within(sheet).getByText("3 van 3")).toBeDefined();
    await userEvent.click(within(sheet).getByRole("button", { name: "Overslaan" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(within(line("bosui")).getByText("Picnic bosui")).toBeDefined();
  });

  it("offers Overslaan in the walk also for a single line, but not from a line's own label", async () => {
    localStorage.setItem(
      "recepten.shopping.ticked",
      JSON.stringify({ [nextWeek]: ["n:kool|", "n:witlof|"] }),
    );
    serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await userEvent.click(await screen.findByRole("button", { name: "Kies nu" }));
    let sheet = screen.getByRole("dialog", { name: "Kies product" });
    expect(within(sheet).getByText("1 van 1")).toBeDefined();
    await userEvent.click(within(sheet).getByRole("button", { name: "Overslaan" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await userEvent.click(screen.getByRole("button", { name: "Kies product voor bosui" }));
    sheet = screen.getByRole("dialog", { name: "Kies product" });
    expect(within(sheet).queryByRole("button", { name: "Overslaan" })).toBeNull();
  });

  it("opens the line's sheet from its product part too", async () => {
    serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("bosui");
    const product = within(line("eieren")).getByText("Picnic eitjes");
    // The product sits inside the line's one button, next to the name.
    expect(product.closest("button")?.getAttribute("aria-label")).toBe("Meer over eieren");

    await userEvent.click(product);
    expect(screen.getByRole("dialog", { name: "eieren" })).toBeDefined();
  });

  it("asks for the missing products first when going to Picnic", async () => {
    serve();
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await userEvent.click(await screen.findByRole("button", { name: /^Naar Picnic/ }));

    const sheet = screen.getByRole("dialog", { name: "Kies product" });
    expect(within(sheet).getByText("1 van 3")).toBeDefined();
    for (let step = 0; step < 3; step += 1) {
      await userEvent.click(
        within(await screen.findByRole("dialog", { name: "Kies product" })).getByRole("button", {
          name: "Overslaan",
        }),
      );
    }
    expect(
      await screen.findByRole("dialog", {
        name: /Naar Picnic|toevoegen aan je volgende bestelling/,
      }),
    ).toBeDefined();
  });

  it("shows nothing of this when Picnic is not linked", async () => {
    serve({ ...linked, state: "unlinked", email: null });
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("bosui");
    expect(screen.queryByRole("button", { name: /Kies product/ })).toBeNull();
    expect(screen.queryByRole("region", { name: /zonder product/ })).toBeNull();
  });
});

describe("the photo of the Picnic product", () => {
  it("shows a small photo, a stack of two for a set, and nothing without photos", async () => {
    const photo = (id: string) =>
      `https://storefront-prod.nl.picnicinternational.com/static/images/${id}/small.png`;
    const withPhotos: ShoppingList = {
      ...list,
      lines: [
        row({
          key: "f:1",
          name: "eieren",
          fixed: true,
          product: {
            ...chosen("eieren", "Picnic eitjes", "10 stuks"),
            products: [
              {
                id: "s-eieren",
                name: "Picnic eitjes",
                brand: null,
                quantity: "10 stuks",
                count: null,
                imageUrl: photo("ei"),
              },
            ],
          },
        }),
        row({
          key: "n:kool|",
          name: "kool",
          product: {
            ...chosen("kool", "Witte kool", "1 stuk"),
            products: [
              {
                id: "a",
                name: "Witte kool",
                brand: null,
                quantity: "1 stuk",
                count: null,
                imageUrl: photo("a"),
              },
              {
                id: "b",
                name: "Spitskool",
                brand: null,
                quantity: "1 stuk",
                count: null,
                imageUrl: photo("b"),
              },
              {
                id: "c",
                name: "Rode kool",
                brand: null,
                quantity: "1 stuk",
                count: null,
                imageUrl: photo("c"),
              },
            ],
          },
        }),
        row({ key: "n:bosui|", name: "bosui", product: chosen("bosui", "Bosui", "1 bos") }),
      ],
    };
    serve();
    const fetcher = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
      url === `/api/menu/shopping/${nextWeek}` ? Response.json(withPhotos) : fetcher(url, init),
    );
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("bosui");

    const images = (name: string) =>
      [...line(name).querySelectorAll<HTMLImageElement>(".shopping-thumbs img")].map((img) => [
        img.getAttribute("src"),
        img.getAttribute("loading"),
        img.getAttribute("width"),
      ]);
    expect(images("eieren")).toEqual([[photo("ei"), "lazy", "30"]]);
    expect(images("kool").map(([src]) => src)).toEqual([photo("a"), photo("b")]);
    expect(line("bosui").querySelector(".shopping-thumbs")).toBeNull();
  });
});

describe("photos for products chosen before", () => {
  it("asks for them once on opening and reads the list again when some came in", async () => {
    const calls = serve();
    let reads = 0;
    let rounds = 0;
    const fetcher = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url === "/api/menu/picnic/products/images") {
        calls.push({ method: "POST", url, body: undefined });
        rounds += 1;
        return Response.json(rounds === 1 ? { found: 5, left: 1 } : { found: 1, left: 0 });
      }
      if (url === `/api/menu/shopping/${nextWeek}`) reads += 1;
      return fetcher(url, init);
    });
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    await screen.findByText("bosui");

    await waitFor(() => expect(reads).toBe(2));
    expect(calls.filter((call) => call.url === "/api/menu/picnic/products/images")).toHaveLength(2);
  });

  it("keeps the list as it is when Picnic does not give them", async () => {
    serve();
    const fetcher = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
      url === "/api/menu/picnic/products/images"
        ? Response.json({ error: "Picnic doet het nu niet." }, { status: 502 })
        : fetcher(url, init),
    );
    renderApp("/weekmenu/boodschappen", undefined, { editor: "editor" });
    expect(await screen.findByText("bosui")).toBeDefined();
    expect(screen.queryByText("Picnic doet het nu niet.")).toBeNull();
  });
});
