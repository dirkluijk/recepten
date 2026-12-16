import { env, exports } from "cloudflare:workers";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import type { RecipeBody } from "../shared/schema.ts";
import type { RecipeInput } from "../shared/types.ts";
import { hashInviteCode } from "./auth/invite-code.ts";
import { deleteLabel } from "./db/editing.ts";
import { insertRecipe } from "./db/recipes.ts";
import { updateUnit } from "./db/units.ts";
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
  stepLinks: [],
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
      position: number;
    };
    const { id: _, updatedAt: __, photoSource: ___, position: ____, ...expected } = recipe;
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

  it("keeps the links from steps to ingredients in a version and brings them back", async () => {
    const stepLinks = [{ step: 0, ingredient: 0, source: "ai" as const }];
    await call("PUT", "/api/edit/recipes/linzencurry", {
      ...draft,
      chapter: "hoofdgerechten",
      stepLinks,
    });
    await call("PUT", "/api/edit/recipes/linzencurry", { ...draft, chapter: "hoofdgerechten" });
    const [latest, linked] = await listed("linzencurry");
    expect(latest?.recipe.stepLinks).toEqual([]);
    expect(linked?.recipe.stepLinks).toEqual(stepLinks);

    await call("POST", `/api/edit/recipes/linzencurry/versions/${linked?.id}/restore`);
    const recipe = (await (
      await exports.default.fetch(`${base}/api/recipes/linzencurry`)
    ).json()) as RecipeInput;
    expect(recipe.stepLinks).toEqual(stepLinks);
  });

  it("puts back a version from before the links", async () => {
    await call("PUT", "/api/edit/recipes/linzencurry", { ...draft, chapter: "hoofdgerechten" });
    const id = (await listed("linzencurry"))[0]?.id;
    await env.DB.prepare(
      "UPDATE recipe_versions SET snapshot = json_remove(snapshot, '$.stepLinks') WHERE id = ?",
    )
      .bind(id)
      .run();

    expect(
      (await call("POST", `/api/edit/recipes/linzencurry/versions/${id}/restore`)).status,
    ).toBe(200);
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

describe("changes made in Beheer", () => {
  const withReason = async (slug: string) => {
    const { results } = await env.DB.prepare(
      `SELECT v.kind, v.created_by, v.reason, v.snapshot FROM recipe_versions v
       JOIN recipes r ON r.id = v.recipe_id WHERE r.slug = ? ORDER BY v.id`,
    )
      .bind(slug)
      .all<{ kind: string; created_by: string | null; reason: string | null; snapshot: string }>();
    return results.map((row) => ({
      kind: row.kind,
      by: row.created_by,
      reason: row.reason,
      recipe: JSON.parse(row.snapshot) as RecipeInput,
    }));
  };

  it("saves a version with a reason for every recipe that uses a renamed unit", async () => {
    const unit = await env.DB.prepare(
      "SELECT id, plural, kind FROM units WHERE name = 'el'",
    ).first<{
      id: number;
      plural: string;
      kind: string;
    }>();
    const rename = (name: string) =>
      call("PUT", `/api/edit/units/${unit?.id}`, { name, plural: unit?.plural, kind: unit?.kind });
    try {
      expect((await rename("eetlepel")).status).toBe(200);

      const list = await withReason("linzencurry");
      expect(list.map(({ kind, by, reason }) => [kind, by, reason])).toEqual([
        ["baseline", null, null],
        ["edit", "editor@example.test", "Via Beheer: eenheid el heet nu eetlepel"],
      ]);
      const units = (version: (typeof list)[number] | undefined) =>
        version?.recipe.ingredientGroups.flatMap((group) => group.ingredients.map((i) => i.unit));
      expect(units(list[0])).toContain("el");
      expect(units(list[1])).toContain("eetlepel");
      expect(units(list[1])).not.toContain("el");
      expect((await withReason("gemberlimonade")).length).toBe(0);
    } finally {
      await rename("el");
    }
  });

  it("saves a version with a reason for every recipe that had a deleted label", async () => {
    await env.DB.prepare(
      "INSERT INTO labels (slug, name, icon, position) VALUES ('test-label', 'Testlabel', 'leaf', 99)",
    ).run();
    await env.DB.prepare(
      `INSERT INTO recipe_labels (recipe_id, label_id, possible)
       SELECT r.id, l.id, 0 FROM recipes r, labels l WHERE r.slug = 'linzencurry' AND l.slug = 'test-label'`,
    ).run();
    await call("PUT", "/api/edit/recipes/linzencurry", {
      ...draft,
      chapter: "hoofdgerechten",
      labels: [{ slug: "test-label", possible: false }],
    });

    expect((await call("DELETE", "/api/edit/labels/test-label")).status).toBe(204);

    const list = await withReason("linzencurry");
    expect(list.map(({ kind, reason }) => [kind, reason])).toEqual([
      ["baseline", null],
      ["edit", null],
      ["edit", "Via Beheer: label Testlabel verwijderd"],
    ]);
    expect(list[1]?.recipe.labels).toEqual([{ slug: "test-label", possible: false }]);
    expect(list[2]?.recipe.labels).toEqual([]);
  });

  it("shows the reason in the list of versions", async () => {
    await env.DB.prepare(
      "INSERT INTO labels (slug, name, icon, position) VALUES ('test-label-2', 'Weg', 'leaf', 98)",
    ).run();
    await call("PUT", "/api/edit/recipes/linzencurry", {
      ...draft,
      chapter: "hoofdgerechten",
      labels: [{ slug: "test-label-2", possible: false }],
    });
    await call("DELETE", "/api/edit/labels/test-label-2");

    const list = (await (await call("GET", "/api/edit/recipes/linzencurry/versions")).json()) as {
      reason: string | null;
    }[];
    expect(list[0]?.reason).toBe("Via Beheer: label Weg verwijderd");
  });
});

/** Counts the calls that each cost one D1 query in production: first, all, run and batch. */
function countingDb(db: D1Database) {
  let queries = 0;
  const statement = (inner: D1PreparedStatement): D1PreparedStatement =>
    new Proxy(inner, {
      get(target, key, receiver) {
        if (key === "bind") {
          return (...values: unknown[]) => statement(target.bind(...values));
        }
        if (key === "first" || key === "all" || key === "run" || key === "raw") {
          return (...args: unknown[]) => {
            queries++;
            return (target[key] as (...a: unknown[]) => unknown).apply(target, args);
          };
        }
        return Reflect.get(target, key, receiver);
      },
    });
  const counted = new Proxy(db, {
    get(target, key) {
      if (key === "prepare") return (sql: string) => statement(target.prepare(sql));
      if (key === "batch") {
        return (statements: D1PreparedStatement[]) => {
          queries++;
          return target.batch(statements);
        };
      }
      return Reflect.get(target, key);
    },
  });
  return { db: counted, queries: () => queries };
}

describe("Beheer changes on many recipes", () => {
  // Workers Free allows 50 D1 queries per request; the cost may not grow with the number of recipes.
  async function sixtyRecipes() {
    const base = fixtureRecipes.find((recipe) => recipe.slug === "linzencurry");
    if (!base) throw new Error("fixture missing");
    await env.DB.prepare(
      "INSERT INTO labels (slug, name, icon, position) VALUES ('veel', 'Veel', 'leaf', 97)",
    ).run();
    for (let index = 0; index < 60; index++) {
      await insertRecipe(env.DB, {
        ...base,
        slug: `veel-${index}`,
        title: `Veel ${index}`,
        labels: [{ slug: "veel", possible: false }],
      });
    }
  }

  it("deletes a label on 60 recipes in a few queries", async () => {
    await sixtyRecipes();
    const counting = countingDb(env.DB);

    await deleteLabel(counting.db, "veel", "editor@example.test");

    expect(counting.queries()).toBeLessThanOrEqual(6);
    const row = await env.DB.prepare(
      "SELECT count(*) AS n FROM recipe_versions WHERE slug LIKE 'veel-%' AND reason IS NOT NULL",
    ).first<{ n: number }>();
    expect(row?.n).toBe(60);
  });

  it("renames a unit on 60 recipes in a few queries", async () => {
    await sixtyRecipes();
    const unit = await env.DB.prepare(
      "SELECT id, plural, kind FROM units WHERE name = 'el'",
    ).first<{
      id: number;
      plural: string;
      kind: "gewicht" | "volume" | "stuk";
    }>();
    const counting = countingDb(env.DB);
    try {
      await updateUnit(
        counting.db,
        unit?.id ?? 0,
        { name: "eetlepel", plural: unit?.plural ?? "", kind: unit?.kind ?? "volume" },
        "editor@example.test",
      );
      expect(counting.queries()).toBeLessThanOrEqual(7);
    } finally {
      await updateUnit(
        env.DB,
        unit?.id ?? 0,
        { name: "el", plural: unit?.plural ?? "", kind: unit?.kind ?? "volume" },
        "editor@example.test",
      );
    }
  });
});
