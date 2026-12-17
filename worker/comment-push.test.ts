import { env, exports } from "cloudflare:workers";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import { hashInviteCode } from "./auth/invite-code.ts";
import { commentNotice, commentRecipients } from "./comment-push.ts";
import { insertRecipe } from "./db/recipes.ts";

const base = "http://localhost:5173";
const cookies: Record<string, string> = {};
const users: Record<string, string> = {};

function call(method: string, path: string, body?: unknown, as = "first") {
  return exports.default.fetch(`${base}${path}`, {
    method,
    headers: { origin: base, "content-type": "application/json", cookie: cookies[as] ?? "" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function login(name: string, code: string, email: string) {
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashInviteCode(code), email, "2999-01-01T00:00:00.000Z")
    .run();
  const response = await exports.default.fetch(`${base}/api/auth/invite/redeem`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ code }),
  });
  cookies[name] =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
  users[name] =
    (
      await env.DB.prepare('SELECT id FROM "user" WHERE lower(email) = ?')
        .bind(email.toLowerCase())
        .first<{ id: string }>()
    )?.id ?? "";
}

async function device(user: string, endpoint: string, commentsOn = 1) {
  await env.DB.prepare(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, mode, hour, comments_on)
     VALUES (?, ?, 'p', 'a', 'evening', 20, ?)`,
  )
    .bind(users[user], endpoint, commentsOn)
    .run();
}

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await login("first", "comment-push-1", "editor@example.test");
  await login("second", "comment-push-2", "partner@example.test");
});

beforeEach(async () => {
  await env.DB.exec("DELETE FROM push_subscriptions");
  await env.DB.exec("DELETE FROM recipes");
  for (const recipe of fixtureRecipes) await insertRecipe(env.DB, recipe);
});

describe("push for a new comment", () => {
  it("goes to the other editors' devices with the switch on, never to the writer", async () => {
    await device("first", "https://push.example/writer-phone");
    await device("second", "https://push.example/phone");
    await device("second", "https://push.example/tablet");
    await device("second", "https://push.example/muted", 0);

    const recipients = await commentRecipients(env, users.first ?? "");
    expect(recipients.map((item) => item.endpoint).sort()).toEqual([
      "https://push.example/phone",
      "https://push.example/tablet",
    ]);
  });

  it("skips the devices of someone who is no longer an editor", async () => {
    await env.DB.prepare(
      `INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
       VALUES ('former-editor', 'Former', 'former@example.test', 1, 0, 0) ON CONFLICT DO NOTHING`,
    ).run();
    users.former = "former-editor";
    await device("former", "https://push.example/former");
    await device("second", "https://push.example/phone");

    expect((await commentRecipients(env, users.first ?? "")).map((item) => item.endpoint)).toEqual([
      "https://push.example/phone",
    ]);
  });

  it("is on for a device that was subscribed before the switch existed", async () => {
    await env.DB.prepare(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, mode, hour)
       VALUES (?, 'https://push.example/old', 'p', 'a', 'evening', 20)`,
    )
      .bind(users.second)
      .run();

    expect((await commentRecipients(env, users.first ?? "")).map((item) => item.endpoint)).toEqual([
      "https://push.example/old",
    ]);
  });

  it("says who wrote at which recipe, with the reaction and the start of the text", () => {
    const long = `${"Heel lekker, ".repeat(10)}einde.`;
    const notice = commentNotice({
      author: "Sam",
      title: "Linzencurry",
      slug: "linzencurry",
      reaction: "😋",
      text: long,
    });

    expect(notice.title).toBe("Sam schreef bij Linzencurry");
    expect(notice.body.startsWith("😋 Heel lekker,")).toBe(true);
    expect(notice.body.length).toBeLessThanOrEqual(84);
    expect(notice.body.endsWith("…")).toBe(true);
    expect(notice.url).toBe("/recept/linzencurry#opmerkingen");
    expect(
      commentNotice({ author: "Sam", title: "X", slug: "x", reaction: null, text: "Kort." }).body,
    ).toBe("Kort.");
  });

  it("never breaks saving the comment, also when push cannot be sent", async () => {
    await device("second", "https://push.example/phone");

    const response = await call("POST", "/api/edit/recipes/linzencurry/comments", {
      eatenOn: "2026-12-10",
      reaction: null,
      text: "Opgeslagen, ook zonder push.",
    });
    expect(response.status).toBe(201);
  });
});
