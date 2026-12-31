import { env, exports } from "cloudflare:workers";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import type { RecipeBody } from "../shared/schema.ts";
import type { Label, Recipe } from "../shared/types.ts";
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

const draft: RecipeBody = {
  stepLinks: [],
  title: "Crème brûlée",
  chapter: "desserts",
  countryCode: "FR",
  servings: { min: 4, max: null },
  labels: [{ slug: "vegan", possible: true }],
  ingredientGroups: [
    {
      name: null,
      ingredients: [
        { amount: { min: 500, max: null }, unit: "ml", name: "room", note: null },
        { amount: { min: 2, max: 3 }, unit: "el", name: "suiker", note: "bruine" },
        { amount: null, unit: null, name: "vanille", note: "naar smaak" },
      ],
    },
  ],
  steps: ["Verwarm de room.", "Karamelliseer de suiker."],
  note: null,
};

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashInviteCode("edit-tests-1"), "editor@example.test", "2999-01-01T00:00:00.000Z")
    .run();
  const response = await exports.default.fetch(`${base}/api/auth/invite/redeem`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ code: "edit-tests-1" }),
  });
  cookie =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
});

beforeEach(async () => {
  await env.DB.exec("DELETE FROM recipes");
  for (const recipe of fixtureRecipes) {
    await insertRecipe(env.DB, recipe);
  }
  await env.DB.exec(
    "DELETE FROM chapters WHERE slug NOT IN ('hoofdgerechten','soepen','sauzen','desserts','dranken')",
  );
  await env.DB.exec(
    "DELETE FROM labels WHERE slug NOT IN ('groenten','vlees','vegan','mager','tijdrovend','alcoholvrij')",
  );
});

const getRecipe = async (slug: string) =>
  (await (await call("GET", `/api/recipes/${slug}`)).json()) as Recipe;

