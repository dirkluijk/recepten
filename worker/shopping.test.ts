import { env, exports } from "cloudflare:workers";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import type { MenuDayBody } from "../shared/schema.ts";
import { shoppingCategories } from "../shared/schema.ts";
import type { FreezerItem, ShoppingLine, ShoppingList, StockName } from "../shared/types.ts";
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

const week = "2027-W02";
const monday = "2027-01-11";
const tuesday = "2027-01-12";

const list = async (id = week) =>
  (await (await call("GET", `/api/menu/shopping/${id}`)).json()) as ShoppingList;

const line = (shopping: ShoppingList, name: string): ShoppingLine | undefined =>
  shopping.lines.find((candidate) => candidate.name === name);

const plan = (date: string, dishes: MenuDayBody["dishes"]) =>
  call("PUT", `/api/menu/days/${date}`, { away: [], guests: 0, dishes });

const recipeDish = (recipe: string): MenuDayBody["dishes"][number] => ({
  recipe,
  text: "",
  url: null,
  source: null,
});

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(
      await hashInviteCode("shopping-tests-1"),
      "editor@example.test",
      "2999-01-01T00:00:00.000Z",
    )
    .run();
  const response = await exports.default.fetch(`${base}/api/auth/invite/redeem`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ code: "shopping-tests-1" }),
  });
  cookie =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
});

// The starting mapping of migration 0029, put back before each test.
let categories: { key: string; category: string }[] = [];

beforeEach(async () => {
  if (categories.length === 0) {
    categories = (
      await env.DB.prepare("SELECT key, category FROM shopping_categories").all<{
        key: string;
        category: string;
      }>()
    ).results;
  }
  await env.DB.batch([
    env.DB.prepare("DELETE FROM shopping_categories"),
    env.DB.prepare(
      `INSERT INTO shopping_categories (key, category)
       SELECT j.value ->> 'key', j.value ->> 'category' FROM json_each(?) j`,
    ).bind(JSON.stringify(categories)),
  ]);
  await env.DB.exec("DELETE FROM menu_days");
  await env.DB.exec("DELETE FROM shopping_marks");
  await env.DB.exec("DELETE FROM freezer_items");
  await env.DB.exec("DELETE FROM recipes");
  for (const recipe of fixtureRecipes) {
    await insertRecipe(env.DB, recipe);
  }
});

