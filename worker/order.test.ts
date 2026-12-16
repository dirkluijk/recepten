import { env, exports } from "cloudflare:workers";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import type { RecipeBody } from "../shared/schema.ts";
import type { Recipe } from "../shared/types.ts";
import { hashInviteCode } from "./auth/invite-code.ts";
import { insertRecipe } from "./db/recipes.ts";

const base = "http://localhost:5173";
let cookie = "";

function call(method: string, path: string, body?: unknown, withCookie = true) {
  return exports.default.fetch(`${base}${path}`, {
    method,
    headers: {
      origin: base,
      "content-type": "application/json",
      ...(withCookie ? { cookie } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const list = async () => (await (await call("GET", "/api/recipes")).json()) as Recipe[];

/** The slugs of one chapter in the order the API gives them. */
const chapter = async (slug: string) =>
  (await list()).filter((recipe) => recipe.chapter === slug).map((recipe) => recipe.slug);

const ids = async (slugs: string[]) => {
  const all = await list();
  return slugs.map((slug) => all.find((recipe) => recipe.slug === slug)?.id);
};

const draft: RecipeBody = {
  title: "Mangolassi",
  chapter: "dranken",
  countryCode: null,
  servings: null,
  labels: [],
  ingredientGroups: [
    { name: null, ingredients: [{ amount: null, unit: null, name: "mango", note: null }] },
  ],
  steps: ["Blend alles."],
  stepLinks: [],
  note: null,
};

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashInviteCode("order-tests-1"), "editor@example.test", "2999-01-01T00:00:00.000Z")
    .run();
  const response = await call("POST", "/api/auth/invite/redeem", { code: "order-tests-1" }, false);
  cookie =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
});

beforeEach(async () => {
  await env.DB.exec("DELETE FROM recipe_versions");
  await env.DB.exec("DELETE FROM recipes");
  for (const recipe of fixtureRecipes) {
    await insertRecipe(env.DB, recipe);
  }
});

describe("recipe order within a chapter", () => {
  it("starts in the book's order and gives each recipe its position", async () => {
    expect(await chapter("hoofdgerechten")).toEqual([
      "tomatenpasta-met-basilicum",
      "kip-uit-de-oven",
      "linzencurry",
    ]);
    const positions = (await list())
      .filter((recipe) => recipe.chapter === "hoofdgerechten")
      .map((recipe) => recipe.position);
    expect(positions).toEqual([1, 2, 3]);
  });

  it("is set for one chapter by an editor and kept", async () => {
    const order = await ids(["linzencurry", "tomatenpasta-met-basilicum", "kip-uit-de-oven"]);
    const response = await call("PUT", "/api/edit/chapters/hoofdgerechten/order", {
      recipes: order,
    });
    expect(response.status).toBe(204);

    expect(await chapter("hoofdgerechten")).toEqual([
      "linzencurry",
      "tomatenpasta-met-basilicum",
      "kip-uit-de-oven",
    ]);
    // The number stays the book's page code.
    expect((await list()).find((recipe) => recipe.slug === "linzencurry")?.number).toBe(3);
  });

  it("puts a new recipe, and one that moves to another chapter, last", async () => {
    await call("PUT", "/api/edit/chapters/dranken/order", {
      recipes: await ids(["winterpunch", "gemberlimonade"]),
    });
    await call("POST", "/api/edit/recipes", draft);
    expect(await chapter("dranken")).toEqual(["winterpunch", "gemberlimonade", "mangolassi"]);

    const moved = fixtureRecipes.find((recipe) => recipe.slug === "pompoensoep");
    const { slug: _, number: __, photoKey: ___, ...body } = moved as (typeof fixtureRecipes)[0];
    await call("PUT", "/api/edit/recipes/pompoensoep", {
      ...body,
      stepLinks: [],
      chapter: "dranken",
    });
    expect(await chapter("dranken")).toEqual([
      "winterpunch",
      "gemberlimonade",
      "mangolassi",
      "pompoensoep",
    ]);
  });

  it("keeps its place when a recipe is saved in the same chapter", async () => {
    await call("PUT", "/api/edit/chapters/dranken/order", {
      recipes: await ids(["winterpunch", "gemberlimonade"]),
    });
    const limonade = fixtureRecipes.find((recipe) => recipe.slug === "gemberlimonade");
    const { slug: _, number: __, photoKey: ___, ...body } = limonade as (typeof fixtureRecipes)[0];
    await call("PUT", "/api/edit/recipes/gemberlimonade", {
      ...body,
      stepLinks: [],
      title: "Gember",
    });

    expect(await chapter("dranken")).toEqual(["winterpunch", "gemberlimonade"]);
  });

  it.each([
    ["a recipe missing", async () => ids(["gemberlimonade"])],
    [
      "a recipe of another chapter",
      async () => ids(["gemberlimonade", "winterpunch", "linzencurry"]),
    ],
    ["a recipe twice", async () => ids(["gemberlimonade", "winterpunch", "winterpunch"])],
  ])("refuses an order with %s", async (_, order) => {
    const response = await call("PUT", "/api/edit/chapters/dranken/order", {
      recipes: await order(),
    });

    expect(response.status).toBe(400);
    expect(await chapter("dranken")).toEqual(["gemberlimonade", "winterpunch"]);
  });

  it("answers 404 for a chapter that does not exist", async () => {
    expect((await call("PUT", "/api/edit/chapters/nergens/order", { recipes: [] })).status).toBe(
      404,
    );
  });

  it("is for editors only", async () => {
    const order = await ids(["winterpunch", "gemberlimonade"]);
    expect(
      (await call("PUT", "/api/edit/chapters/dranken/order", { recipes: order }, false)).status,
    ).toBe(401);
  });
});
