import { env, exports } from "cloudflare:workers";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "./app.ts";
import { hashInviteCode } from "./auth/invite-code.ts";

const base = "http://localhost:5173";
const picnic = "https://storefront-prod.nl.picnicinternational.com/api/15";
let cookie = "";

function call(method: string, path: string, body?: unknown) {
  return exports.default.fetch(`${base}${path}`, {
    method,
    headers: { origin: base, "content-type": "application/json", cookie },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

interface PicnicCall {
  url: string;
  method: string;
  headers: Headers;
  body: string;
}

type Answer = (request: PicnicCall) => Response | Promise<Response>;

/** Fakes Picnic: each path answers with its handler; every call is recorded. */
function fakePicnic(answers: Record<string, Answer>) {
  const calls: PicnicCall[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input as RequestInfo, init);
    const recorded = {
      url: request.url,
      method: request.method,
      headers: request.headers,
      body: await request.text(),
    };
    calls.push(recorded);
    const path = `${request.method} ${request.url.replace(picnic, "")}`;
    const answer = answers[path];
    if (!answer) throw new Error(`Unexpected Picnic call ${path}`);
    return answer(recorded);
  });
  return calls;
}

const withKey = (key: string, body: unknown = {}, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "x-picnic-auth": key },
  });

const user = () =>
  Response.json({ user_id: "u1", firstname: "Test", contact_email: "huis@example.test" });

const loginWithout2fa: Record<string, Answer> = {
  "POST /user/login": () =>
    withKey("key-1", { user_id: "u1", second_factor_authentication_required: false }),
  "GET /user": user,
};

const md5 = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest("MD5", new TextEncoder().encode(text)))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashInviteCode("picnic-tests-1"), "editor@example.test", "2999-01-01T00:00:00.000Z")
    .run();
  const response = await exports.default.fetch(`${base}/api/auth/invite/redeem`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ code: "picnic-tests-1" }),
  });
  cookie =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
  await env.DB.prepare('UPDATE "user" SET name = ? WHERE email = ?')
    .bind("Dirk", "editor@example.test")
    .run();
});

