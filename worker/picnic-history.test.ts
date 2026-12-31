import { env } from "cloudflare:workers";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import { app } from "./app.ts";
import { hashInviteCode } from "./auth/invite-code.ts";
import { insertRecipe } from "./db/recipes.ts";
import { picnicHistory } from "./picnic/history.ts";
import { seal } from "./picnic/secret.ts";

const base = "http://localhost:5173";
let cookie = "";
const runs: { model: string; input: Record<string, unknown> }[] = [];
let aiAnswer: () => unknown = () => ({});

const fakeAi = {
  run: async (model: string, input: Record<string, unknown>) => {
    runs.push({ model, input });
    return aiAnswer();
  },
} as unknown as Ai;

function call(method: string, path: string, body?: unknown, overrides: Partial<Env> = {}) {
  return app.fetch(
    new Request(`${base}${path}`, {
      method,
      headers: { origin: base, "content-type": "application/json", cookie },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    { ...env, AI: fakeAi, ...overrides },
    {
      waitUntil: () => {},
      passThroughOnException: () => {},
      props: {},
    } as unknown as ExecutionContext,
  );
}

const line = (productId: string, name: string, unitQuantity = "500 gram") => ({
  id: `l-${productId}`,
  productId,
  name,
  unitQuantity,
});

/** Picnic's deliveries, newest first; each delivery one order. */
const deliveries: { id: string; items: ReturnType<typeof line>[] }[] = [
  {
    id: "d1",
    items: [
      line("lin", "Picnic rode linzen", "500 gram"),
      line("kok1", "Kokosmelk", "400 ml"),
      line("eie", "Picnic eieren", "10 stuks"),
    ],
  },
  {
    id: "d2",
    items: [line("kok2", "Kokosmelk light", "400 ml"), line("spi", "Spinazie", "300 gram")],
  },
  { id: "d3", items: [line("lin", "Picnic rode linzen"), line("eie", "Picnic eieren")] },
];

const history = {
  summaries: vi.fn(),
  delivery: vi.fn(),
};

const toolCall = (picks: { ingredient: string; productId: string | null }[], neurons = 6) => ({
  choices: [
    {
      message: {
        tool_calls: [
          {
            type: "function",
            function: { name: "pick_products", arguments: JSON.stringify({ picks }) },
          },
        ],
      },
    },
  ],
  usage: { neurons },
});

type Suggestions = {
  deliveries: number;
  suggestions: {
    key: string;
    name: string;
    product: { id: string; name: string; brand: null; quantity: string };
    timesBought: number;
    confidence: string;
    alternatives: { id: string }[];
  }[];
};

const suggest = async (overrides: Partial<Env> = {}) => {
  const response = await call("POST", "/api/menu/picnic/history/suggestions", undefined, overrides);
  return { status: response.status, body: (await response.json()) as Suggestions };
};

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(
      await hashInviteCode("picnic-history-1"),
      "editor@example.test",
      "2999-01-01T00:00:00.000Z",
    )
    .run();
  const response = await app.fetch(
    new Request(`${base}/api/auth/invite/redeem`, {
      method: "POST",
      headers: { origin: base, "content-type": "application/json" },
      body: JSON.stringify({ code: "picnic-history-1" }),
    }),
    env,
    {
      waitUntil: () => {},
      passThroughOnException: () => {},
      props: {},
    } as unknown as ExecutionContext,
  );
  cookie =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
});