describe("recipes", () => {
  it("are created with a slug and the next number in their chapter", async () => {
    const response = await call("POST", "/api/edit/recipes", draft);
    expect(response.status).toBe(201);
    const { slug } = (await response.json()) as { slug: string };
    expect(slug).toBe("creme-brulee");

    const recipe = await getRecipe(slug);
    expect(recipe).toMatchObject({ ...draft, slug, number: 2, photoKey: null });

    const again = (await (await call("POST", "/api/edit/recipes", draft)).json()) as {
      slug: string;
    };
    expect(again.slug).toBe("creme-brulee-2");
  });

  it("are updated in place, keeping their slug", async () => {
    const changed = {
      ...draft,
      title: "Appeltaart van oma",
      chapter: "desserts",
      labels: [],
      steps: ["Alleen nog deze stap."],
    };
    expect((await call("PUT", "/api/edit/recipes/appeltaartje", changed)).status).toBe(200);

    const recipe = await getRecipe("appeltaartje");
    expect(recipe).toMatchObject({ ...changed, slug: "appeltaartje", number: 1 });
  });

  it("get a new number when they move to another chapter", async () => {
    await call("PUT", "/api/edit/recipes/appeltaartje", { ...draft, chapter: "dranken" });

    expect((await getRecipe("appeltaartje")).number).toBe(3);
  });

  it("keep their source link, also when an app of before the field saves", async () => {
    const link = "https://recepten.example.test/creme";
    const { slug } = (await (
      await call("POST", "/api/edit/recipes", { ...draft, sourceUrl: link })
    ).json()) as { slug: string };
    expect((await getRecipe(slug)).sourceUrl).toBe(link);

    await call("PUT", `/api/edit/recipes/${slug}`, { ...draft, title: "Crème" });
    expect((await getRecipe(slug)).sourceUrl).toBe(link);
    const versions = (await (await call("GET", `/api/edit/recipes/${slug}/versions`)).json()) as {
      snapshot?: { sourceUrl?: string | null };
    }[];
    expect(JSON.stringify(versions)).toContain(link);

    await call("PUT", `/api/edit/recipes/${slug}`, { ...draft, sourceUrl: null });
    expect((await getRecipe(slug)).sourceUrl).toBeNull();
    expect((await getRecipe("appeltaartje")).sourceUrl).toBeNull();
  });

  it("only take a web link as source", async () => {
    for (const sourceUrl of [
      "javascript:alert(1)",
      "recepten.example.test",
      "ftp://example.test/x",
    ]) {
      expect((await call("POST", "/api/edit/recipes", { ...draft, sourceUrl })).status).toBe(400);
    }
  });

  it("link an ingredient to another recipe, and take the link off again", async () => {
    const withSauce = {
      ...draft,
      ingredientGroups: [
        {
          name: null,
          ingredients: [
            {
              amount: null,
              unit: null,
              name: "kruidenyoghurt",
              note: null,
              recipe: "kruidenyoghurtsaus",
            },
            { amount: { min: 2, max: null }, unit: "el", name: "suiker", note: null },
          ],
        },
      ],
    };
    const { slug } = (await (await call("POST", "/api/edit/recipes", withSauce)).json()) as {
      slug: string;
    };
    const rows = async () => (await getRecipe(slug)).ingredientGroups[0]?.ingredients;
    expect((await rows())?.map((row) => row.recipe ?? null)).toEqual(["kruidenyoghurtsaus", null]);
    expect((await rows())?.[1]).not.toHaveProperty("recipe");

    await call("PUT", `/api/edit/recipes/${slug}`, {
      ...withSauce,
      ingredientGroups: [
        {
          name: null,
          ingredients: withSauce.ingredientGroups[0]?.ingredients.map((row) => ({
            ...row,
            recipe: null,
          })),
        },
      ],
    });
    expect((await rows())?.map((row) => row.recipe ?? null)).toEqual([null, null]);
    const versions = (await (
      await call("GET", `/api/edit/recipes/${slug}/versions`)
    ).json()) as unknown[];
    expect(versions).toHaveLength(2);
    expect(JSON.stringify(versions)).toContain('"recipe":"kruidenyoghurtsaus"');
  });

  it("keep whether a linked recipe is made or bought, made when not said", async () => {
    const body = (mode?: "make" | "buy") => ({
      ...draft,
      ingredientGroups: [
        {
          name: null,
          ingredients: [
            {
              amount: null,
              unit: null,
              name: "saus",
              note: null,
              recipe: "kruidenyoghurtsaus",
              ...(mode ? { recipeMode: mode } : {}),
            },
          ],
        },
      ],
    });
    const { slug } = (await (await call("POST", "/api/edit/recipes", body("buy"))).json()) as {
      slug: string;
    };
    const row = async () => (await getRecipe(slug)).ingredientGroups[0]?.ingredients[0];
    expect(await row()).toMatchObject({ recipe: "kruidenyoghurtsaus", recipeMode: "buy" });

    await call("PUT", `/api/edit/recipes/${slug}`, body("make"));
    expect(await row()).not.toHaveProperty("recipeMode");
    await call("PUT", `/api/edit/recipes/${slug}`, body("buy"));
    await call("PUT", `/api/edit/recipes/${slug}`, body());
    expect(await row()).not.toHaveProperty("recipeMode");
    const versions = (await (
      await call("GET", `/api/edit/recipes/${slug}/versions`)
    ).json()) as unknown[];
    expect(JSON.stringify(versions)).toContain('"recipeMode":"buy"');
    expect(
      (
        await call("POST", "/api/edit/recipes", {
          ...body(),
          ingredientGroups: [
            {
              name: null,
              ingredients: [
                { amount: null, unit: null, name: "x", note: null, recipeMode: "kopen" },
              ],
            },
          ],
        })
      ).status,
    ).toBe(400);
  });

  it("never link an ingredient to its own recipe", async () => {
    const own = {
      ...draft,
      title: "Appeltaartje",
      chapter: "desserts",
      ingredientGroups: [
        {
          name: null,
          ingredients: [
            { amount: null, unit: null, name: "taart", note: null, recipe: "appeltaartje" },
          ],
        },
      ],
    };
    const response = await call("PUT", "/api/edit/recipes/appeltaartje", own);
    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: string }).error).toBe(
      "Een ingrediënt kan niet naar zijn eigen recept linken.",
    );
  });

  it("keep the link of an ingredient while its recipe is gone, also through a save, and link it again when it is back", async () => {
    const withSauce = {
      ...draft,
      ingredientGroups: [
        {
          name: null,
          ingredients: [
            { amount: null, unit: null, name: "saus", note: null, recipe: "kruidenyoghurtsaus" },
          ],
        },
      ],
    };
    const { slug } = (await (await call("POST", "/api/edit/recipes", withSauce)).json()) as {
      slug: string;
    };
    const sauce = fixtureRecipes.find((recipe) => recipe.slug === "kruidenyoghurtsaus");
    await call("DELETE", "/api/edit/recipes/kruidenyoghurtsaus");
    const gone = await getRecipe(slug);
    expect(gone.ingredientGroups[0]?.ingredients[0]?.recipe).toBe("kruidenyoghurtsaus");
    await call("PUT", `/api/edit/recipes/${slug}`, {
      ...withSauce,
      ingredientGroups: gone.ingredientGroups,
    });
    const kept = await env.DB.prepare(
      "SELECT recipe_id, recipe_slug FROM ingredients WHERE name = 'saus'",
    ).first();
    expect(kept).toEqual({ recipe_id: null, recipe_slug: "kruidenyoghurtsaus" });

    if (sauce) await insertRecipe(env.DB, sauce);
    expect((await getRecipe(slug)).ingredientGroups[0]?.ingredients[0]?.recipe).toBe(
      "kruidenyoghurtsaus",
    );
  });

  it("only take a recipe slug as the link of an ingredient", async () => {
    const bad = {
      ...draft,
      ingredientGroups: [
        {
          name: null,
          ingredients: [{ amount: null, unit: null, name: "x", note: null, recipe: "Niet Goed" }],
        },
      ],
    };
    expect((await call("POST", "/api/edit/recipes", bad)).status).toBe(400);
  });

  it("are deleted", async () => {
    expect((await call("DELETE", "/api/edit/recipes/appeltaartje")).status).toBe(204);
    expect((await call("GET", "/api/recipes/appeltaartje")).status).toBe(404);
    expect((await call("DELETE", "/api/edit/recipes/appeltaartje")).status).toBe(404);
  });

  it.each([
    ["an empty title", { ...draft, title: "  " }, "Geef het recept een naam."],
    ["an unknown chapter", { ...draft, chapter: "nergens" }, "Onbekend hoofdstuk: nergens"],
    [
      "an unknown label",
      { ...draft, labels: [{ slug: "pittig", possible: false }] },
      "Onbekend label: pittig",
    ],
    [
      "'mogelijk' on a label that does not allow it",
      { ...draft, labels: [{ slug: "vlees", possible: true }] },
      "Het label vlees kan niet 'mogelijk' zijn.",
    ],
    [
      "a range below its start",
      {
        ...draft,
        ingredientGroups: [
          {
            name: null,
            ingredients: [{ amount: { min: 3, max: 1 }, unit: null, name: "ei", note: null }],
          },
        ],
      },
      "max is below min",
    ],
  ])("are refused with %s", async (_, body, message) => {
    const response = await call("POST", "/api/edit/recipes", body);

    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: string }).error).toContain(message);
  });

  it("keep links from steps to ingredients, with where they came from", async () => {
    const linked = {
      ...draft,
      stepLinks: [
        { step: 0, ingredient: 0, source: "manual" },
        { step: 1, ingredient: 1, source: "ai" },
        { step: 1, ingredient: 2, source: "manual" },
      ],
    };
    const created = (await (await call("POST", "/api/edit/recipes", linked)).json()) as {
      slug: string;
    };
    expect((await getRecipe(created.slug)).stepLinks).toEqual(linked.stepLinks);

    await call("PUT", `/api/edit/recipes/${created.slug}`, {
      ...linked,
      stepLinks: [{ step: 0, ingredient: 2, source: "manual" }],
    });
    expect((await getRecipe(created.slug)).stepLinks).toEqual([
      { step: 0, ingredient: 2, source: "manual" },
    ]);
    expect(
      (await env.DB.prepare("SELECT count(*) AS n FROM step_ingredients").first<{ n: number }>())
        ?.n,
    ).toBe(1);
  });

  it("ask an app that sends no links to reload, so it cannot drop them", async () => {
    const { stepLinks: _, ...old } = draft;
    const response = await call("PUT", "/api/edit/recipes/appeltaartje", old);

    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: string }).error).toContain("Ververs de app");
  });

  it("read without links as an empty list", async () => {
    expect((await getRecipe("appeltaartje")).stepLinks).toEqual([]);
    expect((await call("PUT", "/api/edit/recipes/appeltaartje", draft)).status).toBe(200);
    expect((await getRecipe("appeltaartje")).stepLinks).toEqual([]);
  });

  it("keep links across groups in the order of the ingredients", async () => {
    const grouped = {
      ...draft,
      ingredientGroups: [
        {
          name: "Voor de saus",
          ingredients: [{ amount: null, unit: null, name: "room", note: null }],
        },
        {
          name: "Voor de rest",
          ingredients: [
            { amount: null, unit: null, name: "suiker", note: null },
            { amount: null, unit: null, name: "ei", note: null },
          ],
        },
      ],
      stepLinks: [{ step: 1, ingredient: 2, source: "manual" }],
    };
    const created = (await (await call("POST", "/api/edit/recipes", grouped)).json()) as {
      slug: string;
    };
    expect((await getRecipe(created.slug)).stepLinks).toEqual(grouped.stepLinks);
  });

  it.each([
    ["a step that does not exist", [{ step: 2, ingredient: 0, source: "manual" }]],
    ["an ingredient that does not exist", [{ step: 0, ingredient: 3, source: "manual" }]],
    ["an unknown source", [{ step: 0, ingredient: 0, source: "gok" }]],
    [
      "the same link twice",
      [
        { step: 0, ingredient: 0, source: "manual" },
        { step: 0, ingredient: 0, source: "ai" },
      ],
    ],
  ])("refuse a link to %s", async (_, stepLinks) => {
    const response = await call("POST", "/api/edit/recipes", { ...draft, stepLinks });

    expect(response.status).toBe(400);
  });

  it("answer 404 when updating one that does not exist", async () => {
    expect((await call("PUT", "/api/edit/recipes/bestaat-niet", draft)).status).toBe(404);
  });
});

