import { env, exports } from "cloudflare:workers";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import type { MenuDayBody } from "../shared/schema.ts";
import type { ShoppingList } from "../shared/types.ts";
import { hashInviteCode } from "./auth/invite-code.ts";
import { insertRecipe } from "./db/recipes.ts";
import { picnicApi } from "./picnic/client.ts";
import { picnicCatalog } from "./picnic/products.ts";
import { seal } from "./picnic/secret.ts";

const base = "http://localhost:5173";
const week = "2027-W02";
const monday = "2027-01-11";
const tuesday = "2027-01-12";
let cookie = "";

function call(method: string, path: string, body?: unknown) {
  return exports.default.fetch(`${base}${path}`, {
    method,
    headers: { origin: base, "content-type": "application/json", cookie },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const search = { results: vi.fn() };

const tile = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  brand: "Picnic",
  imageId: null,
  displayPrice: 199,
  unitPrice: null,
  unitQuantity: "250 gram",
  isUnavailable: false,
  ...extra,
});

const found = (rfy: ReturnType<typeof tile>[], other: ReturnType<typeof tile>[]) => ({
  products: {
    sections: [
      { type: "RFY", products: rfy },
      { type: "VISUAL", products: other },
    ],
  },
});

/** Picnic's cart: what was added, and an answer per product id. */
function fakeCart(answer: (productId: string) => Response = () => Response.json({ items: [] })) {
  const added: { productId: string; count: number; headers: Headers }[] = [];
  vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
    const request = new Request(input as RequestInfo, init);
    if (request.url !== `${picnicApi}/cart/add_product`)
      throw new Error(`Unexpected ${request.url}`);
    const body = (await request.json()) as { product_id: string; count: number };
    added.push({ productId: body.product_id, count: body.count, headers: request.headers });
    return answer(body.product_id);
  });
  return added;
}

const recipeDish = (recipe: string): MenuDayBody["dishes"][number] => ({
  recipe,
  text: "",
  url: null,
  source: null,
});

interface Line {
  key: string;
  name: string;
  source: string;
  count: number;
  inCart: boolean;
  product: { id: string; name: string } | null;
}

const basket = async () =>
  ((await (await call("POST", "/api/menu/picnic/basket", { week })).json()) as { lines: Line[] })
    .lines;

const byName = (lines: Line[], name: string) => lines.find((line) => line.name === name);

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashInviteCode("picnic-cart-1"), "editor@example.test", "2999-01-01T00:00:00.000Z")
    .run();
  const response = await exports.default.fetch(`${base}/api/auth/invite/redeem`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ code: "picnic-cart-1" }),
  });
  cookie =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
});