describe("shopping list access", () => {
  it("is private: anonymous visitors get 401 for every part", async () => {
    const anonymous = (method: string, path: string, body?: unknown) =>
      exports.default.fetch(`${base}${path}`, {
        method,
        headers: { origin: base, "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    expect((await anonymous("GET", `/api/menu/shopping/${week}`)).status).toBe(401);
    expect(
      (await anonymous("PUT", `/api/menu/shopping/${week}/marks`, { key: "x", removed: true }))
        .status,
    ).toBe(401);
    expect(
      (await anonymous("PUT", "/api/menu/shopping/pantry", { name: "zout", pantry: false })).status,
    ).toBe(401);
    expect((await anonymous("GET", "/api/menu/shopping/fixed")).status).toBe(401);
    expect((await anonymous("GET", "/api/menu/shopping/pantry")).status).toBe(401);
    expect(
      (await anonymous("POST", "/api/menu/shopping/fixed", { name: "brood", count: null })).status,
    ).toBe(401);
  });

  it("is never cached and refuses an unknown week", async () => {
    const response = await call("GET", `/api/menu/shopping/${week}`);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect((await call("GET", "/api/menu/shopping/2027-W60")).status).toBe(400);
  });
});

describe("the shopping list of a week", () => {
  it("sums the ingredients of the planned recipes per name and unit, with their recipes", async () => {
    await plan(monday, [recipeDish("kip-uit-de-oven")]);
    await plan(tuesday, [recipeDish("linzencurry"), recipeDish("kruidenyoghurtsaus")]);

    const shopping = await list();

    expect(line(shopping, "yoghurt")).toEqual({
      key: "n:yoghurt|el",
      name: "yoghurt",
      amount: { min: 4, max: null },
      unit: "el",
      recipes: [
        { slug: "kip-uit-de-oven", title: "Kip uit de oven" },
        { slug: "linzencurry", title: "Linzencurry" },
      ],
      links: [],
      needs: [],
      weekCount: null,
      fixedCount: null,
      fixed: false,
      pantry: false,
      never: false,
      removed: false,
      category: "dairy",
      product: null,
      inCart: false,
      cart: null,
    });
    expect(line(shopping, "currypasta")?.amount).toEqual({ min: 2, max: 3 });
    expect(line(shopping, "krieltjes")?.amount).toEqual({ min: 500, max: 750 });
    expect(line(shopping, "verse munt")).toMatchObject({ amount: null, unit: null });
    const names = shopping.lines.filter((row) => !row.fixed).map((row) => row.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "nl")));
  });

  it("keeps different units apart and sums names that only differ in case or spaces", async () => {
    const twin = {
      ...fixtureRecipes.find((recipe) => recipe.slug === "linzencurry"),
      slug: "linzen-test",
      title: "Linzen test",
      number: null,
      ingredientGroups: [
        {
          name: null,
          ingredients: [
            { amount: { min: 1, max: null }, unit: "dl", name: "Kokosmelk ", note: null },
            { amount: { min: 100, max: null }, unit: "ml", name: "kokosmelk", note: "light" },
          ],
        },
      ],
      stepLinks: [],
    } as (typeof fixtureRecipes)[number];
    await insertRecipe(env.DB, twin);
    await plan(monday, [recipeDish("linzencurry"), recipeDish("linzen-test")]);

    const kokos = (await list()).lines.filter((row) => row.key.startsWith("n:kokosmelk|"));

    expect(kokos.map((row) => [row.unit, row.amount])).toEqual([
      ["dl", { min: 1, max: null }],
      ["ml", { min: 500, max: null }],
    ]);
  });

  it("counts a recipe planned twice twice and leaves out freezer dishes and free text", async () => {
    const freezer = (await (
      await call("POST", "/api/menu/freezer", {
        items: [{ name: "Linzencurry", count: null, unit: null, forWhom: null }],
      })
    ).json()) as FreezerItem[];
    await plan(monday, [
      recipeDish("kip-uit-de-oven"),
      {
        recipe: "linzencurry",
        text: "",
        url: null,
        source: { kind: "freezer", id: freezer[0]?.id ?? 0, amount: null },
      },
      { recipe: null, text: "Pizza halen", url: null, source: null },
    ]);
    await plan(tuesday, [recipeDish("kip-uit-de-oven")]);

    const shopping = await list();

    expect(line(shopping, "kippendijen")?.amount).toEqual({ min: 1200, max: null });
    expect(line(shopping, "kippendijen")?.recipes).toHaveLength(1);
    expect(line(shopping, "rode linzen")).toBeUndefined();
  });

  it("only looks at the days of the chosen week", async () => {
    await plan("2027-01-17", [recipeDish("pompoensoep")]);
    await plan("2027-01-18", [recipeDish("linzencurry")]);

    const shopping = await list();

    expect(line(shopping, "flespompoen")).toBeDefined();
    expect(line(shopping, "rode linzen")).toBeUndefined();
  });
});

describe("a row linked to another recipe", () => {
  const linkSpinach = (mode: "make" | "buy" = "make") =>
    env.DB.prepare(
      `UPDATE ingredients SET recipe_id = (SELECT id FROM recipes WHERE slug = 'kruidenyoghurtsaus'),
         recipe_slug = 'kruidenyoghurtsaus', recipe_mode = ?
       WHERE name = 'spinazie'`,
    )
      .bind(mode)
      .run();
  const link = {
    key: "r:linzencurry:kruidenyoghurtsaus",
    dish: { slug: "linzencurry", title: "Linzencurry" },
    recipe: { slug: "kruidenyoghurtsaus", title: "Kruidenyoghurtsaus" },
  };

  it("brings the linked recipe's ingredients when it is made, one batch, with where they are for", async () => {
    await linkSpinach();
    await plan(monday, [recipeDish("linzencurry"), recipeDish("tomatenpasta-met-basilicum")]);

    const shopping = await list();

    expect(line(shopping, "spinazie")).toBeUndefined();
    expect(line(shopping, "Griekse yoghurt")).toMatchObject({
      amount: { min: 250, max: null },
      unit: "g",
      recipes: [
        {
          slug: "linzencurry",
          title: "Linzencurry",
          via: { slug: "kruidenyoghurtsaus", title: "Kruidenyoghurtsaus" },
        },
      ],
      links: [{ ...link, mode: "make", standard: "make" }],
    });
    // Summed with the pasta's garlic: 2 + 1 cloves.
    expect(line(shopping, "knoflook")).toMatchObject({ amount: { min: 3, max: null } });
    expect(line(shopping, "knoflook")?.recipes).toHaveLength(2);
    expect(line(shopping, "rode linzen")?.links).toEqual([]);
  });

  it("keeps a bought one as one line", async () => {
    await linkSpinach("buy");
    await plan(monday, [recipeDish("linzencurry")]);

    const shopping = await list();

    expect(line(shopping, "Griekse yoghurt")).toBeUndefined();
    expect(line(shopping, "spinazie")).toMatchObject({
      amount: { min: 150, max: null },
      links: [{ ...link, mode: "buy", standard: "buy" }],
    });
  });

  it("switches per week, shared, and back to the recipe's standard", async () => {
    await linkSpinach();
    await plan(monday, [recipeDish("linzencurry")]);
    await plan("2027-01-18", [recipeDish("linzencurry")]);

    const response = await call("PUT", `/api/menu/shopping/${week}/marks`, {
      key: link.key,
      mode: "buy",
    });
    expect(response.status).toBe(200);
    expect(line(await list(), "spinazie")?.links).toEqual([
      { ...link, mode: "buy", standard: "make" },
    ]);
    expect(line(await list(), "Griekse yoghurt")).toBeUndefined();
    expect(line(await list("2027-W03"), "Griekse yoghurt")).toBeDefined();

    await call("PUT", `/api/menu/shopping/${week}/marks`, { key: link.key, mode: null });
    expect(line(await list(), "Griekse yoghurt")).toBeDefined();
    expect(
      (await call("PUT", `/api/menu/shopping/${week}/marks`, { key: "n:x|", mode: "buy" })).status,
    ).toBe(400);
  });

  it("makes a recipe once per dish when two rows link to it, with one switch for both", async () => {
    await env.DB.prepare(
      `UPDATE ingredients SET recipe_id = (SELECT id FROM recipes WHERE slug = 'kruidenyoghurtsaus'),
         recipe_slug = 'kruidenyoghurtsaus', recipe_mode = CASE name WHEN 'yoghurt' THEN 'buy' ELSE 'make' END
       WHERE name IN ('spinazie', 'yoghurt') AND group_id IN (SELECT g.id FROM ingredient_groups g
         JOIN recipes r ON r.id = g.recipe_id WHERE r.slug = 'linzencurry')`,
    ).run();
    await plan(monday, [recipeDish("linzencurry")]);

    // One row makes it, so it is made: one batch, and neither row is a line of its own.
    let shopping = await list();
    expect(line(shopping, "Griekse yoghurt")).toMatchObject({
      amount: { min: 250, max: null },
      links: [{ ...link, mode: "make", standard: "make" }],
    });
    expect(line(shopping, "yoghurt")).toBeUndefined();
    expect(line(shopping, "spinazie")).toBeUndefined();

    await call("PUT", `/api/menu/shopping/${week}/marks`, { key: link.key, mode: "buy" });
    shopping = await list();
    expect(line(shopping, "Griekse yoghurt")).toBeUndefined();
    expect(line(shopping, "spinazie")?.links).toEqual([{ ...link, mode: "buy", standard: "make" }]);
    expect(line(shopping, "yoghurt")?.links).toEqual([{ ...link, mode: "buy", standard: "make" }]);

    // The week's switch belongs to the recipe, not a row: reordering or removing rows keeps it.
    await env.DB.exec(
      "UPDATE ingredients SET position = 100 - position WHERE name IN ('spinazie', 'yoghurt')",
    );
    expect(line(await list(), "spinazie")?.links[0]?.mode).toBe("buy");
    await env.DB.exec("DELETE FROM ingredients WHERE name = 'yoghurt'");
    shopping = await list();
    expect(line(shopping, "spinazie")?.links).toEqual([{ ...link, mode: "buy", standard: "make" }]);
    expect(line(shopping, "Griekse yoghurt")).toBeUndefined();
  });

  it("is not expanded again when the linked recipe is planned itself, and never deeper", async () => {
    await linkSpinach();
    await env.DB.prepare(
      `UPDATE ingredients SET recipe_id = (SELECT id FROM recipes WHERE slug = 'pompoensoep'),
         recipe_slug = 'pompoensoep', recipe_mode = 'make'
       WHERE name = 'knoflook' AND group_id IN (SELECT g.id FROM ingredient_groups g
         JOIN recipes r ON r.id = g.recipe_id WHERE r.slug = 'kruidenyoghurtsaus')`,
    ).run();
    await plan(monday, [recipeDish("linzencurry")]);

    let shopping = await list();
    expect(line(shopping, "knoflook")).toMatchObject({ amount: { min: 1, max: null } });
    expect(line(shopping, "flespompoen")).toBeUndefined();

    await plan(tuesday, [recipeDish("kruidenyoghurtsaus")]);
    shopping = await list();
    expect(line(shopping, "spinazie")).toBeUndefined();
    expect(line(shopping, "Griekse yoghurt")?.amount).toEqual({ min: 250, max: null });
    expect(line(shopping, "Griekse yoghurt")?.recipes).toEqual([
      { slug: "kruidenyoghurtsaus", title: "Kruidenyoghurtsaus" },
    ]);
  });
});

describe("the pantry", () => {
  it("puts pantry ingredients in 'Even checken' instead of on the list", async () => {
    await plan(monday, [recipeDish("tomatenpasta-met-basilicum"), recipeDish("appeltaartje")]);

    const shopping = await list();

    expect(shopping.check.map((row) => row.name)).toEqual(
      expect.arrayContaining(["bloem", "olijfolie", "suiker", "zout", "zout en peper", "kaneel"]),
    );
    expect(shopping.check.every((row) => row.pantry)).toBe(true);
    expect(line(shopping, "bloem")).toBeUndefined();
    expect(line(shopping, "spaghetti")).toBeDefined();
  });

  it("is switched on and off per ingredient name by an editor, for every week", async () => {
    await plan(monday, [recipeDish("tomatenpasta-met-basilicum")]);

    expect(
      (await call("PUT", "/api/menu/shopping/pantry", { name: "Spaghetti", pantry: true })).status,
    ).toBe(200);
    expect((await list()).check.map((row) => row.name)).toContain("spaghetti");
    expect((await list("2027-W03")).lines).not.toContainEqual(
      expect.objectContaining({ name: "spaghetti" }),
    );

    await call("PUT", "/api/menu/shopping/pantry", { name: "olijfolie", pantry: false });
    await call("PUT", "/api/menu/shopping/pantry", { name: "spaghetti", pantry: false });
    const shopping = await list();
    expect(line(shopping, "olijfolie")?.pantry).toBe(false);
    expect(line(shopping, "spaghetti")).toBeDefined();
    await call("PUT", "/api/menu/shopping/pantry", { name: "olijfolie", pantry: true });
  });

  it("lists the pantry names for Mijn with their kind, in alphabetical order", async () => {
    const response = await call("GET", "/api/menu/shopping/pantry");
    const items = (await response.json()) as StockName[];
    const names = items.map((item) => item.name);
    expect(names).toEqual(expect.arrayContaining(["bloem", "rijst", "zout", "couscous"]));
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "nl")));
    expect(items.find((item) => item.name === "rijst")?.category).toBe("pantry");
    await call("PUT", "/api/menu/shopping/pantry", { name: "mosterdzaadjes", state: "pantry" });
    const loose = (await (await call("GET", "/api/menu/shopping/pantry")).json()) as StockName[];
    expect(loose.find((item) => item.name === "mosterdzaadjes")?.category).toBe("other");
    await call("PUT", "/api/menu/shopping/pantry", { name: "mosterdzaadjes", state: "list" });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("matches a pantry name without what is between brackets", async () => {
    await call("PUT", "/api/menu/shopping/pantry", { name: "kippendijen (vers)", pantry: true });
    await plan(monday, [recipeDish("kip-uit-de-oven")]);
    expect((await list()).check.map((row) => row.name)).toContain("kippendijen");
    await call("PUT", "/api/menu/shopping/pantry", { name: "kippendijen", pantry: false });
  });

  it("puts a pantry line on this week's list on request, and back", async () => {
    await plan(monday, [recipeDish("appeltaartje")]);
    const bloem = (await list()).check.find((row) => row.name === "bloem");

    await call("PUT", `/api/menu/shopping/${week}/marks`, { key: bloem?.key, added: true });
    expect(line(await list(), "bloem")).toMatchObject({
      pantry: true,
      amount: { min: 200, max: null },
    });
    expect((await list()).check.map((row) => row.name)).not.toContain("bloem");
    expect((await list("2027-W03")).lines).toEqual(
      expect.not.arrayContaining([expect.objectContaining({ name: "bloem" })]),
    );

    await call("PUT", `/api/menu/shopping/${week}/marks`, { key: bloem?.key, added: false });
    expect(line(await list(), "bloem")).toBeUndefined();
  });
});