describe("chapters", () => {
  it("are added, renamed and removed when empty", async () => {
    const created = await call("POST", "/api/edit/chapters", {
      name: "Bijgerechten",
      color: "olive",
    });
    expect(created.status).toBe(201);
    const list = async () =>
      (await (await call("GET", "/api/chapters")).json()) as {
        slug: string;
        name: string;
        color: string;
        mode: string;
        moment: string;
      }[];
    expect((await list()).at(-1)?.mode).toBe("bereiden");
    expect((await list()).at(-1)?.moment).toBe("maaltijd");

    await call("PUT", "/api/edit/chapters/bijgerechten", {
      name: "Bijgerechtjes",
      color: "indigo",
      mode: "bakken",
      moment: "erbij",
    });
    expect((await list()).at(-1)).toMatchObject({
      slug: "bijgerechten",
      name: "Bijgerechtjes",
      color: "indigo",
      mode: "bakken",
      moment: "erbij",
    });

    // An older app without the mode field keeps the mode.
    await call("PUT", "/api/edit/chapters/bijgerechten", { name: "Bijgerechten", color: "indigo" });
    expect((await list()).at(-1)?.mode).toBe("bakken");
    expect((await list()).at(-1)?.moment).toBe("erbij");

    expect((await call("DELETE", "/api/edit/chapters/bijgerechten")).status).toBe(204);
  });

  it("are kept while they still hold recipes", async () => {
    const response = await call("DELETE", "/api/edit/chapters/desserts");

    expect(response.status).toBe(409);
  });

  it("only take a known mode", async () => {
    const response = await call("POST", "/api/edit/chapters", {
      name: "X",
      color: "olive",
      mode: "frituren",
    });
    expect(response.status).toBe(400);
  });

  it("only take a known moment", async () => {
    const response = await call("POST", "/api/edit/chapters", {
      name: "X",
      color: "olive",
      moment: "ontbijt",
    });
    expect(response.status).toBe(400);
  });

  it("only take a known colour", async () => {
    expect((await call("POST", "/api/edit/chapters", { name: "X", color: "pink" })).status).toBe(
      400,
    );
  });
});