beforeEach(async () => {
  for (const table of [
    "picnic_link",
    "picnic_products",
    "picnic_cart",
    "picnic_proposals",
    "picnic_availability",
    "menu_days",
    "shopping_marks",
  ]) {
    await env.DB.exec(`DELETE FROM ${table}`);
  }
  await env.DB.exec("DELETE FROM recipes");
  for (const recipe of fixtureRecipes) await insertRecipe(env.DB, recipe);
  const { cipher, iv } = await seal(env.PICNIC_KEY_SECRET, "key-1");
  await env.DB.prepare(
    `INSERT INTO picnic_link (id, state, auth_key, auth_iv, device_id, email, linked_by, linked_at)
     VALUES (1, 'linked', ?, ?, 'ABCDEF0123456789', 'huis@example.test', 'editor@example.test', '2026-12-31T17:36:00.000Z')`,
  )
    .bind(cipher, iv)
    .run();
  // Monday: linzencurry (250 g rode linzen, 400 ml kokosmelk, 2-3 el currypasta, 150 g spinazie, 2 el yoghurt).
  await call("PUT", `/api/menu/days/${monday}`, {
    away: [],
    guests: 0,
    dishes: [recipeDish("linzencurry")],
  });
  await call("PUT", "/api/menu/picnic/products", {
    name: "rode linzen",
    product: { id: "s-linzen", name: "Rode linzen", brand: "Picnic", quantity: "200 gram" },
  });
  // As if the preview proposed k1 for the kokosmelk line.
  await env.DB.prepare(
    "INSERT INTO picnic_proposals (week, line_key, product_id) VALUES (?, 'n:kokosmelk|ml', 'k1')",
  )
    .bind(week)
    .run();
  search.results.mockReset();
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no Picnic in tests"));
  vi.spyOn(picnicCatalog, "open").mockImplementation(() => ({
    getSearchResults: (query: string) => search.results(query),
    getImageUrl: (id: string) => `https://picnic.test/${id}.png`,
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the preview", () => {
  it("lists every open line with its chosen product and pack count, without calling Picnic", async () => {
    await call("PUT", `/api/menu/shopping/${week}/marks`, { key: "n:spinazie|g", removed: true });

    const lines = await basket();

    expect(search.results).not.toHaveBeenCalled();
    expect(lines.map((line) => line.name)).toEqual([
      "eieren",
      "haverdrink",
      "kwark",
      "currypasta",
      "kokosmelk",
      "rode linzen",
      "yoghurt",
    ]);
    expect(byName(lines, "rode linzen")).toMatchObject({
      source: "chosen",
      count: 2,
      inCart: false,
      product: { id: "s-linzen", name: "Rode linzen", quantity: "200 gram", price: null },
    });
    expect(byName(lines, "kokosmelk")).toMatchObject({
      source: "pending",
      product: null,
      count: 1,
    });
  });

  it("resolves pending lines a few at a time: bought before, else a guess, else none", async () => {
    search.results.mockImplementation(async (query: string) =>
      query === "kokosmelk"
        ? found([tile("k1", "Kokosmelk", { unitQuantity: "400 ml" })], [])
        : query === "currypasta"
          ? found(
              [tile("c1", "Rode curry", { isUnavailable: true })],
              [tile("c2", "Currypasta groen", { isUnavailable: true }), tile("c3", "Currypasta")],
            )
          : found([], []),
    );

    const response = await call("POST", "/api/menu/picnic/basket/resolve", {
      week,
      keys: ["n:kokosmelk|ml", "n:currypasta|el", "n:yoghurt|el"],
    });
    const lines = ((await response.json()) as { lines: Line[] }).lines;

    expect(byName(lines, "kokosmelk")).toMatchObject({
      source: "bought-before",
      count: 1,
      product: { id: "k1", available: true },
    });
    expect(byName(lines, "currypasta")).toMatchObject({ source: "guess", product: { id: "c3" } });
    expect(byName(lines, "yoghurt")).toMatchObject({ source: "none", product: null });
    expect(search.results).toHaveBeenCalledTimes(3);
    expect(
      (
        await call("POST", "/api/menu/picnic/basket/resolve", {
          week,
          keys: ["a", "b", "c", "d"],
        })
      ).status,
    ).toBe(400);
  });

  it("fills in price, image and availability of a chosen product, which stays chosen", async () => {
    search.results.mockImplementation(async (query: string) =>
      query === "rode linzen"
        ? found(
            [],
            Array.from({ length: 20 }, (_, index) => tile(`x${index}`, "Linzen")).concat(
              tile("s-linzen", "Rode linzen", {
                isUnavailable: true,
                imageId: "img",
                unitQuantity: "200 gram",
              }),
            ),
          )
        : found([], []),
    );

    const lines = (
      (await (
        await call("POST", "/api/menu/picnic/basket/resolve", {
          week,
          keys: ["n:rode linzen|g"],
        })
      ).json()) as { lines: Line[] }
    ).lines;

    expect(lines[0]).toMatchObject({
      source: "chosen",
      count: 2,
      product: {
        id: "s-linzen",
        name: "Rode linzen",
        price: 199,
        available: false,
        imageUrl: "https://picnic.test/img.png",
      },
    });
  });

  it("keeps a chosen product it cannot find in the search as it is", async () => {
    search.results.mockResolvedValue(found([], [tile("other", "Linzen")]));
    const lines = (
      (await (
        await call("POST", "/api/menu/picnic/basket/resolve", {
          week,
          keys: ["n:rode linzen|g"],
        })
      ).json()) as { lines: Line[] }
    ).lines;
    expect(lines[0]).toMatchObject({
      source: "chosen",
      product: { id: "s-linzen", price: null, available: null },
    });
  });

  it("uses the count of a fixed grocery, also above twenty", async () => {
    await call("POST", "/api/menu/shopping/fixed", { name: "theezakjes", count: 40 });
    expect(byName(await basket(), "theezakjes")?.count).toBe(40);
    await env.DB.exec("DELETE FROM shopping_fixed WHERE name = 'theezakjes'");
    await call("POST", "/api/menu/shopping/fixed", { name: "brood", count: 2 });
    await call("PUT", "/api/menu/picnic/products", {
      name: "brood",
      product: { id: "b1", name: "Brood", brand: null, quantity: "800 gram" },
    });
    expect(byName(await basket(), "brood")).toMatchObject({ source: "chosen", count: 2 });
    await env.DB.exec("DELETE FROM shopping_fixed WHERE name = 'brood'");
  });
});

describe("a fixed grocery that recipes need too", () => {
  beforeEach(async () => {
    const recipe = fixtureRecipes.find((candidate) => candidate.slug === "appeltaartje");
    if (!recipe) throw new Error("fixture");
    await insertRecipe(env.DB, {
      ...recipe,
      slug: "pannenkoeken",
      title: "Pannenkoeken",
      number: null,
      ingredientGroups: [
        {
          name: null,
          ingredients: [
            { amount: { min: 4, max: null }, unit: null, name: "eieren", note: null },
            { amount: { min: 2, max: null }, unit: "el", name: "kwark", note: null },
          ],
        },
      ],
      steps: ["Bakken."],
      stepLinks: [],
    });
    await call("PUT", `/api/menu/days/${tuesday}`, {
      away: [],
      guests: 0,
      dishes: [recipeDish("pannenkoeken")],
    });
    await call("PUT", "/api/menu/picnic/products", {
      name: "eieren",
      product: { id: "e6", name: "Eieren", brand: null, quantity: "6 stuks" },
    });
    await call("PUT", "/api/menu/picnic/products", {
      name: "kwark",
      product: { id: "q1", name: "Kwark", brand: null, quantity: "500 gram" },
    });
  });

  describe("with a unit (TASK-115)", () => {
    const eggs = async (count: number, unit: string | null) => {
      const id = (
        (await (await call("GET", "/api/menu/shopping/fixed")).json()) as {
          id: number;
          name: string;
        }[]
      ).find((item) => item.name === "eieren")?.id;
      await call("PUT", `/api/menu/shopping/fixed/${id}`, { name: "eieren", count, unit });
    };
    afterEach(() =>
      env.DB.exec("UPDATE shopping_fixed SET count = NULL, unit = NULL WHERE name = 'eieren'"),
    );
    const box = (quantity: string) =>
      call("PUT", "/api/menu/picnic/products", {
        name: "eieren",
        product: { id: "e6", name: "Eieren", brand: null, quantity },
      });
    const eieren = async () => {
      const lines = (
        (await (await call("POST", "/api/menu/picnic/basket", { week })).json()) as {
          lines: { name: string; items: Record<string, unknown>[] }[];
        }
      ).lines;
      return lines.find((line) => line.name === "eieren")?.items[0];
    };

    it("adds six eggs to the four for pancakes: two boxes of 6, or one of 10", async () => {
      await eggs(6, "stuk");
      expect(await eieren()).toMatchObject({ count: 2 });
      await box("10 stuks");
      expect(await eieren()).toMatchObject({ count: 1 });
    });

    it("is one box of 6 for six eggs without recipes", async () => {
      await eggs(6, "stuk");
      await env.DB.exec("DELETE FROM menu_days");
      expect(await eieren()).toMatchObject({ count: 1 });
      expect(await eieren()).not.toHaveProperty("needsCount");
    });

    it("counts a pack unit as packs, plus the recipes' needs", async () => {
      await eggs(2, "pak");
      // Two packs, plus four eggs in a box of six.
      expect(await eieren()).toMatchObject({ count: 3 });
    });

    it("asks to check one pack when the unit does not fit the product", async () => {
      await eggs(6, "stuk");
      await box("500 gram");
      expect(await eieren()).toMatchObject({ count: 1, needsCount: true });
    });
  });

  it("asks to check the count when the recipes need grams of a product per piece without a weight", async () => {
    const recipe = fixtureRecipes.find((candidate) => candidate.slug === "appeltaartje");
    if (!recipe) throw new Error("fixture");
    await insertRecipe(env.DB, {
      ...recipe,
      slug: "kwarktaart",
      title: "Kwarktaart",
      number: null,
      ingredientGroups: [
        {
          name: null,
          ingredients: [{ amount: { min: 300, max: null }, unit: "g", name: "kwark", note: null }],
        },
      ],
      steps: ["Bakken."],
      stepLinks: [],
    });
    await call("PUT", "/api/menu/days/2027-01-13", {
      away: [],
      guests: 0,
      dishes: [recipeDish("kwarktaart")],
    });
    const kwark = (pieceGrams?: number) =>
      call("PUT", "/api/menu/picnic/products", {
        name: "kwark",
        products: [
          { id: "q1", name: "Kwark", brand: null, quantity: "1 stuk", count: null, pieceGrams },
        ],
      });
    const item = async () =>
      (
        (await (await call("POST", "/api/menu/picnic/basket", { week })).json()) as {
          lines: { name: string; items: Record<string, unknown>[] }[];
        }
      ).lines.find((line) => line.name === "kwark")?.items[0];

    await kwark();
    expect(await item()).toMatchObject({
      count: 1,
      needsCount: true,
      weight: { needGrams: 300, pieceGrams: null, piecesPerPack: 1 },
    });
    await kwark(250);
    const counted = await item();
    // The fixed pack plus two pieces of 250 g for 300 g.
    expect(counted).toMatchObject({
      count: 3,
      weight: { needGrams: 300, pieceGrams: 250, piecesPerPack: 1 },
    });
    expect(counted).not.toHaveProperty("needsCount");
  });

  it("counts the fixed packs plus the recipes' need in packs of the chosen product", async () => {
    const lines = await basket();
    // One pack of six for the fixed part, plus four eggs: one more pack.
    expect(byName(lines, "eieren")).toMatchObject({ count: 2, source: "chosen" });
    // Two spoons cannot be counted in 500 g packs: the fixed pack covers them.
    expect(byName(lines, "kwark")?.count).toBe(1);
    expect(lines.filter((line) => line.name === "eieren")).toHaveLength(1);
  });

  it("adds up above twenty packs, and caps the total at 99 with a note", async () => {
    await env.DB.exec(
      "UPDATE ingredients SET amount_min = 126 WHERE name = 'eieren' AND group_id IN (SELECT g.id FROM ingredient_groups g JOIN recipes r ON r.id = g.recipe_id WHERE r.slug = 'pannenkoeken')",
    );
    expect(byName(await basket(), "eieren")).toMatchObject({ count: 22, capped: false });

    await env.DB.exec(
      "UPDATE ingredients SET amount_min = 1000 WHERE name = 'eieren' AND group_id IN (SELECT g.id FROM ingredient_groups g JOIN recipes r ON r.id = g.recipe_id WHERE r.slug = 'pannenkoeken')",
    );
    const eggs = byName(await basket(), "eieren") as Line & {
      capped: boolean;
      items: { count: number; capped: boolean }[];
    };
    expect(eggs).toMatchObject({ count: 99, capped: true });
    expect(eggs.items[0]).toMatchObject({ count: 99, capped: true });
  });

  it("adds the week's fixed count, and a product's own count still comes first", async () => {
    const eggs = byName(await basket(), "eieren");
    await call("PUT", `/api/menu/shopping/${week}/marks`, { key: eggs?.key, count: 2 });
    expect(byName(await basket(), "eieren")?.count).toBe(3);

    await call("PUT", "/api/menu/picnic/products", {
      name: "eieren",
      products: [{ id: "e6", name: "Eieren", brand: null, quantity: "6 stuks", count: 5 }],
    });
    expect(byName(await basket(), "eieren")?.count).toBe(5);
  });
});

describe("a line with several products", () => {
  const vegetables = [
    { id: "p1", name: "Paprika", brand: null, quantity: "Per stuk", count: 2 },
    { id: "c1", name: "Courgette", brand: null, quantity: "Per stuk", count: null },
  ];

  beforeEach(async () => {
    await call("PUT", "/api/menu/picnic/products", { name: "kokosmelk", products: vegetables });
  });

  it("lists every product in the preview, a count of its own or one pack", async () => {
    const line = byName(await basket(), "kokosmelk") as Line & {
      items: { product: { id: string }; count: number; cart: string | null }[];
    };
    expect(line).toMatchObject({ source: "chosen", product: { id: "p1" }, count: 2 });
    expect(line.items).toEqual([
      expect.objectContaining({
        product: expect.objectContaining({ id: "p1" }),
        count: 2,
        cart: null,
      }),
      expect.objectContaining({
        product: expect.objectContaining({ id: "c1" }),
        count: 1,
        cart: null,
      }),
    ]);
    // A single product without a count is still rounded from the line: 250 g in 200 g packs.
    const lentils = byName(await basket(), "rode linzen") as Line & { items: { count: number }[] };
    expect(lentils.items.map((item) => item.count)).toEqual([2]);
  });

  it("gives a fixed grocery with several products their own counts, and one pack for the rest", async () => {
    await call("POST", "/api/menu/shopping/fixed", { name: "fruit", count: 4 });
    await call("PUT", "/api/menu/picnic/products", {
      name: "fruit",
      products: [
        { id: "a1", name: "Appels", brand: null, quantity: "1 kilo", count: 2 },
        { id: "m1", name: "Mandarijnen", brand: null, quantity: "750 gram", count: null },
      ],
    });
    await call("PUT", "/api/menu/picnic/products", {
      name: "brood",
      products: [{ id: "b1", name: "Brood", brand: null, quantity: "800 gram", count: null }],
    });
    await call("POST", "/api/menu/shopping/fixed", { name: "brood", count: 3 });

    type WithItems = Line & { items: { count: number }[] };
    const lines = (await basket()) as WithItems[];
    const counts = (name: string) =>
      (lines.find((line) => line.name === name)?.items ?? []).map((item) => item.count);
    expect(counts("fruit")).toEqual([2, 1]);
    expect(counts("brood")).toEqual([3]);
    await env.DB.exec("DELETE FROM shopping_fixed WHERE name IN ('fruit', 'brood')");
  });

  it("adds each product once, and the line is in the cart when all of them are", async () => {
    const added = fakeCart((productId) =>
      productId === "c1"
        ? Response.json({ error: { code: "NOPE" } }, { status: 400 })
        : Response.json({}),
    );
    const body = {
      week,
      items: [
        { key: "n:kokosmelk|ml", productId: "p1", count: 2 },
        { key: "n:kokosmelk|ml", productId: "c1", count: 1 },
      ],
    };
    const first = (
      (await (await call("POST", "/api/menu/picnic/cart", body)).json()) as {
        results: { key: string; productId: string; status: string }[];
      }
    ).results;
    expect(first.map(({ productId, status }) => [productId, status])).toEqual([
      ["p1", "added"],
      ["c1", "failed"],
    ]);
    const shopping = (await (
      await call("GET", `/api/menu/shopping/${week}`)
    ).json()) as ShoppingList;
    expect(shopping.lines.find((line) => line.name === "kokosmelk")).toMatchObject({
      inCart: false,
      cart: null,
    });
    const items = (
      byName(await basket(), "kokosmelk") as Line & { items: { cart: string | null }[] }
    ).items;
    expect(items.map((item) => item.cart)).toEqual(["added", null]);

    added.length = 0;
    fakeCart();
    const again = (
      (await (await call("POST", "/api/menu/picnic/cart", body)).json()) as {
        results: { productId: string; status: string }[];
      }
    ).results;
    expect(again.map(({ productId, status }) => [productId, status])).toEqual([
      ["p1", "already"],
      ["c1", "added"],
    ]);
    const after = (await (await call("GET", `/api/menu/shopping/${week}`)).json()) as ShoppingList;
    expect(after.lines.find((line) => line.name === "kokosmelk")).toMatchObject({
      inCart: true,
      cart: "added",
    });
  });

  it("takes only products of the line's set", async () => {
    fakeCart();
    const result = (
      (await (
        await call("POST", "/api/menu/picnic/cart", {
          week,
          items: [{ key: "n:kokosmelk|ml", productId: "k1", count: 1 }],
        })
      ).json()) as { results: { status: string }[] }
    ).results[0];
    expect(result?.status).toBe("failed");
  });
});

describe("adding to the Picnic cart", () => {
  it("adds each product with its count and marks the lines for the week", async () => {
    const added = fakeCart();

    const response = await call("POST", "/api/menu/picnic/cart", {
      week,
      items: [
        { key: "n:rode linzen|g", productId: "s-linzen", count: 2 },
        { key: "n:kokosmelk|ml", productId: "k1", count: 1 },
      ],
    });

    expect(await response.json()).toEqual({
      results: [
        { key: "n:rode linzen|g", productId: "s-linzen", status: "added" },
        { key: "n:kokosmelk|ml", productId: "k1", status: "added" },
      ],
    });
    expect(added.map(({ productId, count }) => [productId, count])).toEqual([
      ["s-linzen", 2],
      ["k1", 1],
    ]);
    expect(added[0]?.headers.get("x-picnic-auth")).toBe("key-1");
    const shopping = (await (
      await call("GET", `/api/menu/shopping/${week}`)
    ).json()) as ShoppingList;
    expect(shopping.lines.find((line) => line.name === "rode linzen")?.inCart).toBe(true);
    expect(shopping.lines.find((line) => line.name === "yoghurt")?.inCart).toBe(false);
    expect(byName(await basket(), "rode linzen")?.inCart).toBe(true);
    const next = (await (await call("GET", "/api/menu/shopping/2027-W03")).json()) as ShoppingList;
    expect(next.lines.some((line) => line.inCart)).toBe(false);
  });

  it("never adds a line twice in a week, also when two editors tap at once", async () => {
    const added = fakeCart();
    const body = { week, items: [{ key: "n:rode linzen|g", productId: "s-linzen", count: 2 }] };

    const [first, second] = await Promise.all([
      call("POST", "/api/menu/picnic/cart", body),
      call("POST", "/api/menu/picnic/cart", body),
    ]);
    const statuses = [
      ...((await first.json()) as { results: { status: string }[] }).results,
      ...((await second.json()) as { results: { status: string }[] }).results,
    ].map((result) => result.status);

    // The second tap lands while the first add runs ("adding") or after it ("already").
    expect(statuses).toContain("added");
    expect(statuses.filter((status) => status !== "added")).toEqual([
      expect.stringMatching(/^(adding|already)$/),
    ]);
    expect(added).toHaveLength(1);
    const again = await call("POST", "/api/menu/picnic/cart", body);
    expect(((await again.json()) as { results: { status: string }[] }).results[0]?.status).toBe(
      "already",
    );
    expect(added).toHaveLength(1);
  });

  it("reports a product Picnic refuses, and lets it be tried again", async () => {
    let refuse = true;
    const added = fakeCart((productId) =>
      productId === "k1" && refuse
        ? Response.json({ error: { code: "PRODUCT_UNAVAILABLE" } }, { status: 400 })
        : Response.json({}),
    );
    const body = {
      week,
      items: [
        { key: "n:kokosmelk|ml", productId: "k1", count: 1 },
        { key: "n:rode linzen|g", productId: "s-linzen", count: 2 },
      ],
    };

    const results = (
      (await (await call("POST", "/api/menu/picnic/cart", body)).json()) as {
        results: { key: string; status: string; error?: string }[];
      }
    ).results;
    expect(results).toEqual([
      {
        key: "n:kokosmelk|ml",
        productId: "k1",
        status: "failed",
        error: "Picnic doet het nu niet. Probeer het later nog eens.",
      },
      { key: "n:rode linzen|g", productId: "s-linzen", status: "added" },
    ]);
    expect(byName(await basket(), "kokosmelk")?.inCart).toBe(false);

    refuse = false;
    const retry = (
      (await (await call("POST", "/api/menu/picnic/cart", body)).json()) as {
        results: { status: string }[];
      }
    ).results.map((result) => result.status);
    expect(retry).toEqual(["added", "already"]);
    expect(added.filter((item) => item.productId === "k1")).toHaveLength(2);
  });

  it("keeps a line that Picnic took as added, also when saving that fails at first", async () => {
    const added = fakeCart();
    const { addToPicnicCart } = await import("./picnic/cart.ts");
    let failures = 1;
    const flaky = new Proxy(env.DB, {
      get(target, property, receiver) {
        if (property !== "prepare") {
          const value = Reflect.get(target, property, receiver);
          return typeof value === "function" ? value.bind(target) : value;
        }
        return (sql: string) => {
          if (sql.includes("SET state = 'added'") && failures-- > 0) {
            throw new Error("D1 hiccup");
          }
          return target.prepare(sql);
        };
      },
    });

    const results = await addToPicnicCart(
      { ...env, DB: flaky },
      week,
      [{ key: "n:rode linzen|g", productId: "s-linzen", count: 2 }],
      "editor@example.test",
    );

    expect(results).toEqual([{ key: "n:rode linzen|g", productId: "s-linzen", status: "added" }]);
    expect(await env.DB.prepare("SELECT state FROM picnic_cart").first("state")).toBe("added");
    const again = (
      (await (
        await call("POST", "/api/menu/picnic/cart", {
          week,
          items: [{ key: "n:rode linzen|g", productId: "s-linzen", count: 2 }],
        })
      ).json()) as { results: { status: string }[] }
    ).results;
    expect(again[0]?.status).toBe("already");
    expect(added).toHaveLength(1);
  });

  it("answers uncertain when Picnic took the add but saving it keeps failing", async () => {
    const added = fakeCart();
    const { addToPicnicCart } = await import("./picnic/cart.ts");
    let failures = 99;
    const flaky = new Proxy(env.DB, {
      get(target, property, receiver) {
        if (property !== "prepare") {
          const value = Reflect.get(target, property, receiver);
          return typeof value === "function" ? value.bind(target) : value;
        }
        return (sql: string) => {
          if (sql.includes("SET state = 'added'") && failures-- > 0) {
            throw new Error("D1 hiccup");
          }
          return target.prepare(sql);
        };
      },
    });

    const results = await addToPicnicCart(
      { ...env, DB: flaky },
      week,
      [{ key: "n:rode linzen|g", productId: "s-linzen", count: 2 }],
      "editor@example.test",
    );

    expect(results).toEqual([
      {
        key: "n:rode linzen|g",
        productId: "s-linzen",
        status: "uncertain",
        error: "Misschien staat dit al in je Picnic-mandje. Kijk in Picnic of voeg het toch toe.",
      },
    ]);
    expect(await env.DB.prepare("SELECT state FROM picnic_cart").first("state")).toBe("adding");
    const again = (
      (await (
        await call("POST", "/api/menu/picnic/cart", {
          week,
          items: [{ key: "n:rode linzen|g", productId: "s-linzen", count: 2 }],
        })
      ).json()) as { results: { status: string }[] }
    ).results;
    expect(again[0]?.status).toBe("adding");
    await env.DB.exec("UPDATE picnic_cart SET added_at = '2000-01-01T00:00:00.000Z'");
    const later = (
      (await (
        await call("POST", "/api/menu/picnic/cart", {
          week,
          items: [{ key: "n:rode linzen|g", productId: "s-linzen", count: 2 }],
        })
      ).json()) as { results: { status: string }[] }
    ).results;
    expect(later[0]?.status).toBe("uncertain");
    expect(added).toHaveLength(1);
  });

  it("never frees a line whose add Picnic may have taken; that line is uncertain", async () => {
    const added = fakeCart();
    vi.mocked(globalThis.fetch).mockImplementationOnce(async () => {
      throw new TypeError("connection reset");
    });
    const body = { week, items: [{ key: "n:rode linzen|g", productId: "s-linzen", count: 2 }] };

    const first = (
      (await (await call("POST", "/api/menu/picnic/cart", body)).json()) as {
        results: { status: string; error?: string }[];
      }
    ).results[0];
    expect(first).toEqual({
      key: "n:rode linzen|g",
      productId: "s-linzen",
      status: "uncertain",
      error: "Misschien staat dit al in je Picnic-mandje. Kijk in Picnic of voeg het toch toe.",
    });

    const again = (
      (await (await call("POST", "/api/menu/picnic/cart", body)).json()) as {
        results: { status: string }[];
      }
    ).results[0];
    expect(again?.status).toBe("uncertain");
    expect(added).toHaveLength(0);

    const forced = (
      (await (
        await call("POST", "/api/menu/picnic/cart", {
          week,
          items: [{ ...body.items[0], force: true }],
        })
      ).json()) as { results: { status: string }[] }
    ).results[0];
    expect(forced?.status).toBe("added");
    expect(added).toHaveLength(1);
  });

  it("shows per line on the list and in the preview whether it is in the cart or uncertain", async () => {
    await env.DB.prepare(
      `INSERT INTO picnic_cart (week, line_key, product_id, count, state, added_by, added_at) VALUES
         (?1, 'n:rode linzen|g', 's-linzen', 2, 'added', 'e', '2026-12-31T18:00:00.000Z'),
         (?1, 'n:kokosmelk|ml', 'k1', 1, 'unknown', 'e', '2026-12-31T18:00:00.000Z'),
         (?1, 'n:yoghurt|el', 'y1', 1, 'adding', 'e', '2000-01-01T00:00:00.000Z'),
         (?1, 'n:currypasta|el', 'c1', 1, 'adding', 'e', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
    )
      .bind(week)
      .run();

    const shopping = (await (await call("GET", `/api/menu/shopping/${week}`)).json()) as {
      lines: { name: string; inCart: boolean; cart: string | null }[];
    };
    const state = (name: string) => shopping.lines.find((line) => line.name === name);
    expect(state("rode linzen")).toMatchObject({ inCart: true, cart: "added" });
    expect(state("kokosmelk")).toMatchObject({ inCart: false, cart: "uncertain" });
    expect(state("yoghurt")).toMatchObject({ inCart: false, cart: "uncertain" });
    expect(state("currypasta")).toMatchObject({ inCart: false, cart: "adding" });
    expect(state("spinazie")).toMatchObject({ inCart: false, cart: null });

    const lines = (await basket()) as (Line & { cart: string | null })[];
    expect(byName(lines, "kokosmelk")).toMatchObject({ cart: "uncertain" });
    expect(byName(lines, "rode linzen")).toMatchObject({ cart: "added", inCart: true });
  });

  it("does not add again after a claim that ran out without an outcome, unless asked", async () => {
    const added = fakeCart();
    await env.DB.prepare(
      `INSERT INTO picnic_cart (week, line_key, product_id, count, state, added_by, added_at)
       VALUES (?, 'n:rode linzen|g', 's-linzen', 2, 'adding', 'editor@example.test', '2000-01-01T00:00:00.000Z')`,
    )
      .bind(week)
      .run();
    const body = { week, items: [{ key: "n:rode linzen|g", productId: "s-linzen", count: 2 }] };

    const result = (
      (await (await call("POST", "/api/menu/picnic/cart", body)).json()) as {
        results: { status: string }[];
      }
    ).results[0];
    expect(result?.status).toBe("uncertain");
    expect(added).toHaveLength(0);
    expect(byName(await basket(), "rode linzen")?.inCart).toBe(false);

    await call("POST", "/api/menu/picnic/cart", {
      week,
      items: [{ ...body.items[0], force: true }],
    });
    expect(added).toHaveLength(1);
  });

  it("answers 'adding' while another editor's add of the line is still running", async () => {
    fakeCart();
    await env.DB.prepare(
      `INSERT INTO picnic_cart (week, line_key, product_id, count, state, added_by)
       VALUES (?, 'n:rode linzen|g', 's-linzen', 2, 'adding', 'editor@example.test')`,
    )
      .bind(week)
      .run();
    const result = (
      (await (
        await call("POST", "/api/menu/picnic/cart", {
          week,
          items: [{ key: "n:rode linzen|g", productId: "s-linzen", count: 2, force: true }],
        })
      ).json()) as { results: { status: string }[] }
    ).results[0];
    expect(result?.status).toBe("adding");
  });

  it("keeps a line uncertain after a server error or a timeout from Picnic", async () => {
    const answers: (() => Response)[] = [
      () => new Response("oops", { status: 500 }),
      () => new Response("gateway", { status: 504 }),
      () => {
        throw new DOMException("The operation timed out.", "TimeoutError");
      },
    ];
    for (const answer of answers) {
      await env.DB.exec("DELETE FROM picnic_cart");
      const added = fakeCart(answer);
      const body = { week, items: [{ key: "n:rode linzen|g", productId: "s-linzen", count: 2 }] };

      const first = (
        (await (await call("POST", "/api/menu/picnic/cart", body)).json()) as {
          results: { status: string }[];
        }
      ).results[0];
      const again = (
        (await (await call("POST", "/api/menu/picnic/cart", body)).json()) as {
          results: { status: string }[];
        }
      ).results[0];

      expect([first?.status, again?.status]).toEqual(["uncertain", "uncertain"]);
      expect(added.length).toBeLessThanOrEqual(1);
      expect(await env.DB.prepare("SELECT state FROM picnic_cart").first("state")).toBe("unknown");
    }
  });

  it("frees a line Picnic clearly refused, so it can be tried again", async () => {
    for (const status of [400, 404, 409, 422, 429]) {
      await env.DB.exec("DELETE FROM picnic_cart");
      fakeCart(() => Response.json({ error: { code: "NOPE" } }, { status }));
      const result = (
        (await (
          await call("POST", "/api/menu/picnic/cart", {
            week,
            items: [{ key: "n:rode linzen|g", productId: "s-linzen", count: 2 }],
          })
        ).json()) as { results: { status: string }[] }
      ).results[0];
      expect(result?.status).toBe("failed");
      expect(await env.DB.prepare("SELECT count(*) AS n FROM picnic_cart").first("n")).toBe(0);
    }
  });

  it("stops at an expired key, marks it, and leaves the rest open", async () => {
    const added = fakeCart(() => Response.json({ error: { code: "AUTH_ERROR" } }, { status: 401 }));
    const results = (
      (await (
        await call("POST", "/api/menu/picnic/cart", {
          week,
          items: [
            { key: "n:kokosmelk|ml", productId: "k1", count: 1 },
            { key: "n:rode linzen|g", productId: "s-linzen", count: 2 },
          ],
        })
      ).json()) as { results: { status: string; error?: string }[] }
    ).results;

    expect(results.map((result) => result.status)).toEqual(["failed", "failed"]);
    expect(results[0]?.error).toBe("De koppeling met Picnic is verlopen. Koppel opnieuw.");
    expect(added).toHaveLength(1);
    expect(await env.DB.prepare("SELECT state FROM picnic_link").first("state")).toBe("expired");
    expect(await env.DB.prepare("SELECT count(*) AS n FROM picnic_cart").first("n")).toBe(0);
  });

  it("only adds the chosen product of a line, or the one the preview proposed", async () => {
    await env.DB.exec("DELETE FROM picnic_proposals");
    const added = fakeCart();
    search.results.mockImplementation(async (query: string) =>
      query === "kokosmelk" ? found([], [tile("k1", "Kokosmelk")]) : found([], []),
    );
    const unknown = (
      (await (
        await call("POST", "/api/menu/picnic/cart", {
          week,
          items: [
            { key: "n:kokosmelk|ml", productId: "k1", count: 1 },
            { key: "n:rode linzen|g", productId: "iets-anders", count: 1 },
          ],
        })
      ).json()) as { results: { status: string; error?: string }[] }
    ).results;
    expect(unknown).toEqual([
      {
        key: "n:kokosmelk|ml",
        productId: "k1",
        status: "failed",
        error: "Kies eerst een product voor deze regel.",
      },
      {
        key: "n:rode linzen|g",
        productId: "iets-anders",
        status: "failed",
        error: "Kies eerst een product voor deze regel.",
      },
    ]);
    expect(added).toHaveLength(0);

    await call("POST", "/api/menu/picnic/basket/resolve", { week, keys: ["n:kokosmelk|ml"] });
    const proposed = (
      (await (
        await call("POST", "/api/menu/picnic/cart", {
          week,
          items: [
            { key: "n:kokosmelk|ml", productId: "k1", count: 1 },
            { key: "n:rode linzen|g", productId: "s-linzen", count: 2 },
          ],
        })
      ).json()) as { results: { status: string }[] }
    ).results.map((result) => result.status);
    expect(proposed).toEqual(["added", "added"]);
  });

  it("only adds open lines of that week's list", async () => {
    const added = fakeCart();
    await call("PUT", `/api/menu/shopping/${week}/marks`, { key: "n:spinazie|g", removed: true });

    const results = (
      (await (
        await call("POST", "/api/menu/picnic/cart", {
          week,
          items: [
            { key: "n:verzonnen|g", productId: "x1", count: 1 },
            { key: "n:spinazie|g", productId: "x2", count: 1 },
            { key: "n:kokosmelk|ml", productId: "k1", count: 1 },
          ],
        })
      ).json()) as { results: { key: string; status: string; error?: string }[] }
    ).results;

    expect(results).toEqual([
      {
        key: "n:verzonnen|g",
        productId: "x1",
        status: "failed",
        error: "Deze regel staat niet (meer) op de lijst.",
      },
      {
        key: "n:spinazie|g",
        productId: "x2",
        status: "failed",
        error: "Deze regel staat niet (meer) op de lijst.",
      },
      { key: "n:kokosmelk|ml", productId: "k1", status: "added" },
    ]);
    expect(added.map((item) => item.productId)).toEqual(["k1"]);
    expect(
      await (
        await call("POST", "/api/menu/picnic/cart", {
          week,
          items: [{ key: "n:kokosmelk|ml", productId: "k1", count: 40 }],
        })
      ).status,
    ).toBe(200);
  });

  it("takes at most ten products per call and checks them", async () => {
    const items = Array.from({ length: 11 }, (_, index) => ({
      key: `n:x${index}|`,
      productId: `p${index}`,
      count: 1,
    }));
    expect((await call("POST", "/api/menu/picnic/cart", { week, items })).status).toBe(400);
    expect(
      (
        await call("POST", "/api/menu/picnic/cart", {
          week,
          items: [{ key: "n:x|", productId: "p", count: 0 }],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call("POST", "/api/menu/picnic/cart", {
          week: "2027-W60",
          items: [{ key: "n:x|", productId: "p", count: 1 }],
        })
      ).status,
    ).toBe(400);
  });

  it("is private and off with the kill switch", async () => {
    for (const path of [
      "/api/menu/picnic/basket",
      "/api/menu/picnic/basket/resolve",
      "/api/menu/picnic/cart",
    ]) {
      const response = await exports.default.fetch(`${base}${path}`, {
        method: "POST",
        headers: { origin: base, "content-type": "application/json" },
        body: "{}",
      });
      expect(response.status).toBe(401);
    }
    const { app } = await import("./app.ts");
    const off = await app.request(
      `${base}/api/menu/picnic/cart`,
      {
        method: "POST",
        headers: { origin: base, "content-type": "application/json", cookie },
        body: JSON.stringify({ week, items: [{ key: "n:x|", productId: "p", count: 1 }] }),
      },
      { ...env, PICNIC_ENABLED: "false" },
    );
    expect(off.status).toBe(503);
  });
});

describe("a product sold per piece for a line in grams (TASK-113)", () => {
  const spinazie = (extra: Record<string, unknown> = {}) =>
    call("PUT", "/api/menu/picnic/products", {
      name: "spinazie",
      products: [
        {
          id: "s-spinazie",
          name: "Picnic spinazie",
          brand: "Picnic",
          quantity: "Per stuk",
          count: null,
          ...extra,
        },
      ],
    });
  const item = async () =>
    (
      (await (await call("POST", "/api/menu/picnic/basket", { week })).json()) as {
        lines: (Line & {
          items: {
            count: number;
            needsCount?: true;
            weight?: { needGrams: number; pieceGrams: number | null; piecesPerPack: number };
          }[];
        })[];
      }
    ).lines.find((line) => line.name === "spinazie")?.items[0];
  const chosen = async () =>
    (
      (await (await call("GET", "/api/menu/picnic/products")).json()) as Record<
        string,
        { products: { pieceGrams?: number | null }[] }
      >
    ).spinazie?.products[0];

  it("asks to check the count while the weight per piece is not known", async () => {
    await spinazie();
    expect(await chosen()).toMatchObject({ pieceGrams: null });
    expect(await item()).toMatchObject({
      count: 1,
      needsCount: true,
      weight: { needGrams: 150, pieceGrams: null, piecesPerPack: 1 },
    });
  });

  it("counts the pieces from a weight set on the choice, which stays when left out", async () => {
    await spinazie({ pieceGrams: 50 });
    expect(await chosen()).toMatchObject({ pieceGrams: 50 });
    const counted = await item();
    expect(counted?.count).toBe(3);
    expect(counted?.weight).toEqual({ needGrams: 150, pieceGrams: 50, piecesPerPack: 1 });
    expect(counted?.needsCount).toBeUndefined();

    await spinazie();
    expect(await chosen()).toMatchObject({ pieceGrams: 50 });
    await spinazie({ pieceGrams: null });
    expect(await chosen()).toMatchObject({ pieceGrams: null });
  });

  it("does not store a guess the app sends back unchanged", async () => {
    await call("PUT", "/api/menu/picnic/products", {
      name: "spinazie",
      product: { id: "s-bloemkool", name: "Picnic bloemkool", brand: "Picnic", quantity: "1 stuk" },
    });
    const sent = await chosen();
    await call("PUT", "/api/menu/picnic/products", {
      name: "spinazie",
      products: [{ ...sent, count: 2 }],
    });
    const stored = await env.DB.prepare(
      "SELECT piece_grams FROM picnic_product_items WHERE key = 'spinazie'",
    ).first<{ piece_grams: number | null }>();
    expect(stored?.piece_grams).toBeNull();
    expect(await chosen()).toMatchObject({ pieceGrams: 700, count: 2 });
  });

  it("starts from the table by product name", async () => {
    await call("PUT", "/api/menu/picnic/products", {
      name: "spinazie",
      product: { id: "s-bloemkool", name: "Picnic bloemkool", brand: "Picnic", quantity: "1 stuk" },
    });
    expect(await chosen()).toMatchObject({ pieceGrams: 700 });
    expect(await item()).toMatchObject({ count: 1 });
  });

  it("has no weight per piece on a product sold by weight", async () => {
    await spinazie({ quantity: "300 gram" });
    expect(await chosen()).not.toHaveProperty("pieceGrams");
    expect(await item()).not.toHaveProperty("needsCount");
    expect(await item()).not.toHaveProperty("weight");
  });
});

describe("servings per planned dish in the Picnic count (TASK-114)", () => {
  const withBroccoli = async (slug: string, title: string, servings: number, grams: number) => {
    const recipe = fixtureRecipes.find((candidate) => candidate.slug === "appeltaartje");
    if (!recipe) throw new Error("fixture");
    await insertRecipe(env.DB, {
      ...recipe,
      slug,
      title,
      number: null,
      servings: { min: servings, max: null },
      ingredientGroups: [
        {
          name: null,
          ingredients: [
            { amount: { min: grams, max: null }, unit: "g", name: "broccoli", note: null },
          ],
        },
      ],
      steps: ["Koken."],
      stepLinks: [],
    });
  };
  const broccoli = async () =>
    (
      (await (await call("POST", "/api/menu/picnic/basket", { week })).json()) as {
        lines: { name: string; amount: { min: number } | null; items: { count: number }[] }[];
      }
    ).lines.find((line) => line.name === "broccoli");
  const planBoth = async (servings?: number) => {
    const dish = (slug: string) => ({ ...recipeDish(slug), ...(servings ? { servings } : {}) });
    await call("PUT", `/api/menu/days/${monday}`, {
      away: [],
      guests: 0,
      dishes: [dish("gele-currysoep")],
    });
    await call("PUT", `/api/menu/days/${tuesday}`, {
      away: [],
      guests: 0,
      dishes: [dish("chicken-casserole")],
    });
  };

  beforeEach(async () => {
    await withBroccoli("gele-currysoep", "Gele currysoep", 3, 600);
    await withBroccoli("chicken-casserole", "Chicken casserole", 4, 800);
    await call("PUT", "/api/menu/picnic/products", {
      name: "broccoli",
      product: { id: "s-broccoli", name: "Picnic broccoli", brand: "Picnic", quantity: "Per stuk" },
    });
  });

  it("is 1400 g, four pieces of 450 g, for the whole recipes", async () => {
    await planBoth();
    expect(await broccoli()).toMatchObject({ amount: { min: 1400 }, items: [{ count: 4 }] });
  });

  it("is 800 g, two pieces, with both dishes for two", async () => {
    await planBoth(2);
    expect(await broccoli()).toMatchObject({ amount: { min: 800 }, items: [{ count: 2 }] });
  });
});

describe("unavailable products (TASK-117)", () => {
  const unavailableLentils = () =>
    search.results.mockImplementation(async (query: string) =>
      query === "rode linzen"
        ? found(
            [],
            [tile("s-linzen", "Rode linzen", { isUnavailable: true, unitQuantity: "200 gram" })],
          )
        : found([], []),
    );

  it("remembers a chosen product that resolve found unavailable, for the list and the basket", async () => {
    unavailableLentils();
    const resolved = (
      (await (
        await call("POST", "/api/menu/picnic/basket/resolve", { week, keys: ["n:rode linzen|g"] })
      ).json()) as {
        lines: (Line & { unavailable?: boolean; items: { unavailable?: boolean }[] })[];
      }
    ).lines[0];
    expect(resolved).toMatchObject({ unavailable: true, items: [{ unavailable: true }] });

    search.results.mockClear();
    const lines = (await basket()) as (Line & { unavailable?: boolean })[];
    const flag = (name: string) => lines.find((line) => line.name === name)?.unavailable;
    expect(flag("rode linzen")).toBe(true);
    expect(flag("kokosmelk")).toBe(false);
    const shopping = (await (await call("GET", `/api/menu/shopping/${week}`)).json()) as {
      lines: {
        name: string;
        unavailable?: boolean;
        product: { products: { unavailable?: boolean }[] } | null;
      }[];
    };
    const lentils = shopping.lines.find((line) => line.name === "rode linzen");
    expect(lentils?.unavailable).toBe(true);
    expect(lentils?.product?.products[0]?.unavailable).toBe(true);
    expect(search.results).not.toHaveBeenCalled();
  });

  it("clears the mark when resolve finds the product available again, and keeps it when not found", async () => {
    unavailableLentils();
    await call("POST", "/api/menu/picnic/basket/resolve", { week, keys: ["n:rode linzen|g"] });
    search.results.mockResolvedValue(found([], [tile("other", "Linzen")]));
    await call("POST", "/api/menu/picnic/basket/resolve", { week, keys: ["n:rode linzen|g"] });
    expect(byName(await basket(), "rode linzen")).toMatchObject({ unavailable: true });

    search.results.mockResolvedValue(
      found([], [tile("s-linzen", "Rode linzen", { unitQuantity: "200 gram" })]),
    );
    await call("POST", "/api/menu/picnic/basket/resolve", { week, keys: ["n:rode linzen|g"] });
    expect(byName(await basket(), "rode linzen")).toMatchObject({ unavailable: false });
  });

  it("refuses the whole add while an item is a product known to be unavailable", async () => {
    unavailableLentils();
    await call("POST", "/api/menu/picnic/basket/resolve", { week, keys: ["n:rode linzen|g"] });
    const added = fakeCart();

    const response = await call("POST", "/api/menu/picnic/cart", {
      week,
      items: [
        { key: "n:kokosmelk|ml", productId: "k1", count: 1 },
        { key: "n:rode linzen|g", productId: "s-linzen", count: 2 },
      ],
    });

    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: string }).error).toBe(
      "Niet leverbaar: Rode linzen. Wissel het product of haal de regel weg.",
    );
    expect(added).toHaveLength(0);
    expect(await env.DB.prepare("SELECT count(*) AS n FROM picnic_cart").first("n")).toBe(0);

    const without = await call("POST", "/api/menu/picnic/cart", {
      week,
      items: [{ key: "n:kokosmelk|ml", productId: "k1", count: 1 }],
    });
    expect(without.status).toBe(200);
    expect(added).toHaveLength(1);
  });
});

describe("an ingredient never ordered (TASK-116)", () => {
  afterEach(() => call("PUT", "/api/menu/shopping/pantry", { name: "rode linzen", state: "list" }));

  it("is not in the preview and cannot be added", async () => {
    expect(byName(await basket(), "rode linzen")).toBeDefined();
    await call("PUT", "/api/menu/shopping/pantry", { name: "rode linzen", state: "never" });
    expect(byName(await basket(), "rode linzen")).toBeUndefined();
    const { results } = (await (
      await call("POST", "/api/menu/picnic/cart", {
        week,
        items: [{ key: "n:rode linzen|g", productId: "s-linzen", count: 1 }],
      })
    ).json()) as { results: { status: string; error?: string }[] };
    expect(results[0]).toMatchObject({
      status: "failed",
      error: "Deze regel staat niet (meer) op de lijst.",
    });
  });
});
