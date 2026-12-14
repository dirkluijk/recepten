import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "./index.ts";
import { amsterdamClock, dueReminder, reminderNotice, sendDueReminders } from "./reminders.ts";

const at = (iso: string) => new Date(iso);

describe("amsterdamClock", () => {
  it("uses CET in winter and CEST in summer", () => {
    expect(amsterdamClock(at("2026-12-13T19:00:00Z"))).toEqual({ date: "2026-12-13", hour: 20 });
    expect(amsterdamClock(at("2026-07-01T18:00:00Z"))).toEqual({ date: "2026-07-01", hour: 20 });
    expect(amsterdamClock(at("2026-12-13T23:00:00Z"))).toEqual({ date: "2026-12-14", hour: 0 });
  });

  it("follows the clock changes on the last Sundays of March and October", () => {
    // 29 March 2026: 02:00 CET jumps to 03:00 CEST at 01:00 UTC.
    expect(amsterdamClock(at("2026-03-29T00:00:00Z")).hour).toBe(1);
    expect(amsterdamClock(at("2026-03-29T01:00:00Z")).hour).toBe(3);
    // 25 October 2026: 03:00 CEST falls back to 02:00 CET at 01:00 UTC, so 02:00 comes twice.
    expect(amsterdamClock(at("2026-10-25T00:00:00Z")).hour).toBe(2);
    expect(amsterdamClock(at("2026-10-25T01:00:00Z")).hour).toBe(2);
  });
});

describe("dueReminder", () => {
  const evening = { mode: "evening" as const, hour: 20, lastSentKey: null };
  const morning = { mode: "morning" as const, hour: 7, lastSentKey: null };

  it("checks tomorrow's menu in the evening and today's in the morning", () => {
    expect(dueReminder(evening, at("2026-12-13T19:00:00Z"))).toEqual({
      menuDate: "2026-12-14",
      key: "2026-12-14 evening",
    });
    expect(dueReminder(morning, at("2026-12-14T06:00:00Z"))).toEqual({
      menuDate: "2026-12-14",
      key: "2026-12-14 morning",
    });
  });

  it("is not due before the chosen hour", () => {
    expect(dueReminder(evening, at("2026-12-13T18:00:00Z"))).toBeNull();
    expect(dueReminder(morning, at("2026-12-14T05:00:00Z"))).toBeNull();
  });

  it("catches up a missed run for a few hours, but not into the next day", () => {
    expect(dueReminder(morning, at("2026-12-14T08:00:00Z"))?.menuDate).toBe("2026-12-14");
    expect(dueReminder(morning, at("2026-12-14T09:00:00Z"))).toBeNull();
    const late = { mode: "evening" as const, hour: 23, lastSentKey: null };
    expect(dueReminder(late, at("2026-12-13T22:00:00Z"))?.menuDate).toBe("2026-12-14");
    expect(dueReminder(late, at("2026-12-13T23:00:00Z"))).toBeNull();
  });

  it("never sends the same menu date and mode twice", () => {
    expect(
      dueReminder({ ...evening, lastSentKey: "2026-12-14 evening" }, at("2026-12-13T20:00:00Z")),
    ).toBeNull();
    // Switching to the morning is a new reminder for that date.
    expect(
      dueReminder(
        { mode: "morning", hour: 7, lastSentKey: "2026-12-14 evening" },
        at("2026-12-14T06:00:00Z"),
      ),
    ).not.toBeNull();
  });

  it("sends a 02:00 reminder at 03:00 when spring skips that hour", () => {
    const night = { mode: "morning" as const, hour: 2, lastSentKey: null };
    expect(dueReminder(night, at("2026-03-29T01:00:00Z"))?.menuDate).toBe("2026-03-29");
  });

  it("sends a 02:00 reminder once when autumn repeats that hour", () => {
    const night = { mode: "morning" as const, hour: 2, lastSentKey: null };
    const first = dueReminder(night, at("2026-10-25T00:00:00Z"));
    expect(first?.menuDate).toBe("2026-10-25");
    expect(
      dueReminder({ ...night, lastSentKey: first?.key ?? null }, at("2026-10-25T01:00:00Z")),
    ).toBeNull();
  });
});

describe("reminderNotice", () => {
  it("names the dish and says to move it to the fridge the evening before", () => {
    expect(reminderNotice("evening", "2026-12-14", ["Zalm"])).toEqual({
      title: "Zalm uit de vriezer halen",
      body: "Leg het vanavond in de koelkast, dan is het morgen ontdooid.",
      url: "/weekmenu",
      tag: "freezer-2026-12-14",
      badge: true,
    });
    expect(reminderNotice("morning", "2026-12-14", ["Zalm", "Erwtensoep"])).toEqual({
      title: "Zalm en Erwtensoep uit de vriezer halen",
      body: "Staat vandaag op het weekmenu.",
      url: "/weekmenu",
      tag: "freezer-2026-12-14",
      badge: true,
    });
  });
});