describe("labels", () => {
  const labels = async () => (await (await call("GET", "/api/labels")).json()) as Label[];

  it("say whether they can be 'mogelijk'", async () => {
    const all = await labels();

    expect(all.filter((label) => label.allowsPossible).map((label) => label.slug)).toEqual([
      "vegan",
      "alcoholvrij",
    ]);
  });

  it("are added, renamed and removed together with their use in recipes", async () => {
    await call("POST", "/api/edit/labels", {
      name: "Pittig",
      icon: "flame",
      allowsPossible: false,
    });
    await call("PUT", "/api/edit/labels/pittig", {
      name: "Heet",
      icon: "flame",
      allowsPossible: false,
    });
    expect((await labels()).at(-1)).toMatchObject({ slug: "pittig", name: "Heet" });

    await call("PUT", "/api/edit/recipes/linzencurry", {
      ...draft,
      labels: [{ slug: "pittig", possible: false }],
    });
    expect((await getRecipe("linzencurry")).labels).toEqual([{ slug: "pittig", possible: false }]);

    expect((await call("DELETE", "/api/edit/labels/pittig")).status).toBe(204);
    expect((await getRecipe("linzencurry")).labels).toEqual([]);
  });

  it("keep 'mogelijk' while recipes use it", async () => {
    const response = await call("PUT", "/api/edit/labels/vegan", {
      name: "Vegan",
      icon: "sprout",
      allowsPossible: false,
    });

    expect(response.status).toBe(409);
  });
});
