import { env } from "cloudflare:workers";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "./app.ts";
import { hashInviteCode } from "./auth/invite-code.ts";
import { setSuggestTimeout } from "./links.ts";

const base = "http://localhost:5173";
let cookie = "";
let runs: { model: string; input: Record<string, unknown> }[] = [];
let answer: () => Promise<unknown>;

const fakeAi = {
  run: async (model: string, input: Record<string, unknown>) => {
    runs.push({ model, input });
    return answer();
  },
} as unknown as Ai;

function call(method: string, path: string, body?: unknown, withCookie = true) {
  return app.fetch(
    new Request(`${base}${path}`, {
      method,
      headers: {
        origin: base,
        "content-type": "application/json",
        ...(withCookie ? { cookie } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    { ...env, AI: fakeAi },
    {
      waitUntil: () => {},
      passThroughOnException: () => {},
      props: {},
    } as unknown as ExecutionContext,
  );
}

/** The model's answer as Workers AI returns a forced tool call. */
const toolCall = (steps: { step: number; ingredients: string[] }[], neurons = 7.5) => ({
  choices: [
    {
      message: {
        tool_calls: [
          {
            type: "function",
            function: { name: "link_steps", arguments: JSON.stringify({ steps }) },
          },
        ],
      },
    },
  ],
  usage: { neurons },
});

const recipe = {
  ingredients: [
    { name: "ui", group: null },
    { name: "rozemarijn", group: null },
    { name: "tijm", group: null },
    { name: "feta", group: null },
  ],
  steps: ["Fruit de ui.", "Stoof met de kruiden.", "Serveer met de kruiden en feta."],
  loose: [1, 2],
};

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashInviteCode("links-tests-1"), "editor@example.test", "2999-01-01T00:00:00.000Z")
    .run();
  const response = await call("POST", "/api/auth/invite/redeem", { code: "links-tests-1" }, false);
  cookie =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
});

beforeEach(async () => {
  runs = [];
  setSuggestTimeout(20_000);
  await env.DB.exec("DELETE FROM ai_usage");
});

describe("link suggestions", () => {
  it("ask GLM without thinking once and keep the first step per loose ingredient", async () => {
    answer = async () =>
      toolCall([
        { step: 1, ingredients: ["i1"] },
        { step: 2, ingredients: ["i2", "i3", "i4"] },
        { step: 3, ingredients: ["i2", "i3", "i4"] },
      ]);

    const response = await call("POST", "/api/edit/links/suggest", recipe);
    expect(response.status).toBe(200);
    const result = (await response.json()) as {
      links: { step: number; ingredient: number }[];
      usage: { used: number };
    };

    // ui and feta are not loose; rozemarijn and tijm only get step 2, the first one named.
    expect(result.links).toEqual([
      { step: 1, ingredient: 1 },
      { step: 1, ingredient: 2 },
    ]);
    expect(result.usage.used).toBe(8);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.model).toBe("@cf/zai-org/glm-4.7-flash");
    expect(runs[0]?.input).toMatchObject({
      chat_template_kwargs: { enable_thinking: false },
      tool_choice: { type: "function", function: { name: "link_steps" } },
    });
    expect(JSON.stringify(runs[0]?.input)).toContain("i2: rozemarijn");
  });

  it("drop ids and steps that are not there", async () => {
    answer = async () =>
      toolCall([
        { step: 7, ingredients: ["i2"] },
        { step: 2, ingredients: ["i9", "bloem", "i3"] },
      ]);

    const result = (await (await call("POST", "/api/edit/links/suggest", recipe)).json()) as {
      links: unknown[];
    };
    expect(result.links).toEqual([{ step: 1, ingredient: 2 }]);
  });

  it("read tool arguments that come as an object", async () => {
    answer = async () => ({
      tool_calls: [
        { name: "link_steps", arguments: { steps: [{ step: 2, ingredients: ["i2"] }] } },
      ],
    });

    const result = (await (await call("POST", "/api/edit/links/suggest", recipe)).json()) as {
      links: unknown[];
    };
    expect(result.links).toEqual([{ step: 1, ingredient: 1 }]);
  });

  it("ask nothing when no ingredient is loose", async () => {
    const result = (await (
      await call("POST", "/api/edit/links/suggest", { ...recipe, loose: [] })
    ).json()) as { links: unknown[] };

    expect(result.links).toEqual([]);
    expect(runs).toHaveLength(0);
  });

  it("stop with a clear message when the model takes too long", async () => {
    setSuggestTimeout(20);
    answer = () => new Promise(() => {});

    const response = await call("POST", "/api/edit/links/suggest", recipe);
    expect(response.status).toBe(504);
    expect(((await response.json()) as { error: string }).error).toContain("duurt te lang");
  });

  it("explain a failing model, and count no neurons", async () => {
    answer = async () => {
      throw new Error("boom");
    };

    const response = await call("POST", "/api/edit/links/suggest", recipe);
    expect(response.status).toBe(502);
    const usage = await env.DB.prepare("SELECT neurons FROM ai_usage").first<{ neurons: number }>();
    expect(usage).toBeNull();
  });

  it("refuse when the day's AI budget is spent", async () => {
    await env.DB.prepare("INSERT INTO ai_usage (day, neurons) VALUES (?, 10000)")
      .bind(new Date().toISOString().slice(0, 10))
      .run();

    expect((await call("POST", "/api/edit/links/suggest", recipe)).status).toBe(429);
    expect(runs).toHaveLength(0);
  });

  it("are for editors only", async () => {
    expect((await call("POST", "/api/edit/links/suggest", recipe, false)).status).toBe(401);
  });

  it("refuse a loose index outside the ingredients", async () => {
    expect((await call("POST", "/api/edit/links/suggest", { ...recipe, loose: [4] })).status).toBe(
      400,
    );
  });
});
