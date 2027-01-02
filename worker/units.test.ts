import { env, exports } from "cloudflare:workers";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import type { RecipeBody } from "../shared/schema.ts";
import type { Recipe, Unit } from "../shared/types.ts";
import { hashInviteCode } from "./auth/invite-code.ts";
import { insertRecipe } from "./db/recipes.ts";

const base = "http://localhost:5173";
let cookie = "";

function call(method: string, path: string, body?: unknown) {
  return exports.default.fetch(`${base}${path}`, {
    method,
    headers: { origin: base, "content-type": "application/json", cookie },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const units = async () => (await (await call("GET", "/api/units")).json()) as Unit[];
const unit = async (name: string) => (await units()).find((u) => u.name === name);
const recipe = async (slug: string) =>
  (await (await call("GET", `/api/recipes/${slug}`)).json()) as Recipe;

const draft = (unit: string | null): RecipeBody => ({
  stepLinks: [],
  title: "Knoflookbrood",
  chapter: "hoofdgerechten",
  countryCode: null,
  servings: { min: 2, max: null },
  labels: [],
  ingredientGroups: [
    {
      name: null,
      ingredients: [{ amount: { min: 2, max: null }, unit, name: "knoflook", note: null }],
    },
  ],
  steps: ["Bak het brood."],
  note: null,
});

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashInviteCode("unit-tests-1"), "editor@example.test", "2999-01-01T00:00:00.000Z")
    .run();
  const response = await exports.default.fetch(`${base}/api/auth/invite/redeem`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ code: "unit-tests-1" }),
  });
  cookie =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
});

beforeEach(async () => {
  await env.DB.exec("DELETE FROM recipes");
  await env.DB.exec("UPDATE units SET name = 'teen', plural = 'tenen' WHERE id = 7");
  await env.DB.exec("DELETE FROM units WHERE id > 26");
  for (const fixture of fixtureRecipes) {
    await insertRecipe(env.DB, fixture);
  }
});

describe("units", () => {
  it("are public, seeded in singular with plural, kind and usage", async () => {
    const list = await units();

    expect(list.slice(0, 7).map((u) => u.name)).toEqual([
      "g",
      "el",
      "tl",
      "ml",
      "stuk",
      "bol",
      "teen",
    ]);
    expect(list.map((u) => u.name)).toEqual(expect.arrayContaining(["stronk", "hand", "blad"]));
    expect(await unit("teen")).toMatchObject({ plural: "tenen", kind: "stuk", usage: 2 });
    expect(await unit("g")).toMatchObject({ kind: "gewicht" });
    expect((await unit("g"))?.usage).toBeGreaterThan(5);
  });

  it("are the only units a recipe can use", async () => {
    const unknown = await call("POST", "/api/edit/recipes", draft("bollen"));
    expect(unknown.status).toBe(400);
    expect(((await unknown.json()) as { error: string }).error).toContain("bollen");

    expect((await call("POST", "/api/edit/recipes", draft("teen"))).status).toBe(201);
    expect((await call("POST", "/api/edit/recipes", draft(null))).status).toBe(201);
  });

  it("can be added and need a unique name", async () => {
    const created = await call("POST", "/api/edit/units", {
      name: "kopje",
      plural: "kopjes",
      kind: "volume",
    });
    expect(created.status).toBe(201);
    const added = await unit("kopje");
    expect(added).toMatchObject({ plural: "kopjes", kind: "volume", usage: 0 });
    expect(added?.position).toBe(Math.max(...(await units()).map((u) => u.position)));

    const again = await call("POST", "/api/edit/units", {
      name: "kopje",
      plural: "kopjes",
      kind: null,
    });
    expect(again.status).toBe(409);
  });

  it("rename in every recipe that uses them", async () => {
    const teen = await unit("teen");

    const response = await call("PUT", `/api/edit/units/${teen?.id}`, {
      name: "teentje",
      plural: "teentjes",
      kind: "stuk",
    });

    expect(response.status).toBe(200);
    const ingredients = (await recipe("tomatenpasta-met-basilicum")).ingredientGroups.flatMap(
      (g) => g.ingredients,
    );
    expect(ingredients.find((i) => i.name === "knoflook")?.unit).toBe("teentje");
    expect(await unit("teen")).toBeUndefined();
  });

  it("are reordered", async () => {
    const before = await units();
    const ids = before.map((u) => u.id).reverse();

    expect((await call("PUT", "/api/edit/units/order", { ids })).status).toBe(200);

    expect((await units()).map((u) => u.id)).toEqual(ids);
    await call("PUT", "/api/edit/units/order", { ids: before.map((u) => u.id) });
  });

  it("can only be deleted when no recipe uses them", async () => {
    const used = await call("DELETE", `/api/edit/units/${(await unit("teen"))?.id}`);
    expect(used.status).toBe(409);
    expect(((await used.json()) as { error: string }).error).toContain("2 recepten");

    await call("POST", "/api/edit/units", { name: "emmer", plural: "emmers", kind: null });
    expect((await call("DELETE", `/api/edit/units/${(await unit("emmer"))?.id}`)).status).toBe(204);
    expect(await unit("emmer")).toBeUndefined();
  });

  it("rename on a fixed grocery, and cannot be deleted while one uses them (TASK-115)", async () => {
    await call("POST", "/api/edit/units", { name: "doos", plural: "dozen", kind: "stuk" });
    const created = await call("POST", "/api/menu/shopping/fixed", {
      name: "thee",
      count: 2,
      unit: "doos",
    });
    const { id } = (await created.json()) as { id: number };
    const doos = await unit("doos");

    const used = await call("DELETE", `/api/edit/units/${doos?.id}`);
    expect(used.status).toBe(409);
    expect(((await used.json()) as { error: string }).error).toContain("vaste boodschap");

    await call("PUT", `/api/edit/units/${doos?.id}`, {
      name: "doosje",
      plural: "doosjes",
      kind: "stuk",
    });
    const fixed = (await (await call("GET", "/api/menu/shopping/fixed")).json()) as {
      id: number;
      unit: string | null;
    }[];
    expect(fixed.find((item) => item.id === id)?.unit).toBe("doosje");
    // Mijn's save leaves the unit out: it stays.
    expect(
      (await call("PUT", `/api/menu/shopping/fixed/${id}`, { name: "thee", count: 3 })).status,
    ).toBe(200);

    await call("DELETE", `/api/menu/shopping/fixed/${id}`);
    expect((await call("DELETE", `/api/edit/units/${doos?.id}`)).status).toBe(204);
  });

  it("need an editor", async () => {
    const response = await exports.default.fetch(`${base}/api/edit/units`, {
      method: "POST",
      headers: { origin: base, "content-type": "application/json" },
      body: JSON.stringify({ name: "x", plural: "x", kind: null }),
    });
    expect(response.status).toBe(401);
  });
});
