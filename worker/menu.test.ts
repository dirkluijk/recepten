import { env, exports } from "cloudflare:workers";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import type { MenuDayBody } from "../shared/schema.ts";
import type { MenuWeek } from "../shared/types.ts";
import { hashInviteCode } from "./auth/invite-code.ts";
import { insertRecipe } from "./db/recipes.ts";

const base = "http://localhost:5173";
let cookie = "";

function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  return exports.default.fetch(`${base}${path}`, {
    method,
    headers: { origin: base, "content-type": "application/json", cookie, ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const week = async (id: string) =>
  (await (await call("GET", `/api/menu/weeks/${id}`)).json()) as MenuWeek;

const day: MenuDayBody = {
  away: ["partner@example.test"],
  guests: 1,
  dishes: [
    { recipe: "kip-uit-de-oven", text: "", url: null, source: null },
    {
      recipe: null,
      text: "Makreel rijst spul",
      url: "https://example.test/makreel",
      source: null,
    },
  ],
};

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashInviteCode("menu-tests-1"), "editor@example.test", "2999-01-01T00:00:00.000Z")
    .run();
  const response = await exports.default.fetch(`${base}/api/auth/invite/redeem`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ code: "menu-tests-1" }),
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
  await env.DB.exec("DELETE FROM menu_days");
  await env.DB.exec("DELETE FROM recipes");
  for (const recipe of fixtureRecipes) {
    await insertRecipe(env.DB, recipe);
  }
});

