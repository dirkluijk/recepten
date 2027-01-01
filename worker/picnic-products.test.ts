import { env, exports } from "cloudflare:workers";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hashInviteCode } from "./auth/invite-code.ts";
import { picnicCatalog, picnicRequestBudget } from "./picnic/products.ts";
import { seal } from "./picnic/secret.ts";

// Picnic's search (an RSC page and a server action) is faked where picnic-api is opened, so no
// test calls Picnic; plain fetches are refused below, to be sure.
const search = { results: vi.fn() };

class PicnicApiError extends Error {
  status: number;
  blocked: boolean;
  constructor(status: number, blocked = false) {
    super(`Picnic ${status}`);
    this.name = "PicnicApiError";
    this.status = status;
    this.blocked = blocked;
  }
}

const base = "http://localhost:5173";
let cookie = "";

function call(method: string, path: string, body?: unknown) {
  return exports.default.fetch(`${base}${path}`, {
    method,
    headers: { origin: base, "content-type": "application/json", cookie },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const tile = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  namePrefix: null,
  brand: "Picnic",
  qualityCue: null,
  imageId: `img-${id}`,
  displayPrice: 189,
  originalPrice: null,
  unitPrice: "€3,78/kg",
  comparisonPrice: null,
  priceRanges: null,
  unitQuantity: "500 gram, In prijs verlaagd",
  labels: [],
  isUnavailable: false,
  numberOfOrders: 12,
  ...extra,
});

const results = (rfy: ReturnType<typeof tile>[], other: ReturnType<typeof tile>[]) => ({
  query: "kwark",
  correctedQuery: null,
  recipes: [],
  products: {
    sections: [
      ...(rfy.length
        ? [{ id: "Opnieuw bestellen", type: "RFY", title: "Opnieuw bestellen", products: rfy }]
        : []),
      { id: "Kwark", type: "VISUAL", title: "Kwark", products: other },
    ],
    visualFilters: [],
    powerFilters: [],
    textualFilters: [],
    productIdsByFacetId: {},
    sortingOptions: [],
    selectedSorting: "RELEVANCE",
  },
});

async function link(state: "linked" | "expired" = "linked") {
  const { cipher, iv } = await seal(env.PICNIC_KEY_SECRET, "key-1");
  await env.DB.prepare(
    `INSERT INTO picnic_link (id, state, auth_key, auth_iv, device_id, email, linked_by, linked_at)
     VALUES (1, ?, ?, ?, 'ABCDEF0123456789', 'huis@example.test', 'editor@example.test', '2026-12-31T17:36:00.000Z')`,
  )
    .bind(state, state === "linked" ? cipher : null, state === "linked" ? iv : null)
    .run();
}

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(
      await hashInviteCode("picnic-products-1"),
      "editor@example.test",
      "2999-01-01T00:00:00.000Z",
    )
    .run();
  const response = await exports.default.fetch(`${base}/api/auth/invite/redeem`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ code: "picnic-products-1" }),
  });
  cookie =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
  await env.DB.prepare('UPDATE "user" SET name = ? WHERE email = ?')
    .bind("Dirk", "editor@example.test")
    .run();
});

