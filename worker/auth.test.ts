import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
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

    expect((await redeem("first-code-123")).status).toBe(400);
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

describe("edit routes", () => {
  it("need a session", async () => {
    const response = await request("/api/edit/recipes", { method: "POST", body: "{}" });

    expect(response.status).toBe(401);
  });

  it("let an editor through", async () => {
    await createInvite("editor-code-1", "editor@example.test");
    const cookie = sessionCookie(await redeem("editor-code-1"));

    const response = await request("/api/edit/recipes", {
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
