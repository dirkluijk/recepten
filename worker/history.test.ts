import { env, exports } from "cloudflare:workers";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import type { RecipeBody } from "../shared/schema.ts";
import type { RecipeInput } from "../shared/types.ts";
import { hashInviteCode } from "./auth/invite-code.ts";
import { insertRecipe } from "./db/recipes.ts";
import { baselineFor } from "./db/versions.ts";

const base = "http://localhost:5173";
let cookie = "";

function call(method: string, path: string, body?: unknown) {
  return exports.default.fetch(`${base}${path}`, {
    method,
    headers: { origin: base, "content-type": "application/json", cookie },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

interface VersionRow {
  recipe_id: number;
  kind: string;
  created_by: string | null;
  snapshot: string;
}

async function versions(slug: string) {
  const { results } = await env.DB.prepare(
    `SELECT v.recipe_id, v.kind, v.created_by, v.snapshot FROM recipe_versions v
     JOIN recipes r ON r.id = v.recipe_id WHERE r.slug = ? ORDER BY v.id`,
  )
    .bind(slug)
    .all<VersionRow>();
  return results.map((row) => ({
    kind: row.kind,
    by: row.created_by,
    recipe: JSON.parse(row.snapshot) as RecipeInput,
  }));
}

const draft: RecipeBody = {
  title: "Linzensoep",
  chapter: "soepen",
  countryCode: null,
  servings: { min: 4, max: null },
  labels: [],
  ingredientGroups: [
    {
      name: null,
      ingredients: [{ amount: { min: 200, max: null }, unit: "g", name: "linzen", note: null }],
    },
  ],
  steps: ["Kook de linzen."],
  note: null,
};

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(
      await hashInviteCode("history-tests-1"),
      "editor@example.test",
      "2999-01-01T00:00:00.000Z",
    )
    .run();
  const response = await exports.default.fetch(`${base}/api/auth/invite/redeem`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ code: "history-tests-1" }),
  });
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