beforeEach(async () => {
  await env.DB.exec("DELETE FROM picnic_link");
  await env.DB.exec("DELETE FROM picnic_products");
  search.results.mockReset();
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no Picnic in tests"));
  vi.spyOn(picnicCatalog, "open").mockImplementation((options) => ({
    getSearchResults: (query: string) => search.results(query, options),
    getImageUrl: (id: string) =>
      `https://storefront-prod.nl.picnicinternational.com/static/images/${id}/medium.png`,
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Picnic product access", () => {
  it("is private", async () => {
    for (const [method, path, body] of [
      ["GET", "/api/menu/picnic/search?q=kwark"],
      ["GET", "/api/menu/picnic/products"],
      ["PUT", "/api/menu/picnic/products", { name: "kwark", product: null }],
      ["POST", "/api/menu/picnic/proposals", { names: ["kwark"] }],
      ["POST", "/api/menu/picnic/products/images"],
    ] as const) {
      const response = await exports.default.fetch(`${base}${path}`, {
        method,
        headers: { origin: base, "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      expect(response.status).toBe(401);
    }
  });

  it("asks to link Picnic first, and to link again after it expired", async () => {
    const first = await call("GET", "/api/menu/picnic/search?q=kwark");
    expect(first.status).toBe(409);
    expect(((await first.json()) as { error: string }).error).toBe(
      "Koppel eerst Picnic in Mijn › Boodschappen.",
    );
    await link("expired");
    expect((await call("GET", "/api/menu/picnic/search?q=kwark")).status).toBe(409);
    expect(search.results).not.toHaveBeenCalled();
  });
});

describe("searching Picnic", () => {
  it("gives products bought before on top, the rest after, without doubles", async () => {
    await link();
    search.results.mockResolvedValue(
      results(
        [tile("s1", "Magere kwark")],
        [
          tile("s1", "Magere kwark"),
          tile("s2", "Volle kwark", { brand: null, imageId: null, unitQuantity: "1 kilo" }),
          tile("s3", "Skyr", { isUnavailable: true }),
        ],
      ),
    );

    const response = await call("GET", "/api/menu/picnic/search?q=%20kwark%20");

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toEqual({
      query: "kwark",
      boughtBefore: [
        {
          id: "s1",
          name: "Magere kwark",
          brand: "Picnic",
          quantity: "500 gram",
          price: 189,
          unitPrice: "€3,78/kg",
          available: true,
          imageUrl:
            "https://storefront-prod.nl.picnicinternational.com/static/images/img-s1/medium.png",
        },
      ],
      results: [
        expect.objectContaining({ id: "s2", brand: null, quantity: "1 kilo", imageUrl: null }),
        expect.objectContaining({ id: "s3", available: false }),
      ],
      proposal: expect.objectContaining({ id: "s1" }),
    });
    expect(search.results).toHaveBeenCalledWith("kwark", {
      countryCode: "NL",
      authKey: "key-1",
      deviceId: "ABCDEF0123456789",
    });
    expect(JSON.stringify(body)).not.toContain("key-1");
  });

  it("proposes nothing when several or no available products were bought before", async () => {
    await link();
    search.results.mockResolvedValueOnce(
      results([tile("s1", "Kwark"), tile("s2", "Kwark groot")], []),
    );
    expect(
      (
        (await (await call("GET", "/api/menu/picnic/search?q=kwark")).json()) as {
          proposal: unknown;
        }
      ).proposal,
    ).toBeNull();
    search.results.mockResolvedValueOnce(
      results([tile("s1", "Kwark", { isUnavailable: true })], [tile("s2", "Kwark")]),
    );
    expect(
      (
        (await (await call("GET", "/api/menu/picnic/search?q=kwark")).json()) as {
          proposal: unknown;
        }
      ).proposal,
    ).toBeNull();
  });

  it("proposes nothing when more than six available products were bought before", async () => {
    await link();
    search.results.mockResolvedValue(
      results(
        [
          ...Array.from({ length: 6 }, (_, index) =>
            tile(`u${index}`, `Kwark ${index}`, { isUnavailable: true }),
          ),
          tile("a1", "Kwark a"),
          tile("a2", "Kwark b"),
        ],
        [],
      ),
    );
    const body = (await (await call("GET", "/api/menu/picnic/search?q=kwark")).json()) as {
      boughtBefore: unknown[];
      proposal: unknown;
    };
    expect(body.boughtBefore).toHaveLength(6);
    expect(body.proposal).toBeNull();

    search.results.mockResolvedValue(
      results(
        [
          ...Array.from({ length: 7 }, (_, index) =>
            tile(`u${index}`, `Kwark ${index}`, { isUnavailable: true }),
          ),
          tile("a1", "Kwark a"),
        ],
        [],
      ),
    );
    expect(
      (
        (await (await call("GET", "/api/menu/picnic/search?q=kwark")).json()) as {
          proposal: { id: string } | null;
        }
      ).proposal?.id,
    ).toBe("a1");
  });

  it("caps the results", async () => {
    await link();
    search.results.mockResolvedValue(
      results(
        Array.from({ length: 9 }, (_, index) => tile(`r${index}`, `Kwark ${index}`)),
        Array.from({ length: 30 }, (_, index) => tile(`p${index}`, `Kwark ${index}`)),
      ),
    );
    const body = (await (await call("GET", "/api/menu/picnic/search?q=kwark")).json()) as {
      boughtBefore: unknown[];
      results: unknown[];
    };
    expect(body.boughtBefore).toHaveLength(6);
    expect(body.results).toHaveLength(12);
  });

  it("refuses an empty or long query", async () => {
    await link();
    expect((await call("GET", "/api/menu/picnic/search?q=%20")).status).toBe(400);
    expect((await call("GET", `/api/menu/picnic/search?q=${"a".repeat(101)}`)).status).toBe(400);
  });

  it("explains Picnic's failures, and marks a refused key as expired", async () => {
    await link();
    const errors = vi.spyOn(console, "error");
    search.results.mockRejectedValueOnce(new PicnicApiError(403, true));
    const blocked = await call("GET", "/api/menu/picnic/search?q=kwark");
    expect(blocked.status).toBe(502);
    expect(((await blocked.json()) as { error: string }).error).toBe(
      "Picnic laat ons nu even niet binnen. Probeer het later nog eens.",
    );

    search.results.mockRejectedValueOnce(new Error("Unexpected fetchSearchResults response"));
    const down = await call("GET", "/api/menu/picnic/search?q=kwark");
    expect(((await down.json()) as { error: string }).error).toBe(
      "Picnic doet het nu niet. Probeer het later nog eens.",
    );

    search.results.mockRejectedValueOnce(new PicnicApiError(401));
    const expired = await call("GET", "/api/menu/picnic/search?q=kwark");
    expect(((await expired.json()) as { error: string }).error).toBe(
      "De koppeling met Picnic is verlopen. Koppel opnieuw.",
    );
    expect(await env.DB.prepare("SELECT state, auth_key FROM picnic_link").first()).toEqual({
      state: "expired",
      auth_key: null,
    });
    expect(errors).not.toHaveBeenCalled();
  });

  it("is off with the kill switch", async () => {
    await link();
    const { app } = await import("./app.ts");
    const response = await app.request(
      `${base}/api/menu/picnic/search?q=kwark`,
      { headers: { origin: base, cookie } },
      { ...env, PICNIC_ENABLED: "false" },
    );
    expect(response.status).toBe(503);
    expect(search.results).not.toHaveBeenCalled();
  });
});

describe("the requests to Picnic", () => {
  it("are capped per call, whatever picnic-api asks for, also in parallel", async () => {
    vi.mocked(picnicCatalog.open).mockRestore();
    const fetches = vi.mocked(globalThis.fetch);
    fetches.mockImplementation(async () => new Response("{}", { status: 200 }));
    const catalog = picnicCatalog.open({ countryCode: "NL", authKey: "k", deviceId: "D" });
    const http = (
      catalog as unknown as { http: { sendRequest(m: string, p: string): Promise<unknown> } }
    ).http;

    const done = await Promise.allSettled(
      Array.from({ length: picnicRequestBudget + 15 }, (_, index) =>
        http.sendRequest("GET", `/chunk-${index}`),
      ),
    );

    expect(fetches).toHaveBeenCalledTimes(picnicRequestBudget);
    expect(done.filter((result) => result.status === "rejected")).toHaveLength(15);
  });

  it("share one cap across the names of a proposal call", async () => {
    await link();
    const opened = vi.mocked(picnicCatalog.open);
    search.results.mockResolvedValue(results([], []));
    await call("POST", "/api/menu/picnic/proposals", { names: ["a", "b", "c"] });
    expect(opened).toHaveBeenCalledTimes(1);
  });
});

describe("the chosen product per ingredient name", () => {
  const product = { id: "s1", name: "Magere kwark", brand: "Picnic", quantity: "500 gram" };

  it("is stored per name for the household, and cleared", async () => {
    const saved = await call("PUT", "/api/menu/picnic/products", {
      name: "Magere kwark (bio)",
      product,
    });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({
      key: "magere kwark",
      productId: "s1",
      name: "Magere kwark",
      brand: "Picnic",
      quantity: "500 gram",
      chosenBy: "Dirk",
    });

    const choices = (await (await call("GET", "/api/menu/picnic/products")).json()) as Record<
      string,
      { productId: string; chosenAt: string }
    >;
    expect(Object.keys(choices)).toEqual(["magere kwark"]);
    expect(typeof choices["magere kwark"]?.chosenAt).toBe("string");

    await call("PUT", "/api/menu/picnic/products", {
      name: "magere kwark",
      product: { ...product, id: "s9", name: "Kwark 1 kg", quantity: "1 kilo" },
    });
    expect(
      (
        (await (await call("GET", "/api/menu/picnic/products")).json()) as Record<
          string,
          { productId: string }
        >
      )["magere kwark"]?.productId,
    ).toBe("s9");

    const cleared = await call("PUT", "/api/menu/picnic/products", {
      name: "magere kwark",
      product: null,
    });
    expect(await cleared.json()).toBeNull();
    expect(await (await call("GET", "/api/menu/picnic/products")).json()).toEqual({});
  });

  it("keeps a set of products with their counts, the first also in the old fields", async () => {
    const vegetables = [
      { id: "p1", name: "Paprika rood", brand: null, quantity: "Per stuk", count: 2 },
      { id: "c1", name: "Courgette", brand: "Picnic", quantity: "Per stuk", count: null },
      { id: "u1", name: "Rode uien", brand: null, quantity: "1 kilo", count: 1 },
    ];
    // Sold per piece: a weight per piece from the table by product name (TASK-113).
    const withWeights = [
      { ...vegetables[0], pieceGrams: 150 },
      { ...vegetables[1], pieceGrams: 300 },
      vegetables[2],
    ];
    const saved = await call("PUT", "/api/menu/picnic/products", {
      name: "groente (paprika, courgette, ui)",
      products: vegetables,
    });
    expect(await saved.json()).toMatchObject({
      key: "groente",
      productId: "p1",
      name: "Paprika rood",
      quantity: "Per stuk",
      products: withWeights,
    });
    const choices = (await (await call("GET", "/api/menu/picnic/products")).json()) as Record<
      string,
      { products: unknown[] }
    >;
    expect(choices.groente?.products).toEqual(withWeights);

    await call("PUT", "/api/menu/picnic/products", { name: "groente", products: [vegetables[1]] });
    expect(
      (
        (await (await call("GET", "/api/menu/picnic/products")).json()) as Record<
          string,
          { products: unknown[] }
        >
      ).groente?.products,
    ).toEqual([withWeights[1]]);

    const single = (await (
      await call("PUT", "/api/menu/picnic/products", { name: "kwark", product })
    ).json()) as { products: unknown[] };
    expect(single.products).toEqual([{ ...product, count: null }]);
  });

  // TASK-105: a small photo on the shopping list. Only Picnic's image id is kept, from an image
  // on Picnic's own host; the URL is made again when reading.
  it("keeps the image id of a product from Picnic's host, and nothing from elsewhere", async () => {
    const host = "https://storefront-prod.nl.picnicinternational.com/static/images";
    const saved = await call("PUT", "/api/menu/picnic/products", {
      name: "kokosmelk",
      products: [
        {
          id: "s1",
          name: "Kokosmelk",
          brand: null,
          quantity: "400 ml",
          count: null,
          imageUrl: `${host}/abc123/medium.png`,
        },
        {
          id: "s2",
          name: "Kokosmelk light",
          brand: null,
          quantity: "400 ml",
          count: null,
          imageUrl: "https://example.test/static/images/evil/medium.png",
        },
      ],
    });
    const products = ((await saved.json()) as { products: Record<string, unknown>[] }).products;
    expect(products[0]?.imageUrl).toBe(`${host}/abc123/small.png`);
    expect(products[1]).not.toHaveProperty("imageUrl");
    const { results } = await env.DB.prepare(
      "SELECT image_id FROM picnic_product_items WHERE key = 'kokosmelk' ORDER BY position",
    ).all<{ image_id: string | null }>();
    expect(results.map((row) => row.image_id)).toEqual(["abc123", null]);

    const single = (await (
      await call("PUT", "/api/menu/picnic/products", {
        name: "kwark",
        product: { ...product, imageUrl: `${host}/kw4rk/medium.png` },
      })
    ).json()) as { products: Record<string, unknown>[] };
    expect(single.products[0]?.imageUrl).toBe(`${host}/kw4rk/small.png`);
  });

  it("takes one to ten products, each with a count from 1 to 99 or none", async () => {
    const item = { id: "p", name: "P", brand: null, quantity: "1 stuk", count: null };
    const put = (products: unknown[]) =>
      call("PUT", "/api/menu/picnic/products", { name: "groente", products });
    expect((await put([])).status).toBe(400);
    expect(
      (await put(Array.from({ length: 11 }, (_, i) => ({ ...item, id: `p${i}` })))).status,
    ).toBe(400);
    expect((await put([{ ...item, count: 0 }])).status).toBe(400);
    expect((await put([item, item])).status).toBe(400);
  });

  it("validates the product", async () => {
    expect(
      (await call("PUT", "/api/menu/picnic/products", { name: "kwark", product: { id: "" } }))
        .status,
    ).toBe(400);
    expect(
      (await call("PUT", "/api/menu/picnic/products", { name: " ", product: null })).status,
    ).toBe(400);
  });
});

describe("proposals for lines without a choice", () => {
  it("searches only names without a choice, a few per call", async () => {
    await link();
    await call("PUT", "/api/menu/picnic/products", {
      name: "eieren",
      product: { id: "e1", name: "Eieren", brand: null, quantity: "10 stuks" },
    });
    search.results.mockImplementation(async (query: string) =>
      query === "kwark"
        ? results([tile("s1", "Magere kwark")], [])
        : results([], [tile("x", query)]),
    );

    const response = await call("POST", "/api/menu/picnic/proposals", {
      names: ["Kwark", "eieren", "bosui"],
    });

    expect(await response.json()).toEqual({
      kwark: expect.objectContaining({ id: "s1" }),
      bosui: null,
    });
    expect(search.results.mock.calls.map(([query]) => query)).toEqual(["kwark", "bosui"]);
    expect(
      (
        await call("POST", "/api/menu/picnic/proposals", {
          names: ["a", "b", "c", "d"],
        })
      ).status,
    ).toBe(400);
  });

  it("stops at the first failure of Picnic", async () => {
    await link();
    search.results.mockRejectedValue(new Error("down"));
    const response = await call("POST", "/api/menu/picnic/proposals", { names: ["a", "b"] });
    expect(response.status).toBe(502);
    expect(search.results).toHaveBeenCalledTimes(1);
  });
});

// TASK-109: choices made before TASK-105 have no photo; a background call finds them, a few at a time.
describe("photos for products chosen before", () => {
  const put = (name: string, id: string, productName: string) =>
    call("PUT", "/api/menu/picnic/products", {
      name,
      products: [{ id, name: productName, brand: null, quantity: "1 stuk", count: null }],
    });
  const imageIds = async () =>
    (
      await env.DB.prepare("SELECT key, image_id FROM picnic_product_items ORDER BY key").all<{
        key: string;
        image_id: string | null;
      }>()
    ).results;

  it("looks up the photo by the product's name, matches the id, and keeps only the image id", async () => {
    await link();
    await put("kwark", "s1", "Magere kwark");
    await put("melk", "s2", "Halfvolle melk");
    search.results.mockImplementation(async (query: string) =>
      query === "Magere kwark"
        ? results([tile("s9", "Andere kwark")], [tile("s1", "Magere kwark", { imageId: "kw4rk" })])
        : results([], [tile("s7", "Iets anders")]),
    );

    const answer = await call("POST", "/api/menu/picnic/products/images");
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ found: 1, left: 0 });
    expect(await imageIds()).toEqual([
      { key: "kwark", image_id: "kw4rk" },
      // Looked for and not found: not asked again.
      { key: "melk", image_id: "" },
    ]);
    const choices = (await (await call("GET", "/api/menu/picnic/products")).json()) as Record<
      string,
      { products: Record<string, unknown>[] }
    >;
    expect(choices.kwark?.products[0]?.imageUrl).toBe(
      "https://storefront-prod.nl.picnicinternational.com/static/images/kw4rk/small.png",
    );
    expect(choices.melk?.products[0]).not.toHaveProperty("imageUrl");
    expect(await (await call("POST", "/api/menu/picnic/products/images")).json()).toEqual({
      found: 0,
      left: 0,
    });
  });

  it("does five products per call and says how many are left", async () => {
    await link();
    for (let index = 1; index <= 7; index += 1)
      await put(`p${index}`, `s${index}`, `Product ${index}`);
    search.results.mockImplementation(async (query: string) => {
      const id = `s${query.split(" ")[1]}`;
      return results([], [tile(id, query)]);
    });
    expect(await (await call("POST", "/api/menu/picnic/products/images")).json()).toEqual({
      found: 5,
      left: 2,
    });
    expect(search.results).toHaveBeenCalledTimes(5);
  });

  it("leaves a choice alone that was replaced while its photo was looked up", async () => {
    await link();
    await put("kwark", "s1", "Magere kwark");
    search.results.mockImplementation(async () => {
      // Someone chooses another product for kwark during the search.
      await env.DB.prepare(
        "UPDATE picnic_product_items SET product_id = 's8', name = 'Volle kwark' WHERE key = 'kwark'",
      ).run();
      return results([], [tile("s1", "Magere kwark", { imageId: "kw4rk" })]);
    });

    expect(await (await call("POST", "/api/menu/picnic/products/images")).json()).toEqual({
      found: 0,
      left: 1,
    });
    expect(await imageIds()).toEqual([{ key: "kwark", image_id: null }]);
  });

  it("keeps the rest for later when Picnic fails, and marks nothing as looked for", async () => {
    await link();
    await put("kwark", "s1", "Magere kwark");
    search.results.mockRejectedValue(new Error("down"));
    const answer = await call("POST", "/api/menu/picnic/products/images");
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ found: 0, left: 1 });
    expect(await imageIds()).toEqual([{ key: "kwark", image_id: null }]);
  });
});