beforeEach(async () => {
  await env.DB.exec("DELETE FROM picnic_link");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Picnic access", () => {
  it("is private: anonymous visitors get 401 everywhere", async () => {
    const anonymous = (method: string, path: string, body?: unknown) =>
      exports.default.fetch(`${base}${path}`, {
        method,
        headers: { origin: base, "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    expect((await anonymous("GET", "/api/menu/picnic")).status).toBe(401);
    expect(
      (await anonymous("POST", "/api/menu/picnic/login", { email: "a@b.nl", password: "x" }))
        .status,
    ).toBe(401);
    expect((await anonymous("POST", "/api/menu/picnic/code", { code: "123456" })).status).toBe(401);
    expect((await anonymous("POST", "/api/menu/picnic/check")).status).toBe(401);
    expect((await anonymous("DELETE", "/api/menu/picnic")).status).toBe(401);
  });

  it("refuses writes from another origin and is never cached", async () => {
    const response = await exports.default.fetch(`${base}/api/menu/picnic/login`, {
      method: "POST",
      headers: { origin: "https://evil.example", "content-type": "application/json", cookie },
      body: JSON.stringify({ email: "a@b.nl", password: "x" }),
    });
    expect(response.status).toBe(403);
    expect((await call("GET", "/api/menu/picnic")).headers.get("cache-control")).toBe(
      "private, no-store",
    );
  });

  it("is off with the kill switch, and without the key secret", async () => {
    const calls = fakePicnic(loginWithout2fa);
    for (const off of [
      { PICNIC_ENABLED: "false" },
      { PICNIC_ENABLED: "true", PICNIC_KEY_SECRET: "" },
    ]) {
      const request = (method: string, path: string, body?: unknown) =>
        app.request(
          `${base}${path}`,
          {
            method,
            headers: { origin: base, "content-type": "application/json", cookie },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          },
          { ...env, ...off },
        );
      expect(await (await request("GET", "/api/menu/picnic")).json()).toMatchObject({
        enabled: false,
      });
      const login = await request("POST", "/api/menu/picnic/login", {
        email: "huis@example.test",
        password: "geheim",
      });
      expect(login.status).toBe(503);
      expect(((await login.json()) as { error: string }).error).toBe("Picnic staat uit.");
      expect((await request("POST", "/api/menu/picnic/check")).status).toBe(503);
      expect((await request("DELETE", "/api/menu/picnic")).status).toBe(503);
    }
    expect(calls).toHaveLength(0);
  });
});

describe("linking the household's Picnic account", () => {
  it("starts unlinked", async () => {
    expect(await (await call("GET", "/api/menu/picnic")).json()).toEqual({
      enabled: true,
      state: "unlinked",
      email: null,
      linkedBy: null,
      linkedAt: null,
    });
  });

  it("links without a code, keeps only the encrypted key and shows who linked it", async () => {
    const calls = fakePicnic(loginWithout2fa);

    const response = await call("POST", "/api/menu/picnic/login", {
      email: " Huis@Example.test ",
      password: "geheim wachtwoord",
    });

    expect(response.status).toBe(200);
    const status = (await response.json()) as Record<string, unknown>;
    expect(status).toMatchObject({
      enabled: true,
      state: "linked",
      email: "huis@example.test",
      linkedBy: "Dirk",
    });
    expect(typeof status.linkedAt).toBe("string");
    expect(JSON.stringify(status)).not.toContain("key-1");

    const login = calls[0];
    expect(login?.url).toBe(`${picnic}/user/login`);
    expect(JSON.parse(login?.body ?? "{}")).toEqual({
      key: "huis@example.test",
      secret: await md5("geheim wachtwoord"),
      client_id: 30100,
    });
    expect(login?.headers.get("x-picnic-auth")).toBeNull();
    expect(calls[1]?.headers.get("x-picnic-auth")).toBe("key-1");

    const row = await env.DB.prepare("SELECT * FROM picnic_link").first<Record<string, unknown>>();
    const stored = JSON.stringify(row);
    expect(stored).not.toContain("key-1");
    expect(stored).not.toContain("geheim");
    expect(stored).not.toContain(await md5("geheim wachtwoord"));
    expect(row).toMatchObject({ state: "linked", linked_by: "editor@example.test" });

    expect(await (await call("GET", "/api/menu/picnic")).json()).toMatchObject({
      state: "linked",
      email: "huis@example.test",
    });
  });

  it("asks for the SMS code when Picnic wants one, and links with the new key", async () => {
    const calls = fakePicnic({
      "POST /user/login": () =>
        withKey("key-pre", { user_id: "u1", second_factor_authentication_required: true }),
      "POST /user/2fa/generate": () => new Response(null, { status: 204 }),
      "POST /user/2fa/verify": (request) =>
        JSON.parse(request.body).otp === "123456"
          ? withKey("key-final", null, 204)
          : Response.json({ error: { code: "OTP_NOT_VALID", message: "x" } }, { status: 400 }),
      "GET /user": user,
    });

    const login = await call("POST", "/api/menu/picnic/login", {
      email: "huis@example.test",
      password: "geheim",
    });
    expect(await login.json()).toMatchObject({ state: "code", email: null });
    const generate = calls.find((request) => request.url.endsWith("/user/2fa/generate"));
    expect(JSON.parse(generate?.body ?? "{}")).toEqual({ channel: "SMS" });
    expect(generate?.headers.get("x-picnic-auth")).toBe("key-pre");
    expect(generate?.headers.get("x-picnic-did")).toMatch(/^[0-9A-F]{16}$/);
    expect(await (await call("GET", "/api/menu/picnic")).json()).toMatchObject({ state: "code" });

    const wrong = await call("POST", "/api/menu/picnic/code", { code: "000000" });
    expect(wrong.status).toBe(400);
    expect(((await wrong.json()) as { error: string }).error).toBe("Die code klopt niet.");

    const right = await call("POST", "/api/menu/picnic/code", { code: "123456" });
    expect(await right.json()).toMatchObject({ state: "linked", email: "huis@example.test" });
    expect(calls.at(-1)?.headers.get("x-picnic-auth")).toBe("key-final");
    expect(calls.at(-1)?.headers.get("x-picnic-did")).toBe(generate?.headers.get("x-picnic-did"));
  });

  it("refuses a code without a login waiting for one, or after ten minutes", async () => {
    fakePicnic({
      "POST /user/login": () =>
        withKey("key-pre", { user_id: "u1", second_factor_authentication_required: true }),
      "POST /user/2fa/generate": () => new Response(null, { status: 204 }),
    });
    expect((await call("POST", "/api/menu/picnic/code", { code: "123456" })).status).toBe(409);

    await call("POST", "/api/menu/picnic/login", { email: "huis@example.test", password: "x" });
    await env.DB.exec("UPDATE picnic_link SET pending_until = '2000-01-01T00:00:00.000Z'");
    const late = await call("POST", "/api/menu/picnic/code", { code: "123456" });
    expect(late.status).toBe(409);
    expect(((await late.json()) as { error: string }).error).toBe(
      "De code is verlopen. Log opnieuw in bij Picnic.",
    );
    expect(await (await call("GET", "/api/menu/picnic")).json()).toMatchObject({
      state: "unlinked",
    });
  });

  it("drops a waiting login that Picnic no longer takes while checking the code", async () => {
    for (const status of [401, 403]) {
      fakePicnic({
        "POST /user/login": () =>
          withKey("key-pre", { user_id: "u1", second_factor_authentication_required: true }),
        "POST /user/2fa/generate": () => new Response(null, { status: 204 }),
        "POST /user/2fa/verify": () => Response.json({ error: { code: "AUTH_ERROR" } }, { status }),
      });
      await call("POST", "/api/menu/picnic/login", { email: "huis@example.test", password: "x" });

      const response = await call("POST", "/api/menu/picnic/code", { code: "123456" });

      expect(response.status).toBe(409);
      expect(((await response.json()) as { error: string }).error).toBe(
        "De code is verlopen. Log opnieuw in bij Picnic.",
      );
      expect(await (await call("GET", "/api/menu/picnic")).json()).toMatchObject({
        state: "unlinked",
      });
      expect(await env.DB.prepare("SELECT count(*) AS n FROM picnic_link").first("n")).toBe(0);
      vi.restoreAllMocks();
    }
  });

  it("refuses a second account while one is linked", async () => {
    fakePicnic(loginWithout2fa);
    await call("POST", "/api/menu/picnic/login", { email: "huis@example.test", password: "x" });

    const again = await call("POST", "/api/menu/picnic/login", {
      email: "ander@example.test",
      password: "y",
    });

    expect(again.status).toBe(409);
  });

  it("explains Picnic's failures in plain words and stores nothing", async () => {
    const cases: [Answer, number, string][] = [
      [
        () => Response.json({ error: { code: "AUTH_INVALID_CRED" } }, { status: 401 }),
        400,
        "Het e-mailadres of wachtwoord klopt niet.",
      ],
      [
        () => new Response("<html><body>blocked</body></html>", { status: 403 }),
        502,
        "Picnic laat ons nu even niet binnen. Probeer het later nog eens.",
      ],
      [
        () => new Response("oops", { status: 500 }),
        502,
        "Picnic doet het nu niet. Probeer het later nog eens.",
      ],
      [
        () => {
          throw new TypeError("network down");
        },
        502,
        "Picnic doet het nu niet. Probeer het later nog eens.",
      ],
      [() => withKey("", {}), 502, "Picnic doet het nu niet. Probeer het later nog eens."],
    ];
    const errors = vi.spyOn(console, "error");
    for (const [answer, status, message] of cases) {
      fakePicnic({ "POST /user/login": answer });
      const response = await call("POST", "/api/menu/picnic/login", {
        email: "huis@example.test",
        password: "geheim",
      });
      expect(response.status).toBe(status);
      expect(((await response.json()) as { error: string }).error).toBe(message);
      vi.restoreAllMocks();
    }
    expect(errors).not.toHaveBeenCalled();
    expect(await env.DB.prepare("SELECT count(*) AS n FROM picnic_link").first("n")).toBe(0);
  });

  it("checks the link by reading the user, and notices an expired key", async () => {
    fakePicnic(loginWithout2fa);
    await call("POST", "/api/menu/picnic/login", { email: "huis@example.test", password: "x" });
    vi.restoreAllMocks();

    const ok = fakePicnic({ "GET /user": user });
    expect(await (await call("POST", "/api/menu/picnic/check")).json()).toMatchObject({
      state: "linked",
    });
    expect(ok[0]?.headers.get("x-picnic-auth")).toBe("key-1");
    vi.restoreAllMocks();

    fakePicnic({
      "GET /user": () => Response.json({ error: { code: "AUTH_ERROR" } }, { status: 401 }),
    });
    expect(await (await call("POST", "/api/menu/picnic/check")).json()).toMatchObject({
      state: "expired",
      email: "huis@example.test",
    });
    const row = await env.DB.prepare("SELECT auth_key FROM picnic_link").first("auth_key");
    expect(row).toBeNull();
  });

  it("keeps a new link made while an older key was being checked", async () => {
    fakePicnic(loginWithout2fa);
    await call("POST", "/api/menu/picnic/login", { email: "huis@example.test", password: "x" });
    vi.restoreAllMocks();
    const relinked = await env.DB.prepare("SELECT auth_key, auth_iv FROM picnic_link").first<{
      auth_key: string;
      auth_iv: string;
    }>();

    // While Picnic answers the check of the old key, another editor links again.
    fakePicnic({
      "GET /user": async () => {
        await env.DB.prepare(
          "UPDATE picnic_link SET auth_key = 'bmlldXc=', auth_iv = ?, linked_at = '2027-01-01T00:00:00.000Z'",
        )
          .bind(relinked?.auth_iv ?? "")
          .run();
        return Response.json({ error: { code: "AUTH_ERROR" } }, { status: 401 });
      },
    });
    const response = await call("POST", "/api/menu/picnic/check");

    expect(await response.json()).toMatchObject({ state: "linked" });
    const row = await env.DB.prepare("SELECT state, auth_key FROM picnic_link").first();
    expect(row).toEqual({ state: "linked", auth_key: "bmlldXc=" });
  });

  it("unlinks: logs out at Picnic and deletes the key, also when Picnic does not answer", async () => {
    fakePicnic(loginWithout2fa);
    await call("POST", "/api/menu/picnic/login", { email: "huis@example.test", password: "x" });
    vi.restoreAllMocks();

    const calls = fakePicnic({ "POST /user/logout": () => new Response(null, { status: 204 }) });
    const response = await call("DELETE", "/api/menu/picnic");
    expect(await response.json()).toMatchObject({ state: "unlinked", email: null });
    expect(calls[0]?.headers.get("x-picnic-auth")).toBe("key-1");
    expect(await env.DB.prepare("SELECT count(*) AS n FROM picnic_link").first("n")).toBe(0);
    vi.restoreAllMocks();

    fakePicnic(loginWithout2fa);
    await call("POST", "/api/menu/picnic/login", { email: "huis@example.test", password: "x" });
    vi.restoreAllMocks();
    fakePicnic({
      "POST /user/logout": () => {
        throw new TypeError("network down");
      },
    });
    expect((await call("DELETE", "/api/menu/picnic")).status).toBe(200);
    expect(await env.DB.prepare("SELECT count(*) AS n FROM picnic_link").first("n")).toBe(0);
  });

  it("validates the login and the code", async () => {
    expect(
      (await call("POST", "/api/menu/picnic/login", { email: "geen-adres", password: "x" })).status,
    ).toBe(400);
    expect(
      (await call("POST", "/api/menu/picnic/login", { email: "a@b.nl", password: "" })).status,
    ).toBe(400);
    expect((await call("POST", "/api/menu/picnic/code", { code: "abc" })).status).toBe(400);
  });

  it("never calls Picnic's checkout or payment", async () => {
    const source = Object.values(
      import.meta.glob("./picnic/*.ts", { query: "?raw", import: "default", eager: true }),
    ).join("\n");
    expect(source).toContain("/user/login");
    expect(source).not.toMatch(/checkout|payment/i);
  });
});
