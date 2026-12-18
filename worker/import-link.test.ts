import { env } from "cloudflare:workers";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ImportedRecipe } from "../shared/types.ts";
import { app } from "./app.ts";
import { hashInviteCode } from "./auth/invite-code.ts";
import { setImportFetcher } from "./import-link.ts";

const base = "http://localhost:5173";
let cookie = "";
let runs: { model: string; input: { messages: { content: string }[] } }[] = [];
let answer: (input: { messages: { content: string }[] }) => Promise<unknown>;
let pages: Record<string, () => Response> = {};
let fetched: string[] = [];

const fakeAi = {
  run: async (model: string, input: { messages: { content: string }[] }) => {
    runs.push({ model, input });
    return answer(input);
  },
} as unknown as Ai;

function call(path: string, body?: unknown, headers: Record<string, string> = {}) {
  return app.fetch(
    new Request(`${base}${path}`, {
      method: "POST",
      headers: { origin: base, "content-type": "application/json", cookie, ...headers },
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

const importLink = (url: string) => call("/api/edit/import/link", { url });

// A made-up recipe in English, as a site would mark it up.
const recipePage = (recipe: Record<string, unknown> = {}) =>
  `<html><head><script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", name: "Example" },
      {
        "@type": "Recipe",
        name: "Test bean stew",
        image: "https://example.test/stew.jpg",
        recipeYield: "4 servings",
        recipeIngredient: [
          "400 g test beans",
          "2 tbsp test oil",
          "1 onion, finely chopped",
          "salt",
        ],
        recipeInstructions: [
          { "@type": "HowToStep", text: "Heat the oil and soften the onion for 5 minutes." },
          { "@type": "HowToStep", text: "Add the beans, season and simmer for 20 minutes." },
        ],
        ...recipe,
      },
    ],
  })}</script></head><body><img src="https://example.test/stew.jpg"></body></html>`;

const html = (body: string, status = 200) =>
  new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });

/** The model's answer as Workers AI returns a forced tool call. */
const dutch = (args: unknown, neurons = 40) => ({
  choices: [
    {
      message: {
        tool_calls: [
          { type: "function", function: { name: "dutch_recipe", arguments: JSON.stringify(args) } },
        ],
      },
    },
  ],
  usage: { neurons },
});

const goodAnswer = {
  title: "Bonenstoof",
  ingredients: [
    { id: "i1", name: "bonen", note: null },
    { id: "i2", name: "olie", note: null },
    { id: "i3", name: "ui", note: "fijngesneden" },
    { id: "i4", name: "zout", note: null },
  ],
  steps: [
    "Verhit de olie en fruit de ui 5 minuten.",
    "Voeg de bonen toe, breng op smaak en laat 20 minuten zachtjes koken.",
  ],
};

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashInviteCode("import-tests-1"), "editor@example.test", "2999-01-01T00:00:00.000Z")
    .run();
  const response = await call("/api/auth/invite/redeem", { code: "import-tests-1" });
  cookie =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
  setImportFetcher(async (url) => {
    fetched.push(url);
    const page = pages[url];
    if (!page) throw new Error(`unexpected fetch ${url}`);
    return page();
  });
});

afterAll(() => {
  setImportFetcher(null);
});

beforeEach(async () => {
  runs = [];
  fetched = [];
  pages = { "https://recepten.example.test/stoof": () => html(recipePage()) };
  answer = async () => dutch(goodAnswer);
  await env.DB.exec("DELETE FROM ai_usage");
});

