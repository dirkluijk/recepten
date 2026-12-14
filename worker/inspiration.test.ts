import { env, exports } from "cloudflare:workers";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FreezerItem, MenuIdea } from "../shared/types.ts";
import { addDays, isoWeekOf } from "../shared/week.ts";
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
    ["PATCH", "/api/menu/ideas/1"],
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
      { id: added[0]?.id, kind: "idea", text: "Pho", url: null, planned: null, pinned: false },
      {
        id: added[1]?.id,
        kind: "idea",
        text: "Iets met pepersaus?",
        url: "https://example.test/pepersaus",
        planned: null,
        pinned: false,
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
      {
        id: idea?.id,
        kind: "easy",
        text: "Pho met kip",
        url: "https://example.test/pho",
        planned: null,
        pinned: false,
      },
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
      {
        name: "Boontjes",
        count: 2,
        unit: "zakken",
        forWhom: null,
        planned: null,
        plannedAmount: 0,
      },
      {
        name: "Bladerdeeg",
        count: 3,
        unit: "plakjes",
        forWhom: null,
        planned: null,
        plannedAmount: 0,
      },
      {
        name: "Pompoensoep",
        count: null,
        unit: null,
        forWhom: "Pip",
        planned: null,
        plannedAmount: 0,
      },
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
      {
        id: item?.id,
        name: "Tomatensoep",
        count: 2,
        unit: "bakjes",
        forWhom: "Pip",
        planned: null,
        plannedAmount: 0,
      },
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

describe("lists and the week menu", () => {
  const dayWith = (dishes: unknown[]) => ({ away: [], guests: 0, dishes });
  // The server only takes the phone's date within a day of its own, so these dates are relative
  // to its date. The clock stands still at noon, so a run across midnight changes nothing.
  const serverDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(
    new Date(),
  );
  const day = (offset: number) => addDays(serverDate, offset);

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${serverDate}T11:00:00Z`));
    await env.DB.exec("DELETE FROM menu_days");
  });

  afterEach(() => {
    vi.useRealTimers();
  });
  const today = { "x-today": serverDate };
  const listIdeas = async () =>
    (await (await call("GET", "/api/menu/ideas", undefined, today)).json()) as MenuIdea[];
  const listFreezer = async (date = serverDate) =>
    (await (
      await call("GET", "/api/menu/freezer", undefined, { "x-today": date })
    ).json()) as FreezerItem[];

  async function seed() {
    const [idea, easy] = (await (
      await call("POST", "/api/menu/ideas", {
        kind: "idea",
        items: [{ text: "Pho", url: "https://example.test/pho" }, { text: "Bibimbap" }],
      })
    ).json()) as MenuIdea[];
    const [burger] = (await (
      await call("POST", "/api/menu/ideas", { kind: "easy", items: [{ text: "Hamburgers" }] })
    ).json()) as MenuIdea[];
    const [soup, pasta] = (await (
      await call("POST", "/api/menu/freezer", {
        items: [
          { name: "Erwtensoep", count: 2, unit: "porties" },
          { name: "Pastasaus", count: 1 },
        ],
      })
    ).json()) as FreezerItem[];
    return { idea, other: easy, burger, soup, pasta } as Record<string, { id: number }>;
  }

  it("keeps where a dish came from and shows planned items", async () => {
    const { idea, burger, soup } = await seed();
    await call(
      "PUT",
      `/api/menu/days/${day(1)}`,
      dayWith([
        {
          recipe: null,
          text: "Pho",
          url: "https://example.test/pho",
          source: { kind: "idea", id: idea?.id },
        },
        { recipe: null, text: "Erwtensoep", url: null, source: { kind: "freezer", id: soup?.id } },
        { recipe: null, text: "Hamburgers", url: null, source: { kind: "easy", id: burger?.id } },
      ]),
    );

    const menu = await (await call("GET", `/api/menu/weeks/${isoWeekOf(day(1))}`)).json();
    const dishes = (menu as { days: { date: string; dishes: { source: unknown }[] }[] }).days.find(
      (menuDay) => menuDay.date === day(1),
    )?.dishes;
    expect(dishes?.map((dish) => dish.source)).toEqual([
      { kind: "idea", id: idea?.id, amount: null },
      { kind: "freezer", id: soup?.id, amount: null },
      { kind: "easy", id: burger?.id, amount: null },
    ]);

    const ideas = await listIdeas();
    expect(ideas.find((item) => item.id === idea?.id)?.planned).toBe(day(1));
    expect(ideas.find((item) => item.id === burger?.id)?.planned).toBe(day(1));
    expect((await listFreezer()).find((item) => item.id === soup?.id)?.planned).toBe(day(1));
  });

  it("removes an eaten idea and counts down the freezer once after the day", async () => {
    const { idea, burger, soup, pasta } = await seed();
    await call(
      "PUT",
      `/api/menu/days/${day(-1)}`,
      dayWith([
        { recipe: null, text: "Pho", url: null, source: { kind: "idea", id: idea?.id } },
        { recipe: null, text: "Erwtensoep", url: null, source: { kind: "freezer", id: soup?.id } },
        { recipe: null, text: "Pastasaus", url: null, source: { kind: "freezer", id: pasta?.id } },
        { recipe: null, text: "Hamburgers", url: null, source: { kind: "easy", id: burger?.id } },
      ]),
    );

    const ideas = await listIdeas();
    expect(ideas.map((item) => item.text)).toEqual(["Bibimbap", "Hamburgers"]);
    expect(ideas.find((item) => item.id === burger?.id)?.planned).toBeNull();
    expect(await listFreezer()).toEqual([
      {
        id: soup?.id,
        name: "Erwtensoep",
        count: 1,
        unit: "porties",
        forWhom: null,
        planned: null,
        plannedAmount: 0,
      },
    ]);
    // Reading again, or saving the past day again, does not count it twice.
    await call(
      "PUT",
      `/api/menu/days/${day(-1)}`,
      dayWith([
        { recipe: null, text: "Erwtensoep", url: null, source: { kind: "freezer", id: soup?.id } },
      ]),
    );
    expect((await listFreezer(day(1)))[0]?.count).toBe(1);

    const history = await (await call("GET", `/api/menu/history?before=${day(7)}&weeks=2`)).json();
    expect(JSON.stringify(history)).toContain("Erwtensoep");
  });

  it("plans part of a freezer item and shows how much is planned", async () => {
    const { soup } = await seed();
    const freezerDish = (amount: number | null) => ({
      recipe: null,
      text: "Erwtensoep",
      url: null,
      source: { kind: "freezer", id: soup?.id, amount },
    });
    await call("PUT", `/api/menu/days/${day(1)}`, dayWith([freezerDish(1)]));

    let item = (await listFreezer()).find((other) => other.id === soup?.id);
    expect(item).toMatchObject({ count: 2, planned: day(1), plannedAmount: 1 });
    const menu = (await (await call("GET", `/api/menu/weeks/${isoWeekOf(day(1))}`)).json()) as {
      days: { date: string; dishes: { source: unknown }[] }[];
    };
    expect(menu.days.find((menuDay) => menuDay.date === day(1))?.dishes[0]?.source).toEqual({
      kind: "freezer",
      id: soup?.id,
      amount: 1,
    });

    await call("PUT", `/api/menu/days/${day(2)}`, dayWith([freezerDish(null)]));
    item = (await listFreezer()).find((other) => other.id === soup?.id);
    expect(item).toMatchObject({ planned: day(1), plannedAmount: 2 });
  });

  it("counts down the chosen amount after the day", async () => {
    const { soup, pasta } = await seed();
    await call(
      "PUT",
      `/api/menu/days/${day(-2)}`,
      dayWith([
        {
          recipe: null,
          text: "Erwtensoep",
          url: null,
          source: { kind: "freezer", id: soup?.id, amount: 1 },
        },
      ]),
    );
    expect((await listFreezer()).find((item) => item.id === soup?.id)?.count).toBe(1);

    await call(
      "PUT",
      `/api/menu/days/${day(-1)}`,
      dayWith([
        {
          recipe: null,
          text: "Erwtensoep",
          url: null,
          source: { kind: "freezer", id: soup?.id, amount: 1 },
        },
      ]),
    );
    const items = await listFreezer();
    expect(items.map((item) => item.id)).toEqual([pasta?.id]);
  });

  it("removes a freezer item when the chosen amount uses it all up", async () => {
    const { soup } = await seed();
    await call(
      "PUT",
      `/api/menu/days/${day(-1)}`,
      dayWith([
        {
          recipe: null,
          text: "Erwtensoep",
          url: null,
          source: { kind: "freezer", id: soup?.id, amount: 2 },
        },
      ]),
    );

    expect((await listFreezer()).some((item) => item.id === soup?.id)).toBe(false);
  });

  it("refuses to plan more of a freezer item than there is", async () => {
    const { soup } = await seed();
    const soupDish = (amount: number) => ({
      recipe: null,
      text: "Erwtensoep",
      url: null,
      source: { kind: "freezer", id: soup?.id, amount },
    });
    expect((await call("PUT", `/api/menu/days/${day(1)}`, dayWith([soupDish(1)]))).status).toBe(
      200,
    );

    const tooMuch = await call("PUT", `/api/menu/days/${day(2)}`, dayWith([soupDish(2)]));
    expect(tooMuch.status).toBe(400);
    expect(((await tooMuch.json()) as { error: string }).error).toBe(
      "Er is niet genoeg Erwtensoep in de vriezer.",
    );
    // Changing the day that already has it, or saving a week with the same use, is fine.
    expect((await call("PUT", `/api/menu/days/${day(1)}`, dayWith([soupDish(2)]))).status).toBe(
      200,
    );
  });

  it("counts a freezer dish on a past day that was not settled yet as used", async () => {
    const { soup } = await seed();
    const soupDish = (amount: number) => ({
      recipe: null,
      text: "Erwtensoep",
      url: null,
      source: { kind: "freezer", id: soup?.id, amount },
    });
    expect((await call("PUT", `/api/menu/days/${day(1)}`, dayWith([soupDish(1)]))).status).toBe(
      200,
    );
    expect((await call("PUT", `/api/menu/days/${day(-1)}`, dayWith([soupDish(1)]))).status).toBe(
      200,
    );

    const tomorrow = await call("PUT", `/api/menu/days/${day(2)}`, dayWith([soupDish(1)]));
    expect(tomorrow.status).toBe(400);
    const earlier = await call("PUT", `/api/menu/days/${day(-2)}`, dayWith([soupDish(1)]));
    expect(earlier.status).toBe(400);
  });

  it("counts nothing again for a past day that was settled", async () => {
    const { soup } = await seed();
    const soupDish = (amount: number) => ({
      recipe: null,
      text: "Erwtensoep",
      url: null,
      source: { kind: "freezer", id: soup?.id, amount },
    });
    await call("PUT", `/api/menu/days/${day(-1)}`, dayWith([soupDish(1)]));
    expect((await listFreezer()).find((item) => item.id === soup?.id)?.count).toBe(1);

    expect((await call("PUT", `/api/menu/days/${day(-1)}`, dayWith([soupDish(1)]))).status).toBe(
      200,
    );
    expect((await call("PUT", `/api/menu/days/${day(1)}`, dayWith([soupDish(1)]))).status).toBe(
      200,
    );
    expect((await call("PUT", `/api/menu/days/${day(2)}`, dayWith([soupDish(1)]))).status).toBe(
      400,
    );
  });

  it("still saves a day when the freezer count went down after planning", async () => {
    const { soup } = await seed();
    const soupDish = {
      recipe: null,
      text: "Erwtensoep",
      url: null,
      source: { kind: "freezer", id: soup?.id, amount: 2 },
    };
    await call("PUT", `/api/menu/days/${day(1)}`, dayWith([soupDish]));
    await call("PUT", `/api/menu/freezer/${soup?.id}`, {
      name: "Erwtensoep",
      count: 1,
      unit: "porties",
    });

    const response = await call("PUT", `/api/menu/days/${day(1)}`, {
      ...dayWith([soupDish]),
      guests: 1,
    });
    expect(response.status).toBe(200);
  });

  it("refuses an amount below 1", async () => {
    const { soup } = await seed();
    const response = await call(
      "PUT",
      `/api/menu/days/${day(1)}`,
      dayWith([
        {
          recipe: null,
          text: "Erwtensoep",
          url: null,
          source: { kind: "freezer", id: soup?.id, amount: 0 },
        },
      ]),
    );
    expect(response.status).toBe(400);
  });

  it("puts nothing back or away when a planned dish is removed before the day", async () => {
    const { idea, soup } = await seed();
    await call(
      "PUT",
      `/api/menu/days/${day(-1)}`,
      dayWith([
        { recipe: null, text: "Pho", url: null, source: { kind: "idea", id: idea?.id } },
        { recipe: null, text: "Erwtensoep", url: null, source: { kind: "freezer", id: soup?.id } },
      ]),
    );
    await call("PUT", `/api/menu/days/${day(-1)}`, dayWith([]));

    expect((await listIdeas()).find((item) => item.id === idea?.id)?.planned).toBeNull();
    expect((await listFreezer(serverDate))[0]).toMatchObject({ count: 2, planned: null });
  });

  it("does not count down early when the phone's clock is ahead", async () => {
    const { soup } = await seed();
    const later = day(3);
    await call(
      "PUT",
      `/api/menu/days/${later}`,
      dayWith([
        { recipe: null, text: "Erwtensoep", url: null, source: { kind: "freezer", id: soup?.id } },
      ]),
    );

    const ahead = await listFreezer(addDays(later, 1));
    expect(ahead.find((item) => item.id === soup?.id)).toMatchObject({ count: 2, planned: later });
  });

  it("still follows the phone's date when it is a day off (time zones, midnight)", async () => {
    const { idea } = await seed();
    await call(
      "PUT",
      `/api/menu/days/${serverDate}`,
      dayWith([{ recipe: null, text: "Pho", url: null, source: { kind: "idea", id: idea?.id } }]),
    );
    const read = async (date: string) =>
      (await (
        await call("GET", "/api/menu/ideas", undefined, { "x-today": date })
      ).json()) as MenuIdea[];

    expect((await read(serverDate)).some((item) => item.id === idea?.id)).toBe(true);
    expect((await read(day(1))).some((item) => item.id === idea?.id)).toBe(false);
    expect((await read(day(2))).some((item) => item.id === idea?.id)).toBe(true);
  });

  it("drops a source that no longer exists", async () => {
    const response = await call(
      "PUT",
      `/api/menu/days/${day(2)}`,
      dayWith([{ recipe: null, text: "Weg", url: null, source: { kind: "idea", id: 999 } }]),
    );
    expect(response.status).toBe(200);
  });
});

describe("pinning an idea", () => {
  async function add(text: string) {
    const [idea] = (await (
      await call("POST", "/api/menu/ideas", { kind: "idea", items: [{ text }] })
    ).json()) as MenuIdea[];
    return idea as MenuIdea;
  }

  it("puts pinned ideas first and unpins them again", async () => {
    const pho = await add("Pho");
    const bibimbap = await add("Bibimbap");
    expect(pho.pinned).toBe(false);
    expect((await ideas()).map((idea) => idea.text)).toEqual(["Pho", "Bibimbap"]);

    const response = await call("PATCH", `/api/menu/ideas/${bibimbap.id}`, { pinned: true });
    expect(response.status).toBe(200);
    const pinned = await ideas();
    expect(pinned.map((idea) => [idea.text, idea.pinned])).toEqual([
      ["Bibimbap", true],
      ["Pho", false],
    ]);

    await call("PATCH", `/api/menu/ideas/${bibimbap.id}`, { pinned: false });
    expect((await ideas()).map((idea) => [idea.text, idea.pinned])).toEqual([
      ["Pho", false],
      ["Bibimbap", false],
    ]);
  });

  it("keeps the pin when the idea is edited", async () => {
    const pho = await add("Pho");
    await call("PATCH", `/api/menu/ideas/${pho.id}`, { pinned: true });
    await call("PUT", `/api/menu/ideas/${pho.id}`, { kind: "idea", text: "Pho bo" });
    expect((await ideas()).map((idea) => [idea.text, idea.pinned])).toEqual([["Pho bo", true]]);
  });

  it("only takes a boolean pinned and nothing else", async () => {
    const pho = await add("Pho");
    for (const body of [{}, { pinned: "yes" }, { pinned: 1 }, { pinned: true, text: "x" }]) {
      expect((await call("PATCH", `/api/menu/ideas/${pho.id}`, body)).status).toBe(400);
    }
    expect((await ideas())[0]?.pinned).toBe(false);
  });

  it("answers 404 for an idea that is gone", async () => {
    expect((await call("PATCH", "/api/menu/ideas/999999", { pinned: true })).status).toBe(404);
  });

  it("refuses a pin from another origin", async () => {
    const pho = await add("Pho");
    const response = await call(
      "PATCH",
      `/api/menu/ideas/${pho.id}`,
      { pinned: true },
      { origin: "https://evil.example.test" },
    );
    expect(response.status).toBe(403);
  });
});
