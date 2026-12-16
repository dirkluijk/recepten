import { env, exports } from "cloudflare:workers";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hashInviteCode } from "./auth/invite-code.ts";
import worker from "./index.ts";

const base = "http://localhost:5173";
const cookies: Record<string, string> = {};

const endpoint = "https://fcm.googleapis.com/fcm/send/device-one";
// A real P-256 public key and auth secret, as a browser would hand them out.
const keys = {
  p256dh: "BDPYzZ5rXP6brJLJbphYTe95k9ctX_Xu-luqc_NzcEq9IhSMpSRjeE6cTju4GCqhwOOEjmJfEXlSZkwK7Q9daAM",
  auth: "c2VjcmV0LWF1dGgtMTIzNA",
};
const device = (overrides: Record<string, unknown> = {}) => ({
  subscription: { endpoint, keys },
  mode: "evening",
  hour: 20,
  ...overrides,
});

function call(
  who: "editor" | "partner" | null,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
) {
  return exports.default.fetch(`${base}${path}`, {
    method,
    headers: {
      origin: base,
      "content-type": "application/json",
      ...(who ? { cookie: cookies[who] ?? "" } : {}),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function logIn(who: "editor" | "partner", email: string) {
  const code = `push-tests-${who}`;
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashInviteCode(code), email, "2999-01-01T00:00:00.000Z")
    .run();
  const response = await exports.default.fetch(`${base}/api/auth/invite/redeem`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ code }),
  });
  cookies[who] =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
}

const rows = async () =>
  (
    await env.DB.prepare(
      "SELECT endpoint, p256dh, auth, mode, hour, last_sent_at FROM push_subscriptions ORDER BY id",
    ).all()
  ).results;

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await logIn("editor", "editor@example.test");
  await logIn("partner", "partner@example.test");
});