describe("importing a recipe from a link", () => {
  it("proposes the recipe in Dutch with the amounts and units from the page", async () => {
    const response = await importLink("https://recepten.example.test/stoof");
    expect(response.status).toBe(200);
    const imported = (await response.json()) as ImportedRecipe;

    expect(imported).toEqual({
      title: "Bonenstoof",
      servings: { min: 4, max: null },
      servingsUnclear: false,
      ingredients: [
        { amount: { min: 400, max: null }, unit: "g", name: "bonen", note: null, check: null },
        { amount: { min: 2, max: null }, unit: "el", name: "olie", note: null, check: null },
        {
          amount: { min: 1, max: null },
          unit: null,
          name: "ui",
          note: "fijngesneden",
          check: "1 onion, finely chopped",
        },
        { amount: null, unit: null, name: "zout", note: null, check: null },
      ],
      steps: goodAnswer.steps,
      sourceUrl: "https://recepten.example.test/stoof",
    });
    expect(fetched).toEqual(["https://recepten.example.test/stoof"]);
  });

  it("sends the model the texts but never the amounts or units", async () => {
    await importLink("https://recepten.example.test/stoof");
    expect(runs).toHaveLength(1);
    expect(runs[0]?.model).toBe("@cf/zai-org/glm-4.7-flash");
    const prompt = runs[0]?.input.messages.map((message) => message.content).join("\n") ?? "";
    expect(prompt).toContain("i1: test beans");
    expect(prompt).toContain("i3: onion (finely chopped)");
    expect(prompt).toContain("Heat the oil");
    expect(prompt).not.toMatch(/400|tbsp|stew\.jpg/);
  });

  it("keeps the amounts even when the model answers with other ones", async () => {
    answer = async () =>
      dutch({
        ...goodAnswer,
        ingredients: goodAnswer.ingredients.map((row) => ({ ...row, amount: 999, unit: "kg" })),
      });
    const imported = (await (
      await importLink("https://recepten.example.test/stoof")
    ).json()) as ImportedRecipe;
    expect(imported.ingredients[0]).toEqual({
      amount: { min: 400, max: null },
      unit: "g",
      name: "bonen",
      note: null,
      check: null,
    });
  });

  it("keeps a unit the book does not know and the whole amount, outside the model, marked to check", async () => {
    pages["https://recepten.example.test/stoof"] = () =>
      html(
        recipePage({
          recipeIngredient: [
            "2 cups test flour",
            "1 ½ tbsp test oil",
            "1 can test tomatoes",
            "8 oz test cheese",
            "1 1/2 lb test beef",
          ],
        }),
      );
    answer = async () =>
      dutch({
        ...goodAnswer,
        ingredients: ["bloem", "olie", "tomaten", "kaas", "rundvlees"].map((name, index) => ({
          id: `i${index + 1}`,
          name,
          note: null,
        })),
      });
    const imported = (await (
      await importLink("https://recepten.example.test/stoof")
    ).json()) as ImportedRecipe;

    expect(imported.ingredients).toEqual([
      {
        amount: { min: 2, max: null },
        unit: "cups",
        name: "bloem",
        note: null,
        check: "2 cups test flour",
      },
      { amount: { min: 1.5, max: null }, unit: "el", name: "olie", note: null, check: null },
      {
        amount: { min: 1, max: null },
        unit: "can",
        name: "tomaten",
        note: null,
        check: "1 can test tomatoes",
      },
      {
        amount: { min: 8, max: null },
        unit: "oz",
        name: "kaas",
        note: null,
        check: "8 oz test cheese",
      },
      {
        amount: { min: 1.5, max: null },
        unit: "lb",
        name: "rundvlees",
        note: null,
        check: "1 1/2 lb test beef",
      },
    ]);
    const prompt = runs[0]?.input.messages.map((message) => message.content).join("\n") ?? "";
    expect(prompt).toContain("i1: test flour");
    expect(prompt).toContain("i2: test oil");
    expect(prompt).toContain("i3: test tomatoes");
    expect(prompt).not.toMatch(/cups|tbsp|\bcan\b|\boz\b|\blb\b|½|1\/2/);
  });

  it("marks a line whose amount the parser cannot fully read, and keeps it visible", async () => {
    pages["https://recepten.example.test/stoof"] = () =>
      html(recipePage({ recipeIngredient: ["2 x 400 g test beans", "4-2 test eggs"] }));
    answer = async () =>
      dutch({
        ...goodAnswer,
        ingredients: [
          { id: "i1", name: "bonen", note: null },
          { id: "i2", name: "eieren", note: null },
        ],
      });
    const imported = (await (
      await importLink("https://recepten.example.test/stoof")
    ).json()) as ImportedRecipe;
    expect(imported.ingredients.map((row) => row.check)).toEqual([
      "2 x 400 g test beans",
      "4-2 test eggs",
    ]);
    const prompt = runs[0]?.input.messages.map((message) => message.content).join("\n") ?? "";
    expect(prompt).toContain("i1: test beans\n");
    expect(prompt).toContain("i2: test eggs\n");
  });

  it("reads more spellings of units and marks every amount without a unit", async () => {
    pages["https://recepten.example.test/stoof"] = () =>
      html(
        recipePage({
          recipeIngredient: [
            "1 litre test stock",
            "250 millilitres test cream",
            "1 kilogram test potatoes",
            "8 fl oz test milk",
            "2 stalks test celery",
            "1 knob test butter",
            "3 test eggs",
          ],
        }),
      );
    answer = async () =>
      dutch({
        ...goodAnswer,
        ingredients: ["bouillon", "room", "aardappelen", "melk", "selderij", "boter", "eieren"].map(
          (name, index) => ({ id: `i${index + 1}`, name, note: null }),
        ),
      });
    const imported = (await (
      await importLink("https://recepten.example.test/stoof")
    ).json()) as ImportedRecipe;
    expect(
      imported.ingredients.map((row) => [row.amount?.min, row.unit, row.name, row.check]),
    ).toEqual([
      [1, "l", "bouillon", null],
      [250, "ml", "room", null],
      [1, "kg", "aardappelen", null],
      [8, "fl oz", "melk", "8 fl oz test milk"],
      [2, "stalks", "selderij", "2 stalks test celery"],
      [1, "knob", "boter", "1 knob test butter"],
      [3, null, "eieren", "3 test eggs"],
    ]);
    const prompt = runs[0]?.input.messages.map((message) => message.content).join("\n") ?? "";
    expect(prompt).toContain("i4: test milk\n");
    expect(prompt).not.toMatch(/litre|fl oz|stalks|knob|\b8\b|250/);
  });

  it("leaves unclear servings empty and marks them", async () => {
    pages["https://recepten.example.test/stoof"] = () =>
      html(recipePage({ recipeYield: "1 large pot" }));
    const imported = (await (
      await importLink("https://recepten.example.test/stoof")
    ).json()) as ImportedRecipe;
    expect(imported).toMatchObject({ servings: null, servingsUnclear: true });
  });

  it("counts the model's use in the shared AI budget", async () => {
    await importLink("https://recepten.example.test/stoof");
    const row = await env.DB.prepare("SELECT neurons FROM ai_usage").first<{ neurons: number }>();
    expect(row?.neurons).toBe(40);
  });

  it("gives no half recipe when the model's answer does not fit", async () => {
    for (const bad of [
      { ...goodAnswer, ingredients: goodAnswer.ingredients.slice(1) },
      {
        ...goodAnswer,
        ingredients: [...goodAnswer.ingredients, { id: "i9", name: "x", note: null }],
      },
      { ...goodAnswer, steps: [] },
      { ...goodAnswer, title: "" },
      "geen json",
    ]) {
      answer = async () => dutch(bad);
      const response = await importLink("https://recepten.example.test/stoof");
      expect(response.status).toBe(502);
      expect(((await response.json()) as { error: string }).error).toBe(
        "Het omzetten naar een recept lukte niet. Probeer het opnieuw.",
      );
    }
  });

  it("stops before the model when the day's AI budget is gone", async () => {
    await env.DB.prepare("INSERT INTO ai_usage (day, neurons) VALUES (?, 10000)")
      .bind(new Date().toISOString().slice(0, 10))
      .run();
    const response = await importLink("https://recepten.example.test/stoof");
    expect(response.status).toBe(429);
    expect(runs).toHaveLength(0);
  });

  it("says when the page holds no recipe, without asking the model", async () => {
    pages["https://recepten.example.test/stoof"] = () => html("<h1>Over ons</h1>");
    const response = await importLink("https://recepten.example.test/stoof");
    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: string }).error).toBe(
      "Op deze pagina vond ik geen recept.",
    );
    expect(runs).toHaveLength(0);
  });

  it("says when a site does not let itself be read", async () => {
    pages["https://recepten.example.test/stoof"] = () => html("nee", 403);
    const response = await importLink("https://recepten.example.test/stoof");
    expect(response.status).toBe(502);
    expect(((await response.json()) as { error: string }).error).toContain(
      "laat zich niet uitlezen",
    );
  });

  it("refuses a link that is not a public https page, without fetching it", async () => {
    for (const url of [
      "http://recepten.example.test/stoof",
      "https://127.0.0.1/",
      "https://localhost/x",
    ]) {
      expect((await importLink(url)).status).toBe(400);
    }
    expect((await call("/api/edit/import/link", { url: 42 })).status).toBe(400);
    expect((await call("/api/edit/import/link", { url: "https://a.test/", extra: 1 })).status).toBe(
      400,
    );
    expect(fetched).toEqual([]);
  });

  it("is only for editors, from this origin", async () => {
    expect(
      (
        await call(
          "/api/edit/import/link",
          { url: "https://recepten.example.test/stoof" },
          { cookie: "" },
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await call(
          "/api/edit/import/link",
          { url: "https://recepten.example.test/stoof" },
          { origin: "https://evil.example.test" },
        )
      ).status,
    ).toBe(403);
    expect(fetched).toEqual([]);
  });
});