describe("recipe versions", () => {
  it("keeps no versions for imported recipes until they are edited", async () => {
    const row = await env.DB.prepare("SELECT count(*) AS n FROM recipe_versions").first<{
      n: number;
    }>();
    expect(row?.n).toBe(0);
  });

  it("saves the first state of a new recipe with who made it", async () => {
    const created = (await (await call("POST", "/api/edit/recipes", draft)).json()) as {
      slug: string;
    };

    const list = await versions(created.slug);
    expect(list.map(({ kind, by }) => ({ kind, by }))).toEqual([
      { kind: "create", by: "editor@example.test" },
    ]);
    expect(list[0]?.recipe).toMatchObject({
      slug: created.slug,
      title: "Linzensoep",
      chapter: "soepen",
      steps: ["Kook de linzen."],
      photoKey: null,
    });
  });

  it("keeps the state before the first edit as a baseline, then every edit", async () => {
    const before = fixtureRecipes.find((recipe) => recipe.slug === "linzencurry");
    const edit = (title: string) => ({ ...draft, chapter: before?.chapter ?? "", title });

    expect(
      (await call("PUT", "/api/edit/recipes/linzencurry", edit("Linzencurry met kokos"))).status,
    ).toBe(200);
    expect((await call("PUT", "/api/edit/recipes/linzencurry", edit("Linzencurry"))).status).toBe(
      200,
    );

    const list = await versions("linzencurry");
    expect(list.map(({ kind, by, recipe }) => [kind, by, recipe.title])).toEqual([
      ["baseline", null, before?.title],
      ["edit", "editor@example.test", "Linzencurry met kokos"],
      ["edit", "editor@example.test", "Linzencurry"],
    ]);
    expect(list[0]?.recipe.steps).toEqual(before?.steps);
    expect(list[2]?.recipe.steps).toEqual(["Kook de linzen."]);
  });

  it("keeps the photo as a reference in the snapshot", async () => {
    await env.DB.prepare("UPDATE recipes SET photo_key = ? WHERE slug = 'linzencurry'")
      .bind("photos/linzencurry-1.jpg")
      .run();
    await call("PUT", "/api/edit/recipes/linzencurry", { ...draft, chapter: "hoofdgerechten" });

    const list = await versions("linzencurry");
    expect(list.map((version) => version.recipe.photoKey)).toEqual([
      "photos/linzencurry-1.jpg",
      "photos/linzencurry-1.jpg",
    ]);
  });

  it("saves nothing for a refused edit", async () => {
    const response = await call("PUT", "/api/edit/recipes/linzencurry", {
      ...draft,
      chapter: "bestaat-niet",
    });
    expect(response.status).toBe(400);
    expect(await versions("linzencurry")).toEqual([]);
  });

  it("keeps the versions of a deleted recipe", async () => {
    await call("PUT", "/api/edit/recipes/linzencurry", { ...draft, chapter: "hoofdgerechten" });
    expect((await call("DELETE", "/api/edit/recipes/linzencurry")).status).toBe(204);

    const { results } = await env.DB.prepare(
      "SELECT recipe_id, kind FROM recipe_versions WHERE slug = 'linzencurry' ORDER BY id",
    ).all<{ recipe_id: number | null; kind: string }>();
    expect(results).toEqual([
      { recipe_id: null, kind: "baseline" },
      { recipe_id: null, kind: "edit" },
    ]);
  });

  it("saves the same snapshot as the recipe reads back, labels in their order", async () => {
    await call("PUT", "/api/edit/recipes/linzencurry", {
      ...draft,
      chapter: "hoofdgerechten",
      labels: [
        { slug: "vegan", possible: false },
        { slug: "groenten", possible: false },
      ],
    });
    const recipe = (await (
      await exports.default.fetch(`${base}/api/recipes/linzencurry`)
    ).json()) as RecipeInput & {
      id: number;
      updatedAt: string;
      photoSource: string | null;
    };
    const { id: _, updatedAt: __, photoSource: ___, ...expected } = recipe;
    const list = await versions("linzencurry");
    expect(list.at(-1)?.recipe).toEqual(expected);
  });

  it("stays out of the public recipe responses", async () => {
    await call("PUT", "/api/edit/recipes/linzencurry", {
      ...draft,
      chapter: "hoofdgerechten",
      title: "Geheime titel",
    });
    await call("PUT", "/api/edit/recipes/linzencurry", {
      ...draft,
      chapter: "hoofdgerechten",
      title: "Linzencurry",
    });

    for (const path of ["/api/recipes", "/api/recipes/linzencurry"]) {
      const body = await (await exports.default.fetch(`${base}${path}`)).text();
      expect(body).not.toContain("Geheime titel");
      expect(body).not.toContain("baseline");
    }
  });
});

