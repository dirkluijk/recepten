import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { app } from "./app.ts";
import { authOrigin, authSecret, isLocalKey } from "./auth/auth.ts";
import { hashInviteCode } from "./auth/invite-code.ts";

const base = "http://localhost:5173";
const day = 24 * 60 * 60 * 1000;

function request(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (init.method === "POST") {
    headers.set("origin", base);
    headers.set("content-type", "application/json");
  }
  return exports.default.fetch(`${base}${path}`, { ...init, headers });
}

async function createInvite(code: string, email: string, expiresInMs = day) {
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashInviteCode(code), email, new Date(Date.now() + expiresInMs).toISOString())
    .run();
}

async function redeem(code: string) {
  return request("/api/auth/invite/redeem", { method: "POST", body: JSON.stringify({ code }) });
}

async function addPasskey(email: string, id: string) {
  await env.DB.prepare(
    `INSERT INTO passkey (id, "publicKey", "userId", "credentialID", counter, "deviceType", "backedUp", "createdAt")
     SELECT ?, 'key', id, ?, 0, 'singleDevice', 0, ? FROM "user" WHERE email = ?`,
  )
    .bind(id, `credential-${id}`, Date.now(), email)
    .run();
}

async function ageSessions(days: number) {
  await env.DB.prepare('UPDATE "session" SET "createdAt" = ?')
    .bind(Date.now() - days * day)
    .run();
}

function sessionCookie(response: Response): string {
  const cookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith("better-auth.session_token="));
  if (!cookie) throw new Error("no session cookie");
  return cookie.split(";")[0] ?? "";
}

beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM invites"),
    env.DB.prepare("DELETE FROM passkey"),
    env.DB.prepare('DELETE FROM "session"'),
    env.DB.prepare('DELETE FROM "user"'),
  ]);
});

describe("invites", () => {
  it("signs an editor in once and creates the user", async () => {
    await createInvite("first-code-123", "Editor@Example.test");

    const response = await redeem("first-code-123");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      user: { email: "editor@example.test", name: "editor" },
    });

    const session = await request("/api/auth/get-session", {
      headers: { cookie: sessionCookie(response) },
    });
    const body = (await session.json()) as {
      user: { email: string };
      session: { expiresAt: string };
    };
    expect(body.user.email).toBe("editor@example.test");
    const expiresIn = new Date(body.session.expiresAt).getTime() - Date.now();
    expect(expiresIn).toBeGreaterThan(364 * day);
  });

  it("stays usable until the editor has a passkey, then stops working", async () => {
    await createInvite("retry-code-12", "editor@example.test");
    expect((await redeem("retry-code-12")).status).toBe(200);
    expect((await redeem("retry-code-12")).status).toBe(200);

    await addPasskey("editor@example.test", "first");

    expect((await redeem("retry-code-12")).status).toBe(400);
  });

  it("rejects unknown and expired codes", async () => {
    await createInvite("expired-code-1", "editor@example.test", -1000);

    expect((await redeem("expired-code-1")).status).toBe(400);
    expect((await redeem("never-issued-1")).status).toBe(400);
  });

  it("rejects an invite for someone who is not an editor", async () => {
    await createInvite("stranger-code", "stranger@example.test");

    expect((await redeem("stranger-code")).status).toBe(400);
    const users = await env.DB.prepare('SELECT count(*) AS n FROM "user"').first<{ n: number }>();
    expect(users?.n).toBe(0);
  });
});

describe("sessions", () => {
  it("slide forward when they are used after a day", async () => {
    await createInvite("slide-code-12", "partner@example.test");
    const cookie = sessionCookie(await redeem("slide-code-12"));
    await env.DB.prepare('UPDATE "session" SET "expiresAt" = ?, "updatedAt" = ?')
      .bind(Date.now() + 300 * day, Date.now() - 65 * day)
      .run();

    const response = await request("/api/auth/get-session", { headers: { cookie } });
    const body = (await response.json()) as { session: { expiresAt: string } };

    expect(new Date(body.session.expiresAt).getTime() - Date.now()).toBeGreaterThan(364 * day);
  });
});

describe("passkeys", () => {
  it("can be registered with a fresh session only", async () => {
    await createInvite("fresh-code-12", "editor@example.test");
    const cookie = sessionCookie(await redeem("fresh-code-12"));
    const options = () =>
      request("/api/auth/passkey/generate-register-options", { headers: { cookie } });

    expect((await options()).status).toBe(200);

    await ageSessions(2);
    const stale = await options();
    expect(stale.status).toBe(403);
    expect(((await stale.json()) as { code: string }).code).toBe("SESSION_NOT_FRESH");
  });

  it("keep at least one per editor", async () => {
    await createInvite("delete-code-1", "editor@example.test");
    const cookie = sessionCookie(await redeem("delete-code-1"));
    await addPasskey("editor@example.test", "one");
    const remove = (id: string) =>
      request("/api/auth/editor/delete-passkey", {
        method: "POST",
        body: JSON.stringify({ id }),
        headers: { cookie },
      });

    const last = await remove("one");
    expect(last.status).toBe(403);
    expect(((await last.json()) as { code: string }).code).toBe("LAST_PASSKEY");

    await addPasskey("editor@example.test", "two");
    expect((await remove("one")).status).toBe(200);
    expect((await remove("one")).status).toBe(404);
  });

  it("never lose the last one to simultaneous deletes", async () => {
    await createInvite("race-code-123", "editor@example.test");
    const cookie = sessionCookie(await redeem("race-code-123"));
    await addPasskey("editor@example.test", "a");
    await addPasskey("editor@example.test", "b");
    const remove = (id: string) =>
      request("/api/auth/editor/delete-passkey", {
        method: "POST",
        body: JSON.stringify({ id }),
        headers: { cookie },
      });

    const statuses = (await Promise.all([remove("a"), remove("b")])).map((r) => r.status).sort();

    expect(statuses).toEqual([200, 403]);
    const left = await env.DB.prepare("SELECT count(*) AS n FROM passkey").first<{ n: number }>();
    expect(left?.n).toBe(1);
  });

  it("can only be deleted through the guarded endpoint", async () => {
    await createInvite("plugin-code-1", "editor@example.test");
    const cookie = sessionCookie(await redeem("plugin-code-1"));
    await addPasskey("editor@example.test", "x");
    await addPasskey("editor@example.test", "y");

    const response = await request("/api/auth/passkey/delete-passkey", {
      method: "POST",
      body: JSON.stringify({ id: "x" }),
      headers: { cookie },
    });

    expect(response.status).toBe(404);
  });
});