beforeEach(async () => {
  for (const table of ["picnic_link", "picnic_products", "ai_usage"]) {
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
  runs.length = 0;
  aiAnswer = () => toolCall([]);
  history.summaries
    .mockReset()
    .mockResolvedValue(
      [
        ...deliveries.map(({ id }) => ({ id, status: "COMPLETED" })),
        { id: "old", status: "COMPLETED" },
      ].concat(
        Array.from({ length: 10 }, (_, index) => ({ id: `older-${index}`, status: "COMPLETED" })),
      ),
    );
  history.delivery.mockReset().mockImplementation(async (id: string) => ({
    id,
    orders: [{ items: deliveries.find((delivery) => delivery.id === id)?.items ?? [] }],
  }));
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no Picnic in tests"));
  vi.spyOn(picnicHistory, "open").mockImplementation(() => ({
    getDeliverySummaries: (filter: string[]) => history.summaries(filter),
    getDelivery: (id: string) => history.delivery(id),
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("suggestions from earlier deliveries", () => {
  it("reads at most eight completed deliveries and suggests sure matches for names without a choice", async () => {
    await call("PUT", "/api/menu/picnic/products", {
      name: "spinazie",
      product: { id: "own", name: "Spinazie", brand: null, quantity: "300 gram" },
    });

    const { status, body } = await suggest();

    expect(status).toBe(200);
    expect(history.summaries).toHaveBeenCalledWith(["COMPLETED"]);
    expect(history.delivery).toHaveBeenCalledTimes(8);
    expect(body.deliveries).toBe(8);
    const lentils = body.suggestions.find((item) => item.key === "rode linzen");
    expect(lentils).toEqual({
      key: "rode linzen",
      name: "rode linzen",
      product: { id: "lin", name: "Picnic rode linzen", brand: null, quantity: "500 gram" },
      timesBought: 2,
      confidence: "sure",
      alternatives: [],
    });
    expect(body.suggestions.find((item) => item.key === "eieren")?.product.id).toBe("eie");
    expect(body.suggestions.find((item) => item.key === "spinazie")).toBeUndefined();
    expect(await env.DB.prepare("SELECT count(*) AS n FROM picnic_products").first("n")).toBe(1);
  });

  it("lets the model pick among close candidates, only from those candidates", async () => {
    aiAnswer = () =>
      toolCall([
        { ingredient: "kokosmelk", productId: "kok1" },
        { ingredient: "eieren", productId: "made-up" },
      ]);

    const { body } = await suggest();

    expect(runs).toHaveLength(1);
    expect(JSON.stringify(runs[0]?.input)).toContain("Kokosmelk light");
    expect(body.suggestions.find((item) => item.key === "kokosmelk")).toMatchObject({
      confidence: "ai",
      product: { id: "kok1" },
    });
    const usage = await env.DB.prepare("SELECT neurons FROM ai_usage").first("neurons");
    expect(usage).toBe(6);
  });

  it("keeps doubtful names doubtful when the model picks nothing or the budget is gone", async () => {
    aiAnswer = () => toolCall([{ ingredient: "kokosmelk", productId: null }]);
    expect(
      (await suggest()).body.suggestions.find((item) => item.key === "kokosmelk"),
    ).toMatchObject({
      confidence: "doubt",
      alternatives: [{ id: "kok1" }, { id: "kok2" }],
    });

    runs.length = 0;
    await env.DB.prepare(
      "INSERT INTO ai_usage (day, neurons) VALUES (?, 10000) ON CONFLICT (day) DO UPDATE SET neurons = 10000",
    )
      .bind(new Date().toISOString().slice(0, 10))
      .run();
    const { status, body } = await suggest();
    expect(status).toBe(200);
    expect(runs).toHaveLength(0);
    expect(body.suggestions.find((item) => item.key === "kokosmelk")?.confidence).toBe("doubt");
  });

  it("keeps the suggestions when the model fails", async () => {
    aiAnswer = () => {
      throw new Error("model down");
    };
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const { status, body } = await suggest();
    expect(status).toBe(200);
    expect(body.suggestions.find((item) => item.key === "kokosmelk")?.confidence).toBe("doubt");
    errors.mockRestore();
  });

  it("needs a linked account and explains Picnic's failures", async () => {
    history.summaries.mockRejectedValueOnce(
      Object.assign(new Error("x"), { name: "PicnicApiError", status: 500, blocked: false }),
    );
    const failed = await suggest();
    expect(failed.status).toBe(502);
    await env.DB.exec("DELETE FROM picnic_link");
    expect((await suggest()).status).toBe(409);
  });
});

describe("Leg vast", () => {
  const product = (id: string) => ({ id, name: `Product ${id}`, brand: null, quantity: "1 stuk" });

  it("saves only the given suggestions and never over an existing choice", async () => {
    await call("PUT", "/api/menu/picnic/products", { name: "kwark", product: product("own") });

    const response = await call("POST", "/api/menu/picnic/history/confirm", {
      items: [
        { name: "Rode linzen", product: product("lin") },
        { name: "kwark", product: product("other") },
      ],
    });

    expect(await response.json()).toEqual({ saved: ["rode linzen"], skipped: ["kwark"] });
    const choices = (await (await call("GET", "/api/menu/picnic/products")).json()) as Record<
      string,
      { productId: string }
    >;
    expect(choices["rode linzen"]?.productId).toBe("lin");
    expect(choices.kwark?.productId).toBe("own");
  });

  it("is private, bounded and off with the kill switch", async () => {
    const anonymous = await app.fetch(
      new Request(`${base}/api/menu/picnic/history/confirm`, {
        method: "POST",
        headers: { origin: base, "content-type": "application/json" },
        body: JSON.stringify({ items: [] }),
      }),
      env,
      {
        waitUntil: () => {},
        passThroughOnException: () => {},
        props: {},
      } as unknown as ExecutionContext,
    );
    expect(anonymous.status).toBe(401);
    const many = Array.from({ length: 101 }, (_, index) => ({
      name: `x${index}`,
      product: product("p"),
    }));
    expect((await call("POST", "/api/menu/picnic/history/confirm", { items: many })).status).toBe(
      400,
    );
    expect(
      (
        await call("POST", "/api/menu/picnic/history/suggestions", undefined, {
          PICNIC_ENABLED: "false",
        })
      ).status,
    ).toBe(503);
  });
});
