import { env, exports } from "cloudflare:workers";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hashInviteCode } from "./auth/invite-code.ts";
import { picnicApi } from "./picnic/client.ts";
import { basketCount, replaceAppItems } from "./picnic/replace.ts";
import { seal } from "./picnic/secret.ts";

/** Picnic's cart with these packs per product, as GET /cart returns it. */
function cartBody(packs: Record<string, number>) {
  return {
    items: Object.entries(packs).map(([id, quantity], index) => ({
      type: "ORDER_LINE",
      id: `line-${index}`,
      items: [{ type: "ORDER_ARTICLE", id }],
      decorators: [{ type: "QUANTITY", quantity }],
    })),
    decorator_overrides: {},
  };
}

/** The fake Picnic: the cart, and an answer per removed product. */
function fakePicnic(
  packs: Record<string, number>,
  answer: (productId: string) => Response = () => Response.json({}),
) {
  const calls: string[] = [];
  vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
    const request = new Request(input as RequestInfo, init);
    const path = request.url.replace(picnicApi, "");
    if (request.method === "POST" && path === "/deliveries/summary") {
      return summaries === "down" ? new Response("", { status: 503 }) : Response.json(summaries);
    }
    if (request.method === "GET" && path === "/cart") {
      calls.push("GET /cart");
      return Response.json(cartBody(packs));
    }
    if (request.method === "POST" && path === "/cart/remove_product") {
      const body = (await request.json()) as { product_id: string; count: number };
      calls.push(`remove ${body.product_id} ${body.count}`);
      return answer(body.product_id);
    }
    throw new Error(`Unexpected ${request.method} ${path}`);
  });
  return calls;
}

async function claim(
  week: string,
  key: string,
  productId: string,
  count: number,
  state = "added",
  addedAt = "2026-12-30T10:00:00.000Z",
) {
  await env.DB.prepare(
    "INSERT INTO picnic_cart (week, line_key, product_id, count, state, added_by, added_at) VALUES (?, ?, ?, ?, ?, 'editor@example.test', ?)",
  )
    .bind(week, key, productId, count, state, addedAt)
    .run();
}

const states = async () =>
  (
    await env.DB.prepare(
      "SELECT product_id, state FROM picnic_cart ORDER BY product_id, week",
    ).all<{
      product_id: string;
      state: string;
    }>()
  ).results.map((row) => `${row.product_id}:${row.state}`);

const base = "http://localhost:5173";
let cookie = "";

const call = (
  method: string,
  path: string,
  headers: Record<string, string> = { origin: base, cookie },
) => exports.default.fetch(`${base}${path}`, { method, headers });

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(
      await hashInviteCode("picnic-replace-1"),
      "editor@example.test",
      "2999-01-01T00:00:00.000Z",
    )
    .run();
  const response = await exports.default.fetch(`${base}/api/auth/invite/redeem`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ code: "picnic-replace-1" }),
  });
  cookie =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
});

beforeEach(async () => {
  await env.DB.exec("DELETE FROM picnic_cart");
  await env.DB.exec("DELETE FROM picnic_link");
  const { cipher, iv } = await seal(env.PICNIC_KEY_SECRET, "key-1");
  await env.DB.prepare(
    `INSERT INTO picnic_link (id, state, auth_key, auth_iv, device_id, email, linked_by, linked_at)
     VALUES (1, 'linked', ?, ?, 'ABCDEF0123456789', 'huis@example.test', 'editor@example.test', '2026-12-31T17:36:00.000Z')`,
  )
    .bind(cipher, iv)
    .run();
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no Picnic in tests"));
  orders([]);
});

type Summary = {
  status?: string;
  creation_time?: string;
  orders?: { status?: string; creation_time?: string; cancellation_time?: string | null }[];
};
let summaries: Summary[] | "down" = [];

/** The household's Picnic deliveries with their orders, as POST /deliveries/summary returns them. */
function orders(list: { creationTime: string; status?: string }[] | Summary[] | "down") {
  summaries =
    list === "down"
      ? "down"
      : list.map((entry) =>
          "creationTime" in entry
            ? {
                status: entry.status ?? "COMPLETED",
                creation_time: entry.creationTime,
                orders: [
                  { status: entry.status ?? "COMPLETED", creation_time: entry.creationTime },
                ],
              }
            : entry,
        );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the basket before adding", () => {
  it("is empty", async () => {
    const calls = fakePicnic({});
    expect(await basketCount(env)).toEqual({ total: 0, fromApp: 0 });
    expect(calls).toEqual(["GET /cart"]);
  });

  it("counts hand-added products, but none as the app's", async () => {
    fakePicnic({ "s-brood": 2 });
    expect(await basketCount(env)).toEqual({ total: 2, fromApp: 0 });
  });

  it("reads the count from the cart's decorator overrides", async () => {
    vi.mocked(globalThis.fetch).mockImplementation(async (input) =>
      String(input).endsWith("/deliveries/summary")
        ? Response.json([])
        : Response.json({
            items: [
              {
                id: "line-1",
                items: [{ id: "s-kaas" }],
                decorators: [{ type: "QUANTITY", quantity: 1 }],
              },
            ],
            decorator_overrides: { "s-kaas": [{ type: "QUANTITY", quantity: 3 }] },
          }),
    );
    await claim("2027-W01", "n:kaas|", "s-kaas", 2);
    expect(await basketCount(env)).toEqual({ total: 3, fromApp: 2 });
  });
});