describe("hosts", () => {
  it("refuse login and editing anywhere but the app host and local development", async () => {
    for (const path of ["/api/auth/get-session", "/api/edit/recipes"]) {
      const response = await exports.default.fetch(`https://elders.example${path}`);
      expect(response.status).toBe(404);
    }
    expect((await request("/api/auth/get-session")).status).toBe(200);
  });

  it("use https://APP_HOST as the origin on the app host", () => {
    const appEnv = { APP_HOST: "recepten.dirkluijk.nl" } as const;

    expect(authOrigin(appEnv, new Request("http://recepten.dirkluijk.nl/api/auth/x")).origin).toBe(
      "https://recepten.dirkluijk.nl",
    );
    expect(authOrigin(appEnv, new Request("http://localhost:5173/api/auth/x")).origin).toBe(
      "http://localhost:5173",
    );
    expect(() => authOrigin(appEnv, new Request("https://elders.example/api/auth/x"))).toThrow();
  });
});

describe("configuration", () => {
  it("refuses a missing or short secret", () => {
    expect(() => authSecret({ BETTER_AUTH_SECRET: "" })).toThrow();
    expect(() => authSecret({ BETTER_AUTH_SECRET: "too-short" })).toThrow();
    expect(authSecret({ BETTER_AUTH_SECRET: "x".repeat(32) })).toHaveLength(32);
  });

  it("answers 500 instead of running auth without a secret", async () => {
    const response = await app.fetch(
      new Request(`${base}/api/auth/get-session`),
      { ...env, BETTER_AUTH_SECRET: "" },
      {
        waitUntil: () => {},
        passThroughOnException: () => {},
        props: {},
      } as unknown as ExecutionContext,
    );

    expect(response.status).toBe(500);
  });
});

describe("rate limiting", () => {
  it("leaves local requests alone", () => {
    expect(isLocalKey("127.0.0.1|/get-session")).toBe(true);
    expect(isLocalKey("::1|/get-session")).toBe(true);
    expect(isLocalKey("no-trusted-ip|/get-session")).toBe(true);
    expect(isLocalKey("203.0.113.9|/get-session")).toBe(false);
    expect(isLocalKey("2001:db8::|/get-session")).toBe(false);
  });

  it("slows down repeated calls to auth endpoints", async () => {
    // The binding allows 30 calls a minute (wrangler.jsonc) in windows aligned to the wall
    // clock, which the test cannot fix: Miniflare counts in a Durable Object with the real time.
    // 40 calls could straddle a minute boundary as 20 + 20 and never hit the limit. 61 calls take
    // well under a minute, so they span at most two windows and one of them gets at least 31.
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 61 && !statuses.includes(429); attempt++) {
      const response = await request("/api/auth/passkey/generate-authenticate-options", {
        headers: { "cf-connecting-ip": "203.0.113.9" },
      });
      statuses.push(response.status);
    }

    expect(statuses).toContain(429);
    expect(statuses.filter((status) => status === 200).length).toBeGreaterThanOrEqual(30);
  });
});

describe("edit routes", () => {
  it("need a session", async () => {
    const response = await request("/api/edit/recipes", { method: "POST", body: "{}" });

    expect(response.status).toBe(401);
  });

  it("refuse writes from another origin", async () => {
    await createInvite("origin-code-1", "editor@example.test");
    const cookie = sessionCookie(await redeem("origin-code-1"));

    const crossSite = await exports.default.fetch(`${base}/api/edit/recipes`, {
      method: "POST",
      body: "{}",
      headers: { cookie, origin: "https://elders.dirkluijk.nl" },
    });
    const noOrigin = await exports.default.fetch(`${base}/api/edit/recipes`, {
      method: "POST",
      body: "{}",
      headers: { cookie },
    });

    expect(crossSite.status).toBe(403);
    expect(noOrigin.status).toBe(403);
  });

  it("let an editor through", async () => {
    await createInvite("editor-code-1", "editor@example.test");
    const cookie = sessionCookie(await redeem("editor-code-1"));

    const response = await request("/api/edit/nothing-here", {
      method: "POST",
      body: "{}",
      headers: { cookie },
    });

    expect(response.status).toBe(404);
  });

  it("leave the public reads open", async () => {
    expect((await request("/api/recipes")).status).toBe(200);
  });
});