describe("reading the history", () => {
  it("lists the versions newest first with the editor's name, for editors only", async () => {
    await env.DB.prepare('UPDATE "user" SET name = ? WHERE email = ?')
      .bind("Sam", "editor@example.test")
      .run();
    await call("PUT", "/api/edit/recipes/linzencurry", { ...draft, chapter: "hoofdgerechten" });

    const response = await call("GET", "/api/edit/recipes/linzencurry/versions");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const list = (await response.json()) as {
      id: number;
      kind: string;
      createdAt: string;
      by: string | null;
      recipe: RecipeInput;
    }[];
    expect(list.map(({ kind, by, recipe }) => [kind, by, recipe.title])).toEqual([
      ["edit", "Sam", "Linzensoep"],
      ["baseline", null, fixtureRecipes.find((recipe) => recipe.slug === "linzencurry")?.title],
    ]);
    expect(list[0]?.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const anonymous = await exports.default.fetch(`${base}/api/edit/recipes/linzencurry/versions`);
    expect(anonymous.status).toBe(401);
    expect((await call("GET", "/api/edit/recipes/bestaat-niet/versions")).status).toBe(404);
  });

  it("is empty for a recipe that was never edited", async () => {
    const list = await (await call("GET", "/api/edit/recipes/linzencurry/versions")).json();
    expect(list).toEqual([]);
  });
});

describe("the baseline", () => {
  it("is saved once, also when two first edits prepared it at the same time", async () => {
    const row = await env.DB.prepare("SELECT id FROM recipes WHERE slug = 'linzencurry'").first<{
      id: number;
    }>();
    const first = await baselineFor(env.DB, row?.id ?? 0, "linzencurry");
    const second = await baselineFor(env.DB, row?.id ?? 0, "linzencurry");
    if (!first || !second) throw new Error("expected two baseline statements");
    await env.DB.batch([first, second]);

    expect((await versions("linzencurry")).map((version) => version.kind)).toEqual(["baseline"]);
  });
});

describe("restoring a version", () => {
  const listed = async (slug: string) =>
    (await (await call("GET", `/api/edit/recipes/${slug}/versions`)).json()) as {
      id: number;
      kind: string;
      by: string | null;
      recipe: RecipeInput;
    }[];

  it("puts an older version back as a new version, and keeps the current photo", async () => {
    const before = fixtureRecipes.find((recipe) => recipe.slug === "linzencurry");
    await call("PUT", "/api/edit/recipes/linzencurry", { ...draft, chapter: "hoofdgerechten" });
    await env.DB.prepare("UPDATE recipes SET photo_key = ? WHERE slug = 'linzencurry'")
      .bind("photos/linzencurry-2.jpg")
      .run();
    const baseline = (await listed("linzencurry")).at(-1);

    const response = await call(
      "POST",
      `/api/edit/recipes/linzencurry/versions/${baseline?.id}/restore`,
    );
    expect(response.status).toBe(200);

    const recipe = (await (
      await exports.default.fetch(`${base}/api/recipes/linzencurry`)
    ).json()) as RecipeInput;
    expect(recipe.title).toBe(before?.title);
    expect(recipe.steps).toEqual(before?.steps);
    expect(recipe.photoKey).toBe("photos/linzencurry-2.jpg");
    const list = await listed("linzencurry");
    expect(list.map((version) => version.kind)).toEqual(["restore", "edit", "baseline"]);
    expect(list[0]?.by).not.toBeNull();
    expect(list[0]?.recipe.title).toBe(before?.title);
  });

  it("refuses a version of another recipe or one that does not exist", async () => {
    await call("PUT", "/api/edit/recipes/linzencurry", { ...draft, chapter: "hoofdgerechten" });
    const id = (await listed("linzencurry"))[0]?.id;

    expect(
      (await call("POST", `/api/edit/recipes/kip-uit-de-oven/versions/${id}/restore`)).status,
    ).toBe(404);
    expect(
      (await call("POST", "/api/edit/recipes/linzencurry/versions/999999/restore")).status,
    ).toBe(404);
  });

  it("explains a version that no longer fits, such as a chapter that is gone", async () => {
    await call("PUT", "/api/edit/recipes/linzencurry", { ...draft, chapter: "hoofdgerechten" });
    const id = (await listed("linzencurry"))[0]?.id;
    await env.DB.prepare(
      "UPDATE recipe_versions SET snapshot = json_set(snapshot, '$.chapter', 'weg') WHERE id = ?",
    )
      .bind(id)
      .run();

    const response = await call("POST", `/api/edit/recipes/linzencurry/versions/${id}/restore`);
    expect(response.status).toBe(400);
  });

  it("is for editors only, from the app's own origin", async () => {
    await call("PUT", "/api/edit/recipes/linzencurry", { ...draft, chapter: "hoofdgerechten" });
    const id = (await listed("linzencurry"))[0]?.id;
    const path = `/api/edit/recipes/linzencurry/versions/${id}/restore`;

    expect(
      (await exports.default.fetch(`${base}${path}`, { method: "POST", headers: { origin: base } }))
        .status,
    ).toBe(401);
    expect(
      (
        await exports.default.fetch(`${base}${path}`, {
          method: "POST",
          headers: { origin: "https://evil.example.test", cookie },
        })
      ).status,
    ).toBe(403);
  });
});