beforeEach(async () => {
  await env.DB.exec("DELETE FROM push_subscriptions");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("push access", () => {
  it("is editor-only for every route", async () => {
    for (const [method, path, body] of [
      ["GET", "/api/push/key", undefined],
      ["PUT", "/api/push/devices", device()],
      ["POST", "/api/push/devices/find", { endpoint }],
      ["DELETE", "/api/push/devices", { endpoint }],
      ["POST", "/api/push/devices/test", { endpoint }],
    ] as const) {
      const response = await call(null, method, path, body);
      expect(response.status, `${method} ${path}`).toBe(401);
    }
  });

  it("refuses writes from another origin and is never cached", async () => {
    const response = await call("editor", "PUT", "/api/push/devices", device(), {
      origin: "https://evil.example.test",
    });
    expect(response.status).toBe(403);
    const key = await call("editor", "GET", "/api/push/key");
    expect(key.headers.get("cache-control")).toBe("private, no-store");
  });
});

describe("push without a VAPID key", () => {
  it("answers 503 on every route instead of half working", async () => {
    for (const key of ["", "  ", undefined]) {
      const response = await worker.fetch(
        new Request(`${base}/api/push/key`, { headers: { cookie: cookies.editor ?? "" } }),
        { ...env, VAPID_PRIVATE_KEY: key } as Env,
        { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext,
      );
      expect(response.status, String(key)).toBe(503);
    }
  });
});

describe("push devices", () => {
  it("hands out the public VAPID key only", async () => {
    const body = (await (await call("editor", "GET", "/api/push/key")).json()) as object;
    expect(body).toEqual({ publicKey: env.VAPID_PUBLIC_KEY });
  });

  it("stores a device, changes its time and finds it again", async () => {
    expect((await call("editor", "PUT", "/api/push/devices", device())).status).toBe(200);
    expect(
      (await call("editor", "PUT", "/api/push/devices", device({ mode: "morning", hour: 7 })))
        .status,
    ).toBe(200);

    expect(await rows()).toEqual([
      { endpoint, ...keys, mode: "morning", hour: 7, last_sent_at: null },
    ]);
    const found = await call("editor", "POST", "/api/push/devices/find", { endpoint });
    expect(await found.json()).toMatchObject({ mode: "morning", hour: 7 });
  });

  it("keeps both reminders on, plan on Wednesday 09:00, for a device saved without them", async () => {
    // What app versions from before the plan settings send.
    await call("editor", "PUT", "/api/push/devices", device());
    const found = await call("editor", "POST", "/api/push/devices/find", { endpoint });
    expect(await found.json()).toEqual({
      mode: "evening",
      hour: 20,
      freezerOn: true,
      planOn: true,
      planWeekday: 3,
      planHour: 9,
      commentsOn: true,
    });
  });

  it("stores the freezer and plan settings and keeps them when an older app saves", async () => {
    const settings = {
      freezerOn: false,
      planOn: true,
      planWeekday: 7,
      planHour: 19,
      commentsOn: false,
    };
    const saved = await call("editor", "PUT", "/api/push/devices", device(settings));
    expect(await saved.json()).toEqual({ mode: "evening", hour: 20, ...settings });

    await call("editor", "PUT", "/api/push/devices", device({ mode: "morning", hour: 7 }));
    const found = await call("editor", "POST", "/api/push/devices/find", { endpoint });
    expect(await found.json()).toEqual({ mode: "morning", hour: 7, ...settings });
  });

  it("returns null for an unknown device", async () => {
    const found = await call("editor", "POST", "/api/push/devices/find", { endpoint });
    expect(await found.json()).toBeNull();
  });

  it("validates mode, hour and the push service", async () => {
    for (const body of [
      device({ mode: "noon" }),
      device({ hour: 24 }),
      device({ hour: 7.5 }),
      device({ planWeekday: 0 }),
      device({ planWeekday: 8 }),
      device({ planHour: 24 }),
      device({ planOn: "yes" }),
      device({ freezerOn: 1 }),
      device({ subscription: { endpoint: "http://fcm.googleapis.com/x", keys } }),
      device({ subscription: { endpoint: "https://evil.example.test/push", keys } }),
      device({ subscription: { endpoint: "https://localhost/push", keys } }),
      device({ subscription: { endpoint, keys: { p256dh: "", auth: "x" } } }),
    ]) {
      const response = await call("editor", "PUT", "/api/push/devices", body);
      expect(response.status, JSON.stringify(body)).toBe(400);
    }
    expect(await rows()).toEqual([]);
  });

  it("accepts the Apple, Mozilla and Windows push services", async () => {
    for (const url of [
      "https://web.push.apple.com/QGc4",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://wns2-am3p.notify.windows.com/w/?token=abc",
    ]) {
      const response = await call(
        "editor",
        "PUT",
        "/api/push/devices",
        device({ subscription: { endpoint: url, keys } }),
      );
      expect(response.status, url).toBe(200);
    }
  });

  it("keeps devices private to their editor", async () => {
    await call("editor", "PUT", "/api/push/devices", device());

    const found = await call("partner", "POST", "/api/push/devices/find", { endpoint });
    expect(await found.json()).toBeNull();
    await call("partner", "DELETE", "/api/push/devices", { endpoint });
    expect(await rows()).toHaveLength(1);
    const test = await call("partner", "POST", "/api/push/devices/test", { endpoint });
    expect(test.status).toBe(404);
  });

  it("moves a device to the editor who subscribes it last", async () => {
    await call("editor", "PUT", "/api/push/devices", device());
    await call("partner", "PUT", "/api/push/devices", device({ hour: 18 }));

    expect(
      await (await call("editor", "POST", "/api/push/devices/find", { endpoint })).json(),
    ).toBeNull();
    expect(
      await (await call("partner", "POST", "/api/push/devices/find", { endpoint })).json(),
    ).toMatchObject({ mode: "evening", hour: 18 });
  });

  it("unsubscribes a device", async () => {
    await call("editor", "PUT", "/api/push/devices", device());
    const response = await call("editor", "DELETE", "/api/push/devices", { endpoint });
    expect(response.status).toBe(204);
    expect(await rows()).toEqual([]);
  });

  it("keeps at most ten devices per editor and drops the oldest", async () => {
    for (let index = 0; index < 11; index++) {
      await call(
        "editor",
        "PUT",
        "/api/push/devices",
        device({ subscription: { endpoint: `${endpoint}-${index}`, keys } }),
      );
    }
    const endpoints = (await rows()).map((row) => row.endpoint);
    expect(endpoints).toHaveLength(10);
    expect(endpoints).not.toContain(`${endpoint}-0`);
    expect(endpoints).toContain(`${endpoint}-10`);
  });
});

describe("test notification", () => {
  it("sends an encrypted, VAPID-signed push to the device", async () => {
    await call("editor", "PUT", "/api/push/devices", device());
    const sent: { request: Request; bytes: number }[] = [];
    const real = globalThis.fetch;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const request = new Request(input, init);
      if (request.url === endpoint) {
        sent.push({ request, bytes: (await request.arrayBuffer()).byteLength });
        return new Response(null, { status: 201 });
      }
      return real(input, init);
    });

    const response = await call("editor", "POST", "/api/push/devices/test", { endpoint });

    expect(response.status).toBe(200);
    expect(sent).toHaveLength(1);
    const { request: push, bytes } = sent[0] as { request: Request; bytes: number };
    expect(push.method).toBe("POST");
    expect(push.headers.get("content-encoding")).toBe("aes128gcm");
    expect(push.headers.get("authorization")).toMatch(
      new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${env.VAPID_PUBLIC_KEY}$`),
    );
    expect(push.headers.get("ttl")).toBeTruthy();
    expect(bytes).toBe(4096);
  });

  it("removes a device the push service no longer knows", async () => {
    await call("editor", "PUT", "/api/push/devices", device());
    const real = globalThis.fetch;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) =>
      new Request(input, init).url === endpoint
        ? new Response(null, { status: 410 })
        : real(input, init),
    );

    const response = await call("editor", "POST", "/api/push/devices/test", { endpoint });

    expect(response.status).toBe(410);
    expect(await rows()).toEqual([]);
  });

  it("reports other push service errors without removing the device", async () => {
    await call("editor", "PUT", "/api/push/devices", device());
    const real = globalThis.fetch;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) =>
      new Request(input, init).url === endpoint
        ? new Response(null, { status: 500 })
        : real(input, init),
    );

    const response = await call("editor", "POST", "/api/push/devices/test", { endpoint });

    expect(response.status).toBe(502);
    expect(await rows()).toHaveLength(1);
  });
});