describe("the kind of product", () => {
  it("comes with every line, from the starting mapping, and is other for an unknown name", async () => {
    await plan(monday, [
      recipeDish("linzencurry"),
      recipeDish("tomatenpasta-met-basilicum"),
      recipeDish("appeltaartje"),
    ]);

    const shopping = await list();
    const category = (name: string) =>
      [...shopping.lines, ...shopping.check].find((row) => row.name === name)?.category;

    expect(category("spinazie")).toBe("produce");
    expect(category("tomaten")).toBe("produce");
    expect(category("kokosmelk")).toBe("pantry");
    expect(category("spaghetti")).toBe("pantry");
    expect(category("eieren")).toBe("dairy");
    expect(category("currypasta")).toBe("pantry");
    expect(category("olijfolie")).toBe("pantry");
    expect(category("haverdrink")).toBe("dairy");
    expect(category("water")).toBe("other");
    expect(shopping.lines.every((row) => shoppingCategories.includes(row.category))).toBe(true);
  });

  it("is changed per name by an editor, for every line and week with that name", async () => {
    await insertRecipe(env.DB, {
      ...(fixtureRecipes.find(
        (recipe) => recipe.slug === "linzencurry",
      ) as (typeof fixtureRecipes)[number]),
      slug: "spinazie-test",
      title: "Spinazie test",
      number: null,
      ingredientGroups: [
        {
          name: null,
          ingredients: [
            {
              amount: { min: 1, max: null },
              unit: "zak",
              name: "Spinazie (diepvries)",
              note: null,
            },
          ],
        },
      ],
      stepLinks: [],
    });
    await plan(monday, [recipeDish("linzencurry"), recipeDish("spinazie-test")]);

    const response = await call("PUT", "/api/menu/shopping/categories", {
      name: "spinazie",
      category: "frozen",
    });
    expect(response.status).toBe(200);

    const spinach = (await list()).lines.filter((row) => row.key.startsWith("n:spinazie"));
    expect(spinach.map((row) => row.category)).toEqual(["frozen", "frozen"]);
    await plan("2027-01-18", [recipeDish("linzencurry")]);
    expect(line(await list("2027-W03"), "spinazie")?.category).toBe("frozen");

    await call("PUT", "/api/menu/shopping/categories", { name: "spinazie", category: "produce" });
    expect(line(await list(), "spinazie")?.category).toBe("produce");
  });

  it("gives an unknown name a kind from an editor, and refuses a kind that does not exist", async () => {
    await call("PUT", "/api/menu/shopping/categories", { name: "Kwark", category: "frozen" });
    expect(line(await list(), "kwark")?.category).toBe("frozen");
    await call("PUT", "/api/menu/shopping/categories", { name: "kwark", category: "dairy" });

    expect(
      (await call("PUT", "/api/menu/shopping/categories", { name: "kwark", category: "snoep" }))
        .status,
    ).toBe(400);
    expect(
      (await call("PUT", "/api/menu/shopping/categories", { name: "  ", category: "other" }))
        .status,
    ).toBe(400);
  });

  it("is private", async () => {
    const response = await exports.default.fetch(`${base}/api/menu/shopping/categories`, {
      method: "PUT",
      headers: { origin: base, "content-type": "application/json" },
      body: JSON.stringify({ name: "kwark", category: "dairy" }),
    });
    expect(response.status).toBe(401);
  });
});