describe("week menu access", () => {
  it("is private: anonymous visitors get 401 for reading and writing", async () => {
    const read = await exports.default.fetch(`${base}/api/menu/weeks/2026-W51`);
    expect(read.status).toBe(401);
    const write = await exports.default.fetch(`${base}/api/menu/days/2026-12-14`, {
      method: "PUT",
      headers: { origin: base, "content-type": "application/json" },
      body: JSON.stringify(day),
    });
    expect(write.status).toBe(401);
  });

  it("refuses writes from another origin", async () => {
    const response = await call("PUT", "/api/menu/days/2026-12-14", day, {
      origin: "https://evil.example.test",
    });
    expect(response.status).toBe(403);
  });

  it("is never stored by shared caches", async () => {
    const response = await call("GET", "/api/menu/weeks/2026-W51");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("stays out of the public recipe responses", async () => {
    // A day far from today, so the recipe's own updatedAt never matches it.
    expect((await call("PUT", "/api/menu/days/2031-03-17", day)).status).toBe(200);
    const recipe = await (
      await exports.default.fetch(`${base}/api/recipes/kip-uit-de-oven`)
    ).text();
    const all = await (await exports.default.fetch(`${base}/api/recipes`)).text();
    for (const body of [recipe, all]) {
      expect(body).not.toContain("2031-03-17");
      expect(body).not.toContain("Makreel");
    }
  });
});

describe("week menu", () => {
  it("lists the seven days of a week with the household", async () => {
    const menu = await week("2026-W51");

    expect(menu.week).toBe("2026-W51");
    expect(menu.days.map((d) => d.date)).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
    expect(menu.days[0]).toEqual({ date: "2026-12-14", away: [], guests: 0, dishes: [] });
    expect(menu.themes).toEqual([
      null,
      { emoji: "🧩", name: "Vergeten of makkelijk" },
      { emoji: "✨", name: "Nieuw recept" },
      { emoji: "🐟", name: "Visdag" },
      null,
      null,
      { emoji: "🍨", name: "Toetjesdag" },
    ]);
    expect(menu.household).toEqual([
      { id: "editor@example.test", name: "Dirk" },
      { id: "partner@example.test", name: "Partner" },
    ]);
  });

  it("saves a day with presence, a recipe and free text with a link", async () => {
    const response = await call("PUT", "/api/menu/days/2026-12-16", day);
    expect(response.status).toBe(200);

    const saved = (await week("2026-W51")).days[2];
    expect(saved).toEqual({
      date: "2026-12-16",
      away: ["partner@example.test"],
      guests: 1,
      dishes: [
        {
          recipe: {
            slug: "kip-uit-de-oven",
            title: "Kip uit de oven",
            photoKey: null,
            servings: { min: 3, max: 4 },
          },
          text: "Kip uit de oven",
          url: null,
          source: null,
          servings: null,
          // Two eaters (one at home, one guest) are fewer than the recipe's 3-4.
          effectiveServings: null,
        },
        {
          recipe: null,
          text: "Makreel rijst spul",
          url: "https://example.test/makreel",
          source: null,
          servings: null,
          effectiveServings: null,
        },
      ],
    });
  });

  it("replaces a day and forgets an empty one", async () => {
    await call("PUT", "/api/menu/days/2026-12-16", day);
    await call("PUT", "/api/menu/days/2026-12-16", { away: [], guests: 0, dishes: [] });

    const row = await env.DB.prepare("SELECT count(*) AS n FROM menu_days").first<{ n: number }>();
    expect(row?.n).toBe(0);
    expect((await week("2026-W51")).days[2]?.dishes).toEqual([]);
  });

  it("keeps the title when the recipe is deleted", async () => {
    await call("PUT", "/api/menu/days/2026-12-16", day);
    await env.DB.exec("DELETE FROM recipes WHERE slug = 'kip-uit-de-oven'");

    const dish = (await week("2026-W51")).days[2]?.dishes[0];
    expect(dish).toEqual({
      recipe: null,
      text: "Kip uit de oven",
      url: null,
      source: null,
      servings: null,
      effectiveServings: null,
    });
  });

  it("explains input it cannot take", async () => {
    const cases: [string, unknown][] = [
      ["/api/menu/days/2026-02-30", day],
      ["/api/menu/days/2026-12-16", { ...day, away: ["someone@else.test"] }],
      [
        "/api/menu/days/2026-12-16",
        { ...day, dishes: [{ recipe: "bestaat-niet", text: "", url: null }] },
      ],
      ["/api/menu/days/2026-12-16", { ...day, dishes: [{ recipe: null, text: "", url: null }] }],
      [
        "/api/menu/days/2026-12-16",
        { ...day, dishes: [{ recipe: null, text: "x", url: "javascript:alert(1)" }] },
      ],
      ["/api/menu/days/2026-12-16", { ...day, guests: 21 }],
    ];
    for (const [path, body] of cases) {
      const response = await call("PUT", path, body);
      expect(response.status, path).toBe(400);
    }
    expect((await call("GET", "/api/menu/weeks/2026-W54")).status).toBe(400);
  });

  it("saves a whole week in one go, or nothing when a day is wrong", async () => {
    const empty: MenuDayBody = { away: [], guests: 0, dishes: [] };
    const days: MenuDayBody[] = [
      day,
      empty,
      empty,
      { ...empty, dishes: [{ recipe: null, text: "Restjes", url: null, source: null }] },
      empty,
      empty,
      empty,
    ];
    const response = await call("PUT", "/api/menu/weeks/2026-W52", { days });
    expect(response.status).toBe(200);
    const saved = await week("2026-W52");
    expect(saved.days[0]?.dishes).toHaveLength(2);
    expect(saved.days[3]?.dishes[0]?.text).toBe("Restjes");

    const wrong: MenuDayBody[] = [...days.slice(0, 6), { ...day, away: ["someone@else.test"] }];
    expect((await call("PUT", "/api/menu/weeks/2026-W52", { days: wrong })).status).toBe(400);
    expect((await week("2026-W52")).days[0]?.dishes).toHaveLength(2);
    expect((await call("PUT", "/api/menu/weeks/2026-W52", { days: days.slice(0, 6) })).status).toBe(
      400,
    );
  });
});

describe("week menu history and recipes", () => {
  const recipeDay = (slug: string): MenuDayBody => ({
    away: [],
    guests: 0,
    dishes: [{ recipe: slug, text: "", url: null, source: null }],
  });

  it("lists earlier weeks newest first, only days with something on them", async () => {
    await call("PUT", "/api/menu/days/2026-11-29", recipeDay("kip-uit-de-oven"));
    await call("PUT", "/api/menu/days/2026-12-01", recipeDay("linzencurry"));
    await call("PUT", "/api/menu/days/2026-12-03", {
      away: ["editor@example.test", "partner@example.test"],
      guests: 0,
      dishes: [],
    });
    await call("PUT", "/api/menu/days/2026-12-14", recipeDay("linzencurry"));
    await call("PUT", "/api/menu/days/2026-09-01", recipeDay("linzencurry"));

    const response = await call("GET", "/api/menu/history?before=2026-12-14&weeks=3");
    const history = (await response.json()) as {
      weeks: { week: string; days: { date: string }[] }[];
      next: string | null;
    };

    expect(history.weeks.map((w) => [w.week, w.days.map((d) => d.date)])).toEqual([
      ["2026-W49", ["2026-12-01", "2026-12-03"]],
      ["2026-W48", ["2026-11-29"]],
    ]);
    expect(history.next).toBe("2026-11-23");
    const last = (await (
      await call("GET", "/api/menu/history?before=2026-11-23&weeks=26")
    ).json()) as { next: string | null; weeks: unknown[] };
    expect(last.weeks).toHaveLength(1);
    expect(last.next).toBeNull();
  });

  it("gives the dates with a dish in a month", async () => {
    await call("PUT", "/api/menu/days/2026-11-29", recipeDay("kip-uit-de-oven"));
    await call("PUT", "/api/menu/days/2026-11-30", {
      away: ["editor@example.test"],
      guests: 0,
      dishes: [],
    });

    expect(await (await call("GET", "/api/menu/months/2026-11")).json()).toEqual(["2026-11-29"]);
  });

  it("tells when a recipe was eaten and when it is planned", async () => {
    await call("PUT", "/api/menu/days/2026-01-05", recipeDay("linzencurry"));
    await call("PUT", "/api/menu/days/2026-11-29", recipeDay("linzencurry"));
    await call("PUT", "/api/menu/days/2025-11-29", recipeDay("linzencurry"));
    await call("PUT", "/api/menu/days/2026-12-20", recipeDay("linzencurry"));

    const info = await (await call("GET", "/api/menu/recipes/linzencurry?today=2026-12-16")).json();
    expect(info).toEqual({
      lastEaten: "2026-11-29",
      timesThisYear: 2,
      nextPlanned: "2026-12-20",
      idea: null,
    });
    const never = await (
      await call("GET", "/api/menu/recipes/pompoensoep?today=2026-12-16")
    ).json();
    expect(never).toEqual({ lastEaten: null, timesThisYear: 0, nextPlanned: null, idea: null });
  });

  it("tells when each recipe was last eaten, for the dish picker", async () => {
    await call("PUT", "/api/menu/days/2026-11-29", recipeDay("linzencurry"));
    await call("PUT", "/api/menu/days/2026-12-01", recipeDay("kip-uit-de-oven"));
    await call("PUT", "/api/menu/days/2026-12-20", recipeDay("linzencurry"));

    const eaten = await (await call("GET", "/api/menu/eaten?today=2026-12-16")).json();
    expect(eaten).toEqual({ linzencurry: "2026-11-29", "kip-uit-de-oven": "2026-12-01" });
    expect((await call("GET", "/api/menu/eaten?today=gisteren")).status).toBe(400);
  });

  it("puts a recipe on a day after what is already there", async () => {
    await call("PUT", "/api/menu/days/2026-12-16", day);

    const response = await call("POST", "/api/menu/days/2026-12-16/recipes", {
      recipe: "linzencurry",
    });
    expect(response.status).toBe(201);
    await call("POST", "/api/menu/days/2026-12-17/recipes", { recipe: "linzencurry" });

    const menu = await week("2026-W51");
    expect(menu.days[2]?.dishes.map((d) => d.text)).toEqual([
      "Kip uit de oven",
      "Makreel rijst spul",
      "Linzencurry",
    ]);
    expect(menu.days[2]?.guests).toBe(1);
    expect(menu.days[3]?.dishes.map((d) => d.text)).toEqual(["Linzencurry"]);
  });

  it("keeps all of this private", async () => {
    for (const path of [
      "/api/menu/history?before=2026-12-14",
      "/api/menu/months/2026-11",
      "/api/menu/recipes/linzencurry?today=2026-12-16",
      "/api/menu/eaten?today=2026-12-16",
    ]) {
      expect((await exports.default.fetch(`${base}${path}`)).status, path).toBe(401);
    }
  });

  it("manages the day themes", async () => {
    expect(
      (await call("PUT", "/api/menu/themes/5", { emoji: "🍕", name: "Pizzadag" })).status,
    ).toBe(200);
    expect((await call("PUT", "/api/menu/themes/2", { emoji: null, name: "" })).status).toBe(200);
    expect(
      (await call("PUT", "/api/menu/themes/4", { emoji: null, name: "Vis of vega" })).status,
    ).toBe(200);
    const themes = (await (await call("GET", "/api/menu/themes")).json()) as unknown[];
    expect(themes[4]).toEqual({ emoji: "🍕", name: "Pizzadag" });
    expect(themes[3]).toEqual({ emoji: null, name: "Vis of vega" });
    expect(themes[1]).toBeNull();

    expect((await call("PUT", "/api/menu/themes/5", { emoji: "🍕🍕", name: "Pizza" })).status).toBe(
      400,
    );
    expect((await call("PUT", "/api/menu/themes/8", { emoji: null, name: "X" })).status).toBe(404);
    expect((await exports.default.fetch(`${base}/api/menu/themes`)).status).toBe(401);

    await call("PUT", "/api/menu/themes/2", { emoji: "🧩", name: "Vergeten of makkelijk" });
    await call("PUT", "/api/menu/themes/5", { emoji: null, name: "" });
  });
});