describe("replacing what the app added", () => {
  it("removes nothing when only hand-added products are there", async () => {
    const calls = fakePicnic({ "s-brood": 2 });
    expect(await replaceAppItems(env)).toEqual([]);
    expect(calls).toEqual(["GET /cart"]);
  });

  it("removes only the app's products from a mixed basket, over all weeks", async () => {
    const calls = fakePicnic({ "s-brood": 2, "s-linzen": 1, "s-melk": 3 });
    await claim("2026-W53", "n:rode linzen|g", "s-linzen", 1);
    await claim("2027-W01", "n:melk|ml", "s-melk", 2);
    await claim("2027-W01", "n:kaas|", "s-kaas", 1, "unknown");

    const results = await replaceAppItems(env);

    expect(results.map((result) => [result.productId, result.count, result.status])).toEqual([
      ["s-linzen", 1, "removed"],
      ["s-melk", 2, "removed"],
    ]);
    expect(calls).toEqual(["GET /cart", "remove s-linzen 1", "remove s-melk 2"]);
    expect(await states()).toEqual(["s-kaas:unknown", "s-linzen:removed", "s-melk:removed"]);
  });

  it("removes at most what is still in the basket", async () => {
    const calls = fakePicnic({ "s-melk": 1 });
    await claim("2027-W01", "n:melk|ml", "s-melk", 3);

    await replaceAppItems(env);

    expect(calls).toEqual(["GET /cart", "remove s-melk 1"]);
  });

  it("keeps a refused remove as added and an unanswered one as removing, and goes on", async () => {
    fakePicnic({ "s-a": 1, "s-b": 1, "s-c": 1 }, (productId) =>
      productId === "s-a"
        ? Response.json({ error: { code: "NOPE" } }, { status: 400 })
        : productId === "s-b"
          ? new Response("", { status: 503 })
          : Response.json({}),
    );
    await claim("2027-W01", "n:a|", "s-a", 1);
    await claim("2027-W01", "n:b|", "s-b", 1);
    await claim("2027-W01", "n:c|", "s-c", 1);

    const results = await replaceAppItems(env);

    expect(results.map((result) => result.status)).toEqual(["failed", "uncertain", "removed"]);
    expect(await states()).toEqual(["s-a:added", "s-b:removing", "s-c:removed"]);

    // A remove without an answer is not repeated blindly.
    const again = fakePicnic({ "s-a": 1, "s-b": 1 });
    await replaceAppItems(env);
    expect(again).toEqual(["GET /cart", "remove s-a 1"]);
  });

  it("stops after an expired key", async () => {
    fakePicnic({ "s-a": 1, "s-b": 1 }, () => new Response("{}", { status: 401 }));
    await claim("2027-W01", "n:a|", "s-a", 1);
    await claim("2027-W01", "n:b|", "s-b", 1);

    const results = await replaceAppItems(env);

    expect(results.map((result) => result.status)).toEqual(["failed", "failed"]);
    expect(await states()).toEqual(["s-a:added", "s-b:added"]);
  });
});