describe("sendDueReminders", () => {
  const keys = {
    p256dh:
      "BDPYzZ5rXP6brJLJbphYTe95k9ctX_Xu-luqc_NzcEq9IhSMpSRjeE6cTju4GCqhwOOEjmJfEXlSZkwK7Q9daAM",
    auth: "c2VjcmV0LWF1dGgtMTIzNA",
  };
  let sent: string[] = [];
  let status = 201;

  const users: Record<string, string> = {};

  // Other test files may have signed in with the same address already.
  async function addUser(name: string, email: string) {
    await env.DB.prepare(
      `INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
       VALUES (?, ?, ?, 1, '2026-12-01', '2026-12-01') ON CONFLICT (email) DO NOTHING`,
    )
      .bind(name, name, email)
      .run();
    const row = await env.DB.prepare(`SELECT id FROM "user" WHERE email = ?`)
      .bind(email)
      .first<{ id: string }>();
    users[name] = row?.id ?? "";
  }

  async function addDevice(user: string, endpoint: string, mode: string, hour: number) {
    await env.DB.prepare(
      "INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, mode, hour) VALUES (?, ?, ?, ?, ?, ?)",
    )
      .bind(users[user], endpoint, keys.p256dh, keys.auth, mode, hour)
      .run();
  }

  async function plan(date: string, text: string, source: string | null) {
    await env.DB.prepare("INSERT OR IGNORE INTO menu_days (date) VALUES (?)").bind(date).run();
    await env.DB.prepare(
      "INSERT INTO menu_dishes (date, position, text, source) VALUES (?, (SELECT COUNT(*) FROM menu_dishes WHERE date = ?), ?, ?)",
    )
      .bind(date, date, text, source)
      .run();
  }

  const lastSent = async () =>
    (
      await env.DB.prepare(
        "SELECT endpoint, last_sent_key, last_sent_at IS NOT NULL AS stamped FROM push_subscriptions ORDER BY endpoint",
      ).all()
    ).results;

  beforeEach(async () => {
    await env.DB.exec("DELETE FROM push_subscriptions");
    await env.DB.exec("DELETE FROM menu_days");
    await addUser("cron-editor", "editor@example.test");
    await addUser("cron-former", "former@example.test");
    sent = [];
    status = 201;
    const real = globalThis.fetch;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const request = new Request(input, init);
      if (!request.url.startsWith("https://fcm.googleapis.com/")) return real(input, init);
      sent.push(request.url);
      return new Response(null, { status });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const fcm = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`;

  it("sends one push per due device with a freezer dish, once", async () => {
    await plan("2026-12-14", "Zalm", "freezer");
    await plan("2026-12-14", "Rijst", null);
    await addDevice("cron-editor", fcm("evening"), "evening", 20);
    await addDevice("cron-editor", fcm("morning"), "morning", 7);
    await addDevice("cron-editor", fcm("later"), "evening", 21);

    const evening = at("2026-12-13T19:00:00Z");
    expect(await sendDueReminders(env, evening)).toEqual({ due: 1, sent: 1, gone: 0 });
    expect(sent).toEqual([fcm("evening")]);
    expect(await sendDueReminders(env, at("2026-12-13T20:00:00Z"))).toEqual({
      due: 1,
      sent: 1,
      gone: 0,
    });
    expect(sent).toEqual([fcm("evening"), fcm("later")]);

    await sendDueReminders(env, at("2026-12-14T06:00:00Z"));
    expect(sent).toEqual([fcm("evening"), fcm("later"), fcm("morning")]);
    expect(await lastSent()).toEqual([
      { endpoint: fcm("evening"), last_sent_key: "2026-12-14 evening", stamped: 1 },
      { endpoint: fcm("later"), last_sent_key: "2026-12-14 evening", stamped: 1 },
      { endpoint: fcm("morning"), last_sent_key: "2026-12-14 morning", stamped: 1 },
    ]);
  });

  it("skips devices with the freezer reminder off", async () => {
    await plan("2026-12-14", "Zalm", "freezer");
    await addDevice("cron-editor", fcm("off"), "evening", 20);
    await addDevice("cron-editor", fcm("on"), "evening", 20);
    await env.DB.prepare("UPDATE push_subscriptions SET freezer_on = 0 WHERE endpoint = ?")
      .bind(fcm("off"))
      .run();
    await sendDueReminders(env, at("2026-12-13T19:00:00Z"));
    expect(sent).toEqual([fcm("on")]);
  });

  it("stays quiet on days without a freezer dish", async () => {
    await plan("2026-12-14", "Rijst", null);
    await addDevice("cron-editor", fcm("evening"), "evening", 20);
    expect(await sendDueReminders(env, at("2026-12-13T19:00:00Z"))).toEqual({
      due: 0,
      sent: 0,
      gone: 0,
    });
    expect(sent).toEqual([]);
  });

  it("sends nothing without a VAPID key", async () => {
    await plan("2026-12-14", "Zalm", "freezer");
    await addDevice("cron-editor", fcm("evening"), "evening", 20);
    const keyless = { ...env, VAPID_PRIVATE_KEY: "" } as Env;
    expect(await sendDueReminders(keyless, at("2026-12-13T19:00:00Z"))).toEqual({
      due: 0,
      sent: 0,
      gone: 0,
    });
    expect(sent).toEqual([]);
  });

  it("skips devices of someone who is no longer an editor", async () => {
    await plan("2026-12-14", "Zalm", "freezer");
    await addDevice("cron-former", fcm("former"), "evening", 20);
    await sendDueReminders(env, at("2026-12-13T19:00:00Z"));
    expect(sent).toEqual([]);
  });

  it("removes a device the push service no longer knows", async () => {
    await plan("2026-12-14", "Zalm", "freezer");
    await addDevice("cron-editor", fcm("gone"), "evening", 20);
    status = 410;
    expect(await sendDueReminders(env, at("2026-12-13T19:00:00Z"))).toEqual({
      due: 1,
      sent: 0,
      gone: 1,
    });
    expect(await lastSent()).toEqual([]);
  });

  it("tries again next hour after a push service error", async () => {
    await plan("2026-12-14", "Zalm", "freezer");
    await addDevice("cron-editor", fcm("flaky"), "evening", 20);
    status = 500;
    await sendDueReminders(env, at("2026-12-13T19:00:00Z"));
    status = 201;
    await sendDueReminders(env, at("2026-12-13T20:00:00Z"));
    expect(sent).toEqual([fcm("flaky"), fcm("flaky")]);
    expect((await lastSent())[0]).toMatchObject({ last_sent_key: "2026-12-14 evening" });
  });

  it("sends at most 12 pushes per run and the rest the next hour", async () => {
    await plan("2026-12-14", "Zalm", "freezer");
    for (let index = 0; index < 17; index++) {
      await addDevice("cron-editor", fcm(`d${String(index).padStart(2, "0")}`), "evening", 20);
    }
    expect((await sendDueReminders(env, at("2026-12-13T19:00:00Z"))).sent).toBe(12);
    expect((await sendDueReminders(env, at("2026-12-13T20:00:00Z"))).sent).toBe(5);
    expect(new Set(sent).size).toBe(17);
  });

  it("stamps each device as soon as its push is sent", async () => {
    // A run that is cut off (CPU limit) must not send the finished devices again next hour.
    await plan("2026-12-14", "Zalm", "freezer");
    await addDevice("cron-editor", fcm("fast"), "evening", 20);
    await addDevice("cron-editor", fcm("slow"), "evening", 20);
    let release = () => {};
    const real = globalThis.fetch;
    vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
      const request = new Request(input, init);
      if (request.url === fcm("slow")) {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return new Response(null, { status: 201 });
      }
      if (request.url === fcm("fast")) return new Response(null, { status: 201 });
      return real(input, init);
    });

    const run = sendDueReminders(env, at("2026-12-13T19:00:00Z"));
    await vi.waitFor(async () =>
      expect(await lastSent()).toEqual([
        { endpoint: fcm("fast"), last_sent_key: "2026-12-14 evening", stamped: 1 },
        { endpoint: fcm("slow"), last_sent_key: null, stamped: 0 },
      ]),
    );
    release();
    expect(await run).toEqual({ due: 2, sent: 2, gone: 0 });
  });

  it("runs from the hourly Cron Trigger at the scheduled time", async () => {
    await plan("2026-12-14", "Zalm", "freezer");
    await addDevice("cron-editor", fcm("evening"), "evening", 20);
    const waits: Promise<unknown>[] = [];
    await worker.scheduled?.(
      {
        cron: "0 * * * *",
        scheduledTime: Date.parse("2026-12-13T19:00:00Z"),
        noRetry: () => {},
      } as ScheduledController,
      env,
      {
        waitUntil: (promise: Promise<unknown>) => waits.push(promise),
      } as unknown as ExecutionContext,
    );
    await Promise.all(waits);
    expect(sent).toEqual([fcm("evening")]);
  });
});
