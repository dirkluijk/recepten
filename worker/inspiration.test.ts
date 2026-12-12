import { env, exports } from "cloudflare:workers";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { FreezerItem, MenuIdea } from "../shared/types.ts";
import { hashInviteCode } from "./auth/invite-code.ts";

const base = "http://localhost:5173";
let cookie = "";

function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  return exports.default.fetch(`${base}${path}`, {
    method,
    headers: { origin: base, "content-type": "application/json", cookie, ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const ideas = async () => (await (await call("GET", "/api/menu/ideas")).json()) as MenuIdea[];
const freezer = async () =>
  (await (await call("GET", "/api/menu/freezer")).json()) as FreezerItem[];

beforeAll(async () => {
  await env.DB.prepare("DELETE FROM invites").run();
  await env.DB.prepare("INSERT INTO invites (code_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashInviteCode("lists-tests-1"), "editor@example.test", "2999-01-01T00:00:00.000Z")
    .run();
  const response = await exports.default.fetch(`${base}/api/auth/invite/redeem`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify({ code: "lists-tests-1" }),
  });
  cookie =
    response.headers
      .getSetCookie()
      .find((value) => value.startsWith("better-auth.session_token="))
      ?.split(";")[0] ?? "";
});

beforeEach(async () => {
  await env.DB.exec("DELETE FROM menu_ideas");
  await env.DB.exec("DELETE FROM freezer_items");
});

describe("inspiration and freezer access", () => {
  it.each([
    ["GET", "/api/menu/ideas"],
    ["POST", "/api/menu/ideas"],
    ["PUT", "/api/menu/ideas/1"],
    ["DELETE", "/api/menu/ideas/1"],
    ["GET", "/api/menu/freezer"],
    ["POST", "/api/menu/freezer"],
    ["PUT", "/api/menu/freezer/1"],
    ["DELETE", "/api/menu/freezer/1"],
  ])("answers %s %s with 401 without a session", async (method, path) => {
    const response = await exports.default.fetch(`${base}${path}`, {
      method,
      headers: { origin: base, "content-type": "application/json" },
      ...(method === "GET" || method === "DELETE" ? {} : { body: "{}" }),
    });
    expect(response.status).toBe(401);
  });

  it("refuses writes from another origin", async () => {
    const evil = { origin: "https://evil.example.test" };
    expect(
      (await call("POST", "/api/menu/ideas", { kind: "idea", items: [{ text: "Pho" }] }, evil))
        .status,
    ).toBe(403);
    expect(
      (await call("POST", "/api/menu/freezer", { items: [{ name: "Soep" }] }, evil)).status,
    ).toBe(403);
  });

  it("is not served on other hosts", async () => {
    const response = await exports.default.fetch("https://evil.example.test/api/menu/ideas", {
      headers: { cookie },
    });
    expect(response.status).toBe(404);
  });

  it("is never stored by shared caches", async () => {
    for (const path of ["/api/menu/ideas", "/api/menu/freezer"]) {
      expect((await call("GET", path)).headers.get("cache-control")).toBe("private, no-store");
    }
  });
});

describe("ideas and easy dishes", () => {
  it("adds several pasted lines in one request, in order", async () => {
    const response = await call("POST", "/api/menu/ideas", {
      kind: "idea",
      items: [
        { text: "Pho", url: null },
        { text: "Iets met pepersaus?", url: "https://example.test/pepersaus" },
      ],
    });
    expect(response.status).toBe(201);
    const added = (await response.json()) as MenuIdea[];
    expect(added.map((idea) => idea.text)).toEqual(["Pho", "Iets met pepersaus?"]);

    expect(await ideas()).toEqual([
      { id: added[0]?.id, kind: "idea", text: "Pho", url: null },
      {
        id: added[1]?.id,
        kind: "idea",
        text: "Iets met pepersaus?",
        url: "https://example.test/pepersaus",
      },
    ]);
  });

  it("keeps ideas and easy dishes apart by kind", async () => {
    await call("POST", "/api/menu/ideas", { kind: "easy", items: [{ text: "Hamburgers" }] });
    await call("POST", "/api/menu/ideas", { kind: "idea", items: [{ text: "Pho" }] });

    const all = await ideas();
    expect(all.filter((idea) => idea.kind === "easy").map((idea) => idea.text)).toEqual([
      "Hamburgers",
    ]);
    expect(all.filter((idea) => idea.kind === "idea").map((idea) => idea.text)).toEqual(["Pho"]);
  });

  it("edits an idea, also to another kind, and removes it", async () => {
    const [idea] = (await (
      await call("POST", "/api/menu/ideas", { kind: "idea", items: [{ text: "Pho" }] })
    ).json()) as MenuIdea[];

    const edited = await call("PUT", `/api/menu/ideas/${idea?.id}`, {
      kind: "easy",
      text: "Pho met kip",
      url: "https://example.test/pho",
    });
    expect(edited.status).toBe(200);
    expect(await ideas()).toEqual([
      { id: idea?.id, kind: "easy", text: "Pho met kip", url: "https://example.test/pho" },
    ]);

    expect((await call("DELETE", `/api/menu/ideas/${idea?.id}`)).status).toBe(200);
    expect(await ideas()).toEqual([]);
  });

  it("answers 404 for an idea that does not exist", async () => {
    expect((await call("PUT", "/api/menu/ideas/999", { kind: "idea", text: "X" })).status).toBe(
      404,
    );
    expect((await call("DELETE", "/api/menu/ideas/999")).status).toBe(404);
  });

  it("refuses empty text, links that are not http(s) and too many lines", async () => {
    const post = (body: unknown) => call("POST", "/api/menu/ideas", body);
    expect((await post({ kind: "idea", items: [{ text: "  " }] })).status).toBe(400);
    expect((await post({ kind: "idea", items: [] })).status).toBe(400);
    expect(
      (await post({ kind: "idea", items: [{ text: "Pho", url: "javascript:alert(1)" }] })).status,
    ).toBe(400);
    expect((await post({ kind: "soon", items: [{ text: "Pho" }] })).status).toBe(400);
    const many = Array.from({ length: 101 }, (_, index) => ({ text: `Idee ${index}` }));
    expect((await post({ kind: "idea", items: many })).status).toBe(400);
    expect(await ideas()).toEqual([]);
  });
});

describe("freezer", () => {
  it("adds several pasted items in one request with an optional count and group", async () => {
    const response = await call("POST", "/api/menu/freezer", {
      items: [
        { name: "Boontjes", count: 2, unit: "zakken" },
        { name: "Bladerdeeg", count: 3, unit: "plakjes" },
        { name: "Pompoensoep", count: null, unit: null, forWhom: "Pip" },
      ],
    });
    expect(response.status).toBe(201);

    const items = await freezer();
    expect(items.map(({ id: _, ...item }) => item)).toEqual([
      { name: "Boontjes", count: 2, unit: "zakken", forWhom: null },
      { name: "Bladerdeeg", count: 3, unit: "plakjes", forWhom: null },
      { name: "Pompoensoep", count: null, unit: null, forWhom: "Pip" },
    ]);
  });

  it("edits and removes an item", async () => {
    const [item] = (await (
      await call("POST", "/api/menu/freezer", { items: [{ name: "Soep", count: 1 }] })
    ).json()) as FreezerItem[];

    const edited = await call("PUT", `/api/menu/freezer/${item?.id}`, {
      name: "Tomatensoep",
      count: 2,
      unit: "bakjes",
      forWhom: "Pip",
    });
    expect(edited.status).toBe(200);
    expect(await freezer()).toEqual([
      { id: item?.id, name: "Tomatensoep", count: 2, unit: "bakjes", forWhom: "Pip" },
    ]);

    expect((await call("DELETE", `/api/menu/freezer/${item?.id}`)).status).toBe(200);
    expect(await freezer()).toEqual([]);
  });

  it("answers 404 for an item that does not exist", async () => {
    expect((await call("PUT", "/api/menu/freezer/999", { name: "Soep" })).status).toBe(404);
    expect((await call("DELETE", "/api/menu/freezer/999")).status).toBe(404);
  });

  it("refuses an empty name, a count below 1 and a unit without a count", async () => {
    const post = (item: unknown) => call("POST", "/api/menu/freezer", { items: [item] });
    expect((await post({ name: " " })).status).toBe(400);
    expect((await post({ name: "Soep", count: 0 })).status).toBe(400);
    expect((await post({ name: "Soep", count: 1.5 })).status).toBe(400);
    expect((await post({ name: "Soep", count: null, unit: "bakjes" })).status).toBe(400);
    expect(await freezer()).toEqual([]);
  });
});