describe("the chosen Picnic product", () => {
  it("comes with every line whose name has one", async () => {
    await env.DB.exec("DELETE FROM picnic_product_items");
    await env.DB.exec("DELETE FROM picnic_products");
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO picnic_products (key, chosen_by, chosen_at)
         VALUES ('rode linzen', 'editor@example.test', '2026-12-31T18:00:00.000Z'),
                ('eieren', 'editor@example.test', '2026-12-31T18:00:00.000Z')`,
      ),
      env.DB.prepare(
        `INSERT INTO picnic_product_items (key, position, product_id, name, brand, quantity, count)
         VALUES ('rode linzen', 0, 's7', 'Rode linzen', 'Picnic', '500 gram', NULL),
                ('eieren', 0, 'e1', 'Eieren', NULL, '10 stuks', NULL)`,
      ),
    ]);
    await plan(monday, [recipeDish("linzencurry")]);

    const shopping = await list();

    expect(line(shopping, "rode linzen")?.product).toEqual({
      key: "rode linzen",
      productId: "s7",
      name: "Rode linzen",
      brand: "Picnic",
      quantity: "500 gram",
      chosenAt: "2026-12-31T18:00:00.000Z",
      chosenBy: expect.not.stringContaining("@"),
      products: [
        { id: "s7", name: "Rode linzen", brand: "Picnic", quantity: "500 gram", count: null },
      ],
    });
    expect(line(shopping, "eieren")?.product?.productId).toBe("e1");
    expect(line(shopping, "kokosmelk")?.product).toBeNull();
    await env.DB.exec("DELETE FROM picnic_product_items");
    await env.DB.exec("DELETE FROM picnic_products");
  });
});

describe("a fixed grocery that recipes need too", () => {
  const pancakes = {
    ...(fixtureRecipes.find(
      (recipe) => recipe.slug === "appeltaartje",
    ) as (typeof fixtureRecipes)[number]),
    slug: "pannenkoeken",
    title: "Pannenkoeken",
    number: null,
    ingredientGroups: [
      {
        name: null,
        ingredients: [
          { amount: { min: 4, max: null }, unit: null, name: "Eieren", note: null },
          { amount: { min: 250, max: null }, unit: "g", name: "kwark", note: null },
          { amount: { min: 2, max: null }, unit: "el", name: "kwark", note: "voor erbij" },
          { amount: { min: 500, max: null }, unit: "ml", name: "melk", note: null },
        ],
      },
    ],
    steps: ["Beslag maken."],
    stepLinks: [],
  };

  it("is one line: the fixed part with the recipes' needs per unit", async () => {
    await insertRecipe(env.DB, pancakes);
    await plan(monday, [recipeDish("pannenkoeken")]);

    const shopping = await list();

    const eggs = line(shopping, "eieren");
    expect(eggs).toMatchObject({
      key: expect.stringMatching(/^f:/),
      fixed: true,
      amount: null,
      weekCount: null,
      fixedCount: null,
      needs: [
        {
          amount: { min: 4, max: null },
          unit: null,
          recipes: [{ slug: "pannenkoeken", title: "Pannenkoeken" }],
        },
      ],
      recipes: [{ slug: "pannenkoeken", title: "Pannenkoeken" }],
    });
    expect(shopping.lines.filter((row) => row.name.toLowerCase() === "eieren")).toHaveLength(1);
    expect(line(shopping, "kwark")?.needs.map((need) => [need.amount?.min, need.unit])).toEqual([
      [2, "el"],
      [250, "g"],
    ]);
    expect(line(shopping, "melk")?.needs).toEqual([]);
    expect(shopping.lines.some((row) => row.key.startsWith("n:eieren"))).toBe(false);
  });

  it("joins the fixed line also when the ingredient is in the pantry", async () => {
    await call("PUT", "/api/menu/shopping/pantry", { name: "eieren", pantry: true });
    await insertRecipe(env.DB, pancakes);
    await plan(monday, [recipeDish("pannenkoeken")]);
    const shopping = await list();
    expect(shopping.check.map((row) => row.name.toLowerCase())).not.toContain("eieren");
    expect(line(shopping, "eieren")?.needs).toHaveLength(1);
    await call("PUT", "/api/menu/shopping/pantry", { name: "eieren", pantry: false });
  });

  it("takes a count for the week, shared, and goes back to the standard", async () => {
    const eggs = line(await list(), "eieren");
    const response = await call("PUT", `/api/menu/shopping/${week}/marks`, {
      key: eggs?.key,
      count: 3,
    });
    expect(response.status).toBe(200);
    expect(line(await list(), "eieren")).toMatchObject({
      weekCount: 3,
      fixedCount: null,
      amount: { min: 3, max: null },
    });
    expect(line(await list("2027-W03"), "eieren")?.weekCount).toBeNull();

    await call("PUT", `/api/menu/shopping/${week}/marks`, { key: eggs?.key, count: null });
    expect(line(await list(), "eieren")).toMatchObject({ weekCount: null, amount: null });
    expect(
      (await call("PUT", `/api/menu/shopping/${week}/marks`, { key: "n:x|", count: 2 })).status,
    ).toBe(400);
    expect(
      (await call("PUT", `/api/menu/shopping/${week}/marks`, { key: eggs?.key, count: 0 })).status,
    ).toBe(400);
  });
});

describe("fixed groceries", () => {
  it("start with eieren, haverdrink and kwark and stand on top of every week's list", async () => {
    const fixed = (await (await call("GET", "/api/menu/shopping/fixed")).json()) as {
      name: string;
    }[];
    expect(fixed.map((item) => item.name)).toEqual(["eieren", "haverdrink", "kwark"]);

    await plan(monday, [recipeDish("linzencurry")]);
    const shopping = await list();
    expect(shopping.lines.slice(0, 3).map((row) => [row.name, row.fixed])).toEqual([
      ["eieren", true],
      ["haverdrink", true],
      ["kwark", true],
    ]);
    expect((await list("2030-W10")).lines.filter((row) => row.fixed)).toHaveLength(3);
  });

  it("are added, changed and removed in Mijn", async () => {
    const created = await call("POST", "/api/menu/shopping/fixed", { name: " Brood ", count: 2 });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: number };
    expect(line(await list(), "Brood")).toMatchObject({
      key: `f:${id}`,
      amount: { min: 2, max: null },
      fixed: true,
    });

    await call("PUT", `/api/menu/shopping/fixed/${id}`, { name: "Volkorenbrood", count: null });
    expect(line(await list(), "Volkorenbrood")?.amount).toBeNull();

    await call("DELETE", `/api/menu/shopping/fixed/${id}`);
    expect(line(await list(), "Volkorenbrood")).toBeUndefined();
    expect(
      (await call("PUT", `/api/menu/shopping/fixed/${id}`, { name: "x", count: null })).status,
    ).toBe(404);
    expect((await call("POST", "/api/menu/shopping/fixed", { name: "", count: null })).status).toBe(
      400,
    );
  });
});

describe("removed lines", () => {
  it("are kept per week and shared between editors", async () => {
    await plan(monday, [recipeDish("linzencurry")]);
    const key = line(await list(), "rode linzen")?.key;
    const eggs = line(await list(), "eieren")?.key;

    await call("PUT", `/api/menu/shopping/${week}/marks`, { key, removed: true });
    await call("PUT", `/api/menu/shopping/${week}/marks`, { key: eggs, removed: true });

    const shopping = await list();
    expect(line(shopping, "rode linzen")?.removed).toBe(true);
    expect(line(shopping, "eieren")?.removed).toBe(true);
    expect(line(await list("2027-W03"), "eieren")?.removed).toBe(false);

    await call("PUT", `/api/menu/shopping/${week}/marks`, { key, removed: false });
    expect(line(await list(), "rode linzen")?.removed).toBe(false);
  });

  it("never stores a tick: ticking off stays on the phone", async () => {
    expect(
      (await call("PUT", `/api/menu/shopping/${week}/marks`, { key: "n:x|", ticked: true })).status,
    ).toBe(400);
  });

  it("refuses a mark without a key or a state", async () => {
    expect((await call("PUT", `/api/menu/shopping/${week}/marks`, { key: "" })).status).toBe(400);
    expect(
      (await call("PUT", `/api/menu/shopping/${week}/marks`, { key: "n:x|", removed: "ja" }))
        .status,
    ).toBe(400);
  });
});

describe("a fixed grocery's id (TASK-107)", () => {
  it("is never given again, so a new grocery starts without old marks", async () => {
    const added = (await (
      await call("POST", "/api/menu/shopping/fixed", { name: "brood", count: null })
    ).json()) as { id: number };
    const key = `f:${added.id}`;
    await call("PUT", `/api/menu/shopping/${week}/marks`, { key, removed: true });
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO picnic_cart (week, line_key, product_id, count, state, added_by) VALUES (?, ?, 's-brood', 1, 'added', 'editor@example.test')",
      ).bind(week, key),
      env.DB.prepare(
        "INSERT INTO picnic_proposals (week, line_key, product_id) VALUES (?, ?, 's-brood')",
      ).bind(week, key),
    ]);

    expect((await call("DELETE", `/api/menu/shopping/fixed/${added.id}`)).status).toBeLessThan(300);
    const left = await env.DB.prepare(
      `SELECT (SELECT count(*) FROM shopping_marks WHERE key = ?1) AS marks,
              (SELECT count(*) FROM picnic_proposals WHERE line_key = ?1) AS proposals,
              (SELECT count(*) FROM picnic_cart WHERE line_key = ?1 AND state = 'added') AS claims`,
    )
      .bind(key)
      .first<{ marks: number; proposals: number; claims: number }>();
    // The cart claim stays, so 'Vervang wat de app eerder toevoegde' still knows the pack.
    expect(left).toEqual({ marks: 0, proposals: 0, claims: 1 });

    const next = (await (
      await call("POST", "/api/menu/shopping/fixed", { name: "melk", count: null })
    ).json()) as { id: number };
    expect(next.id).toBeGreaterThan(added.id);
    const shopping = await list();
    const melk = shopping.lines.find((row) => row.name === "melk");
    expect(melk?.removed).toBe(false);
    expect(melk?.cart).toBeNull();
    await call("DELETE", `/api/menu/shopping/fixed/${next.id}`);
    await env.DB.prepare("DELETE FROM picnic_cart WHERE line_key = ?").bind(key).run();
  });
});

describe("a dish without its own servings follows the day's eaters (TASK-120)", () => {
  const planWith = (
    date: string,
    guests: number,
    dishes: MenuDayBody["dishes"],
    away: string[] = [],
  ) => call("PUT", `/api/menu/days/${date}`, { away, guests, dishes });
  const effective = async (date: string) =>
    (
      (await (await call("GET", `/api/menu/weeks/${week}`)).json()) as {
        days: { date: string; dishes: { effectiveServings: number | null }[] }[];
      }
    ).days
      .find((row) => row.date === date)
      ?.dishes.map((dish) => dish.effectiveServings);

  it("scales up for guests, never down, and names the number at the source", async () => {
    // Two editors at home. Linzencurry is for 4: 250 g rode linzen.
    await planWith(monday, 0, [recipeDish("linzencurry")]);
    expect(line(await list(), "rode linzen")?.amount).toEqual({ min: 250, max: null });
    expect(await effective(monday)).toEqual([null]);

    await planWith(monday, 4, [recipeDish("linzencurry")]);
    const lentils = line(await list(), "rode linzen");
    expect(lentils?.amount).toEqual({ min: 375, max: null });
    expect(lentils?.recipes).toEqual([{ slug: "linzencurry", title: "Linzencurry", servings: 6 }]);
    expect(await effective(monday)).toEqual([6]);
  });

  it("does not scale within the recipe's range, and from its middle above it", async () => {
    // Kip uit de oven is for 3-4: 600 g kippendijen.
    await planWith(monday, 2, [recipeDish("kip-uit-de-oven")]);
    expect(await effective(monday)).toEqual([null]);
    expect(line(await list(), "kippendijen")?.amount).toEqual({ min: 600, max: null });

    await planWith(monday, 3, [recipeDish("kip-uit-de-oven")]);
    expect(await effective(monday)).toEqual([5]);
    expect(line(await list(), "kippendijen")?.amount?.min).toBeCloseTo((600 * 5) / 3.5, 2);
  });

  it("keeps an own number, also below the recipe and with guests", async () => {
    await planWith(monday, 6, [{ ...recipeDish("linzencurry"), servings: 2 }]);
    expect(await effective(monday)).toEqual([2]);
    expect(line(await list(), "rode linzen")?.amount).toEqual({ min: 125, max: null });
  });

  it("gives nothing for free text, a recipe without servings or nobody home", async () => {
    await planWith(monday, 5, [
      recipeDish("kruidenyoghurtsaus"),
      { recipe: null, text: "Pizza", url: null, source: null },
    ]);
    expect(await effective(monday)).toEqual([null, null]);
    expect(line(await list(), "Griekse yoghurt")?.amount).toEqual({ min: 250, max: null });

    await planWith(
      tuesday,
      0,
      [recipeDish("linzencurry")],
      ["editor@example.test", "partner@example.test"],
    );
    expect(await effective(tuesday)).toEqual([null]);
  });
});

describe("servings per planned dish (TASK-114)", () => {
  const dish = (recipe: string, servings?: number | null): MenuDayBody["dishes"][number] => ({
    ...recipeDish(recipe),
    ...(servings === undefined ? {} : { servings }),
  });
  const day = async (date: string) =>
    (
      (await (await call("GET", `/api/menu/weeks/${week}`)).json()) as {
        days: {
          date: string;
          dishes: { recipe: { slug: string } | null; servings: number | null }[];
        }[];
      }
    ).days.find((row) => row.date === date);

  it("scales the dish's ingredients by its servings against the recipe's, and keeps the recipe without", async () => {
    // Linzencurry is for 4: 250 g rode linzen.
    await plan(monday, [dish("linzencurry", 2)]);
    expect(line(await list(), "rode linzen")).toMatchObject({ amount: { min: 125, max: null } });
    expect((await day(monday))?.dishes[0]?.servings).toBe(2);

    await plan(monday, [dish("linzencurry", null)]);
    expect(line(await list(), "rode linzen")).toMatchObject({ amount: { min: 250, max: null } });
    expect((await day(monday))?.dishes[0]?.servings).toBeNull();
  });

  it("scales each dish on its own before the lines are summed", async () => {
    await plan(monday, [dish("linzencurry", 2)]);
    await plan(tuesday, [dish("linzencurry", 8)]);
    expect(line(await list(), "rode linzen")).toMatchObject({ amount: { min: 625, max: null } });
  });

  it("keeps a dish's servings when the day is saved without them", async () => {
    await plan(monday, [dish("linzencurry", 2)]);
    await plan(monday, [dish("tomatenpasta-met-basilicum"), dish("linzencurry")]);
    expect((await day(monday))?.dishes.map((row) => row.servings)).toEqual([null, 2]);
  });

  it("scales a linked recipe that is made along with its dish", async () => {
    await env.DB.prepare(
      `UPDATE ingredients SET recipe_id = (SELECT id FROM recipes WHERE slug = 'kruidenyoghurtsaus'),
         recipe_slug = 'kruidenyoghurtsaus', recipe_mode = 'make'
       WHERE name = 'spinazie'`,
    ).run();
    await plan(monday, [dish("linzencurry", 2)]);
    // One batch of the sauce for 4 eaters, half of it for 2.
    expect(line(await list(), "Griekse yoghurt")).toMatchObject({
      amount: { min: 125, max: null },
    });
  });

  it("counts from the middle of a range in the recipe", async () => {
    // Kip uit de oven is for 3-4: for 7 that is twice the recipe.
    await plan(monday, [dish("kip-uit-de-oven", 7)]);
    const shopping = await list();
    expect(line(shopping, "kippendijen")).toMatchObject({ amount: { min: 1200, max: null } });
    expect(line(shopping, "krieltjes")).toMatchObject({ amount: { min: 1000, max: 1500 } });
  });

  it("does not scale a recipe without servings", async () => {
    await plan(monday, [dish("kruidenyoghurtsaus", 2)]);
    expect(line(await list(), "Griekse yoghurt")).toMatchObject({
      amount: { min: 250, max: null },
    });
  });

  it("scales a bought linked row with its dish", async () => {
    await env.DB.prepare(
      `UPDATE ingredients SET recipe_id = (SELECT id FROM recipes WHERE slug = 'kruidenyoghurtsaus'),
         recipe_slug = 'kruidenyoghurtsaus', recipe_mode = 'buy'
       WHERE name = 'spinazie'`,
    ).run();
    await plan(monday, [dish("linzencurry", 2)]);
    expect(line(await list(), "spinazie")).toMatchObject({ amount: { min: 75, max: null } });
  });

  it("keeps the servings of the same recipe twice on a day in their order", async () => {
    await plan(monday, [dish("linzencurry", 2), dish("linzencurry", 6)]);
    await plan(monday, [dish("linzencurry"), dish("linzencurry")]);
    expect((await day(monday))?.dishes.map((row) => row.servings)).toEqual([2, 6]);
  });

  it("has no servings once the recipe is deleted", async () => {
    await plan(monday, [dish("linzencurry", 2)]);
    await env.DB.exec("DELETE FROM recipes WHERE slug = 'linzencurry'");
    expect((await day(monday))?.dishes[0]).toMatchObject({ recipe: null, servings: null });
  });

  it("names the dish's own servings at its source, the first when a recipe is planned twice", async () => {
    await plan(monday, [dish("linzencurry", 2)]);
    await plan(tuesday, [dish("linzencurry", 6), dish("tomatenpasta-met-basilicum", 2)]);
    const shopping = await list();
    expect(line(shopping, "rode linzen")?.recipes).toEqual([
      { slug: "linzencurry", title: "Linzencurry", servings: 2 },
    ]);
    // The pasta is for 2, as planned: no servings of its own.
    expect(line(shopping, "knoflook")?.recipes).toContainEqual({
      slug: "tomatenpasta-met-basilicum",
      title: "Tomatenpasta met basilicum",
    });
  });

  it("takes 1 to 50 servings", async () => {
    expect((await plan(monday, [dish("linzencurry", 0)])).status).toBe(400);
    expect((await plan(monday, [dish("linzencurry", 51)])).status).toBe(400);
  });
});

describe("a fixed grocery's unit (TASK-115)", () => {
  const fixed = async () =>
    (await (await call("GET", "/api/menu/shopping/fixed")).json()) as {
      id: number;
      name: string;
      count: number | null;
      unit: string | null;
    }[];

  it("is stored with the count, shown on the line, and kept when a change leaves it out", async () => {
    const created = await call("POST", "/api/menu/shopping/fixed", {
      name: "appels",
      count: 6,
      unit: "stuk",
    });
    const { id, unit } = (await created.json()) as { id: number; unit: string | null };
    expect(unit).toBe("stuk");
    expect(line(await list(), "appels")).toMatchObject({
      amount: { min: 6, max: null },
      unit: "stuk",
      fixed: true,
    });

    await call("PUT", `/api/menu/shopping/fixed/${id}`, { name: "appels", count: 8 });
    expect((await fixed()).find((item) => item.id === id)).toMatchObject({
      count: 8,
      unit: "stuk",
    });

    await call("PUT", `/api/menu/shopping/fixed/${id}`, { name: "appels", count: 8, unit: null });
    expect((await fixed()).find((item) => item.id === id)?.unit).toBeNull();
    await call("DELETE", `/api/menu/shopping/fixed/${id}`);
  });

  it("has no unit without a count, and only one from the units list", async () => {
    const created = await call("POST", "/api/menu/shopping/fixed", {
      name: "brood",
      count: null,
      unit: "pak",
    });
    const { id, unit } = (await created.json()) as { id: number; unit: string | null };
    expect(unit).toBeNull();
    expect(
      (
        await call("PUT", `/api/menu/shopping/fixed/${id}`, {
          name: "brood",
          count: 1,
          unit: "karrenvracht",
        })
      ).status,
    ).toBe(400);
    await call("DELETE", `/api/menu/shopping/fixed/${id}`);
  });

  it("starts without a unit on the existing ones", async () => {
    expect((await fixed()).map((item) => item.unit)).toEqual([null, null, null]);
  });
});

describe("never order (TASK-116)", () => {
  const state = (name: string, value: "list" | "pantry" | "never") =>
    call("PUT", "/api/menu/shopping/pantry", { name, state: value });

  afterEach(async () => {
    await state("spaghetti", "list");
    await state("eieren", "list");
    await state("olijfolie", "pantry");
    await state("zout en peper", "pantry");
  });

  it("leaves an ingredient off the list and 'Even checken', in a list of its own", async () => {
    await plan(monday, [recipeDish("tomatenpasta-met-basilicum")]);
    const response = await state("Spaghetti", "never");
    expect(await response.json()).toEqual({ key: "spaghetti", pantry: false, state: "never" });
    await state("olijfolie", "never");

    const shopping = await list();
    expect(line(shopping, "spaghetti")).toBeUndefined();
    expect(shopping.check.map((row) => row.name)).not.toContain("olijfolie");
    expect((shopping.never ?? []).map((row) => [row.name, row.never, row.pantry])).toEqual([
      ["olijfolie", true, false],
      ["spaghetti", true, false],
    ]);
    expect(line(shopping, "verse basilicum")?.never).toBe(false);
  });

  it("replaces the pantry flag, and goes back to the list or the pantry", async () => {
    await state("zout en peper", "never");
    expect(
      ((await (await call("GET", "/api/menu/shopping/pantry")).json()) as StockName[]).map(
        (item) => item.name,
      ),
    ).not.toContain("zout en peper");
    expect((await (await call("GET", "/api/menu/shopping/never")).json()) as StockName[]).toEqual([
      { name: "zout en peper", category: expect.any(String) },
    ]);

    await call("PUT", "/api/menu/shopping/pantry", { name: "zout en peper", pantry: true });
    expect((await (await call("GET", "/api/menu/shopping/never")).json()) as StockName[]).toEqual(
      [],
    );
    await plan(monday, [recipeDish("tomatenpasta-met-basilicum")]);
    expect((await list()).check.map((row) => row.name)).toContain("zout en peper");

    await state("spaghetti", "never");
    await state("spaghetti", "list");
    expect(line(await list(), "spaghetti")).toMatchObject({ never: false, pantry: false });
  });

  it("keeps a fixed grocery on the list", async () => {
    await state("eieren", "never");
    expect(line(await list(), "eieren")).toMatchObject({ fixed: true });
  });

  it("takes only the three states", async () => {
    expect((await state("zout en peper", "nooit" as "never")).status).toBe(400);
  });
});