describe("after an order", () => {
  it("never takes hand-added milk for the milk the app added before the last order", async () => {
    // W01: the app added 2 milk and the household ordered. W02: 1 milk added by hand.
    await claim("2026-W53", "n:melk|ml", "s-melk", 2, "added", "2026-12-28T09:00:00.000Z");
    orders([{ creationTime: "2026-12-29T18:00:00.000Z" }]);
    const calls = fakePicnic({ "s-melk": 1 });

    expect(await basketCount(env)).toEqual({ total: 1, fromApp: 0 });
    expect(await replaceAppItems(env)).toEqual([]);
    expect(calls.filter((call) => call.startsWith("remove"))).toEqual([]);
    expect(await states()).toEqual(["s-melk:ordered"]);
  });

  it("still replaces what the app added after the last order", async () => {
    await claim("2026-W53", "n:melk|ml", "s-melk", 2, "added", "2026-12-28T09:00:00.000Z");
    await claim("2027-W01", "n:kaas|", "s-kaas", 1, "added", "2026-12-31T09:00:00.000Z");
    orders([
      { creationTime: "2026-12-29T18:00:00.000Z" },
      { creationTime: "2027-01-05T18:00:00.000Z", status: "CANCELLED" },
    ]);
    const calls = fakePicnic({ "s-melk": 1, "s-kaas": 1 });

    await replaceAppItems(env);

    expect(calls).toEqual(["GET /cart", "remove s-kaas 1"]);
    expect(await states()).toEqual(["s-kaas:removed", "s-melk:ordered"]);
  });

  it("counts a second order for the same delivery", async () => {
    // Ordered on the 29th, the app added cheese on the 30th, and that went with an extra order
    // for the same delivery on the 31st. Cheese in the basket now was added by hand.
    await claim("2027-W01", "n:kaas|", "s-kaas", 1, "added", "2026-12-30T09:00:00.000Z");
    orders([
      {
        status: "CURRENT",
        creation_time: "2026-12-29T18:00:00.000Z",
        orders: [
          { status: "CURRENT", creation_time: "2026-12-29T18:00:00.000Z" },
          { status: "CURRENT", creation_time: "2026-12-31T08:00:00.000Z" },
          {
            status: "CANCELLED",
            creation_time: "2027-01-01T08:00:00.000Z",
            cancellation_time: "2027-01-01T09:00:00.000Z",
          },
        ],
      },
    ]);
    const calls = fakePicnic({ "s-kaas": 1 });

    expect(await basketCount(env)).toEqual({ total: 1, fromApp: 0 });
    expect(await replaceAppItems(env)).toEqual([]);
    expect(calls.filter((call) => call.startsWith("remove"))).toEqual([]);
    expect(await states()).toEqual(["s-kaas:ordered"]);
  });

  it("knows nothing when an order that was not cancelled has no time", async () => {
    await claim("2027-W01", "n:kaas|", "s-kaas", 1);
    orders([{ status: "CURRENT", orders: [{ status: "CURRENT" }] }]);
    fakePicnic({ "s-kaas": 1 });

    expect(await basketCount(env)).toEqual({ total: 1, fromApp: 0 });
    await expect(replaceAppItems(env)).rejects.toThrow(/Voeg toe in plaats van vervangen/);
  });

  it("does not mark a claim gone that was added after the basket was read", async () => {
    await claim("2027-W01", "n:kaas|", "s-kaas", 1, "added", "2999-01-01T00:00:00.000Z");
    fakePicnic({ "s-brood": 1 });

    await basketCount(env);
    expect(await states()).toEqual(["s-kaas:added"]);
  });

  it("offers no replace when the orders cannot be read", async () => {
    await claim("2027-W01", "n:kaas|", "s-kaas", 1);
    orders("down");
    const calls = fakePicnic({ "s-kaas": 1 });

    expect(await basketCount(env)).toEqual({ total: 1, fromApp: 0 });
    await expect(replaceAppItems(env)).rejects.toThrow(/Voeg toe in plaats van vervangen/);
    expect(calls.filter((call) => call.startsWith("remove"))).toEqual([]);
    expect(await states()).toEqual(["s-kaas:added"]);
  });

  it("marks a claim whose product left the basket as gone, so it can be added again", async () => {
    await claim("2027-W01", "n:kaas|", "s-kaas", 1);
    fakePicnic({ "s-brood": 1 });

    expect(await basketCount(env)).toEqual({ total: 1, fromApp: 0 });
    expect(await states()).toEqual(["s-kaas:gone"]);
  });
});

describe("two replaces at once", () => {
  it("remove each product once", async () => {
    await claim("2027-W01", "n:melk|ml", "s-melk", 2);
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const calls = fakePicnic({ "s-melk": 2 }, () => Response.json({}));
    const fetch = vi.mocked(globalThis.fetch).getMockImplementation();
    vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
      if (new Request(input as RequestInfo, init).url.endsWith("/cart/remove_product")) await gate;
      return fetch?.(input, init) as Promise<Response>;
    });

    const first = replaceAppItems(env);
    const second = replaceAppItems(env);
    await new Promise((resolve) => setTimeout(resolve, 50));
    release();
    const results = [...(await first), ...(await second)];

    expect(calls.filter((call) => call.startsWith("remove"))).toEqual(["remove s-melk 2"]);
    expect(results.map((result) => result.status)).toEqual(["removed"]);
  });
});

describe("the routes", () => {
  it("read the basket and replace for editors only, from the app's own origin", async () => {
    fakePicnic({ "s-brood": 2, "s-melk": 1 });
    await claim("2027-W01", "n:melk|ml", "s-melk", 1);

    const count = await call("GET", "/api/menu/picnic/cart");
    expect(await count.json()).toEqual({ total: 3, fromApp: 1 });
    const replaced = await call("POST", "/api/menu/picnic/cart/replace");
    expect(((await replaced.json()) as { results: { status: string }[] }).results).toEqual([
      { productId: "s-melk", count: 1, status: "removed" },
    ]);

    expect((await call("GET", "/api/menu/picnic/cart", { origin: base })).status).toBe(401);
    expect(
      (
        await call("POST", "/api/menu/picnic/cart/replace", {
          origin: "https://evil.example.test",
          cookie,
        })
      ).status,
    ).toBe(403);
  });
});
