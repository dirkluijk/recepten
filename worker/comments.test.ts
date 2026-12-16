import { env, exports } from "cloudflare:workers";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import { hashInviteCode } from "./auth/invite-code.ts";
import { insertRecipe } from "./db/recipes.ts";

const base = "http://localhost:5173";
const cookies: Record<string, string> = {};

function call(method: string, path: string, body?: unknown, as: string | null = "first") {
  return exports.default.fetch(`${base}${path}`, {
    method,
    headers: {
      origin: base,
      "content-type": "application/json",
      ...(as ? { cookie: cookies[as] ?? "" } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function login(code: string, email: string) {
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashInviteCode(code), email, "2999-01-01T00:00:00.000Z")
    .run();
  const response = await call("POST", "/api/auth/invite/redeem", { code }, null);
  return (
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? ""
  );
}

interface Comment {
  id: number;
  eatenOn: string;
  reaction: string | null;
  text: string;
  visibility: string;
  author: string;
  mine: boolean;
}

const comments = async (as = "first") =>
  (await (
    await call("GET", "/api/edit/recipes/linzencurry/comments", undefined, as)
  ).json()) as Comment[];

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  cookies.first = await login("comments-1", "editor@example.test");
  cookies.second = await login("comments-2", "partner@example.test");
});

beforeEach(async () => {
  await env.DB.exec("DELETE FROM recipes");
  for (const recipe of fixtureRecipes) await insertRecipe(env.DB, recipe);
});

describe("recipe comments", () => {
  it("are added and listed for editors, newest meal first, with the author's first name", async () => {
    expect(
      (
        await call("POST", "/api/edit/recipes/linzencurry/comments", {
          eatenOn: "2026-12-10",
          reaction: "😋",
          text: "Lekker met extra limoen.",
        })
      ).status,
    ).toBe(201);
    await call(
      "POST",
      "/api/edit/recipes/linzencurry/comments",
      { eatenOn: "2026-12-14", reaction: null, text: "Minder chili." },
      "second",
    );

    const list = await comments();
    expect(list.map((item) => [item.eatenOn, item.reaction, item.text, item.mine])).toEqual([
      ["2026-12-14", null, "Minder chili.", false],
      ["2026-12-10", "😋", "Lekker met extra limoen.", true],
    ]);
    expect(list[1]?.author).toBeTruthy();
    expect(list[1]?.author).not.toContain("@");
    expect(list[1]?.visibility).toBe("private");
  });

  it("are edited and deleted by their author only", async () => {
    const { id } = (await (
      await call("POST", "/api/edit/recipes/linzencurry/comments", {
        eatenOn: "2026-12-10",
        reaction: null,
        text: "Eerste keer.",
      })
    ).json()) as { id: number };

    const other = { eatenOn: "2026-12-11", reaction: "👍", text: "Aangepast." };
    expect((await call("PUT", `/api/edit/comments/${id}`, other, "second")).status).toBe(403);
    expect((await call("DELETE", `/api/edit/comments/${id}`, undefined, "second")).status).toBe(
      403,
    );

    expect((await call("PUT", `/api/edit/comments/${id}`, other)).status).toBe(200);
    expect((await comments())[0]).toMatchObject({
      eatenOn: "2026-12-11",
      reaction: "👍",
      text: "Aangepast.",
    });

    expect((await call("DELETE", `/api/edit/comments/${id}`)).status).toBe(204);
    expect(await comments()).toEqual([]);
    expect((await call("DELETE", `/api/edit/comments/${id}`)).status).toBe(404);
  });

  it.each([
    [
      "a public comment, for now",
      { eatenOn: "2026-12-10", reaction: null, text: "x", visibility: "public" },
    ],
    ["an unknown reaction", { eatenOn: "2026-12-10", reaction: "🍕", text: "x" }],
    ["a date that is not a date", { eatenOn: "10-12-2026", reaction: null, text: "x" }],
    ["no text", { eatenOn: "2026-12-10", reaction: "😋", text: "  " }],
  ])("refuse %s", async (_, body) => {
    expect((await call("POST", "/api/edit/recipes/linzencurry/comments", body)).status).toBe(400);
  });

  it("stay when their recipe is deleted, without showing up anywhere", async () => {
    await call("POST", "/api/edit/recipes/linzencurry/comments", {
      eatenOn: "2026-12-10",
      reaction: null,
      text: "Bewaard.",
    });
    await call("DELETE", "/api/edit/recipes/linzencurry");

    const row = await env.DB.prepare(
      "SELECT recipe_id, slug FROM recipe_comments WHERE text = 'Bewaard.'",
    ).first<{ recipe_id: number | null; slug: string }>();
    expect(row).toEqual({ recipe_id: null, slug: "linzencurry" });
    expect((await call("GET", "/api/edit/recipes/linzencurry/comments")).status).toBe(404);
  });

  it("answer 404 for a recipe that does not exist", async () => {
    expect((await call("GET", "/api/edit/recipes/bestaat-niet/comments")).status).toBe(404);
  });

  it("are for editors only and stay out of the public recipe responses", async () => {
    await call("POST", "/api/edit/recipes/linzencurry/comments", {
      eatenOn: "2026-12-10",
      reaction: null,
      text: "Geheime opmerking.",
    });

    expect(
      (await call("GET", "/api/edit/recipes/linzencurry/comments", undefined, null)).status,
    ).toBe(401);
    expect(
      (
        await call(
          "POST",
          "/api/edit/recipes/linzencurry/comments",
          { eatenOn: "2026-12-10", reaction: null, text: "x" },
          null,
        )
      ).status,
    ).toBe(401);
    const one = await (await call("GET", "/api/recipes/linzencurry", undefined, null)).text();
    const all = await (await call("GET", "/api/recipes", undefined, null)).text();
    for (const body of [one, all]) expect(body).not.toContain("Geheime opmerking");
  });
});
