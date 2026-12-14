import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, weekDates } from "../shared/week.ts";
import worker from "./index.ts";
import { duePlanWeek, planNotice, sendPlanReminders } from "./plan-reminders.ts";

const at = (iso: string) => new Date(iso);
// Wednesday 16 December 2026, 09:00 CET.
const wednesday = at("2026-12-16T08:00:00Z");
const nextWeek = "2026-W52";

describe("duePlanWeek", () => {
  it("is next week from 09:00 on Wednesday, in winter and in summer time", () => {
    expect(duePlanWeek(wednesday)).toBe(nextWeek);
    // Wednesday 1 July 2026, 09:00 CEST.
    expect(duePlanWeek(at("2026-07-01T07:00:00Z"))).toBe("2026-W28");
  });

  it("is not due before 09:00, after the catch-up hours, or on other days", () => {
    expect(duePlanWeek(at("2026-12-16T07:00:00Z"))).toBeNull();
    expect(duePlanWeek(at("2026-07-01T06:00:00Z"))).toBeNull();
    expect(duePlanWeek(at("2026-12-16T10:00:00Z"))).toBe(nextWeek);
    expect(duePlanWeek(at("2026-12-16T11:00:00Z"))).toBeNull();
    expect(duePlanWeek(at("2026-12-15T08:00:00Z"))).toBeNull();
    expect(duePlanWeek(at("2026-12-17T08:00:00Z"))).toBeNull();
  });
});

describe("planNotice", () => {
  it("opens the week menu on next week and says how far it is", () => {
    expect(planNotice(nextWeek, 0)).toEqual({
      title: "Plan volgende week",
      body: "Er staat nog niets op het weekmenu.",
      url: "/weekmenu?week=2026-W52",
      tag: "plan-2026-W52",
    });
    expect(planNotice(nextWeek, 5).body).toBe("5 van 7 dagen gepland.");
  });
});

describe("sendPlanReminders", () => {
  const keys = {
    p256dh:
      "BDPYzZ5rXP6brJLJbphYTe95k9ctX_Xu-luqc_NzcEq9IhSMpSRjeE6cTju4GCqhwOOEjmJfEXlSZkwK7Q9daAM",
    auth: "c2VjcmV0LWF1dGgtMTIzNA",
  };
  const users: Record<string, string> = {};
  let sent: string[] = [];
  let status = 201;
  const fcm = (name: string) => `https://fcm.googleapis.com/fcm/send/plan-${name}`;
  const days = weekDates(nextWeek);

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

  async function addDevice(user: string, endpoint: string, mode = "evening", hour = 20) {
    await env.DB.prepare(
      "INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, mode, hour) VALUES (?, ?, ?, ?, ?, ?)",
    )
      .bind(users[user], endpoint, keys.p256dh, keys.auth, mode, hour)
      .run();
  }

  async function plan(date: string, { dish = "Zalm", away = [] as string[] } = {}) {
    await env.DB.prepare("INSERT OR REPLACE INTO menu_days (date, away) VALUES (?, ?)")
      .bind(date, JSON.stringify(away))
      .run();
    if (dish) {
      await env.DB.prepare("INSERT INTO menu_dishes (date, position, text) VALUES (?, 0, ?)")
        .bind(date, dish)
        .run();
    }
  }

  const claimed = async () =>
    (
      await env.DB.prepare(
        "SELECT endpoint, plan_sent_week FROM push_subscriptions ORDER BY endpoint",
      ).all()
    ).results;

  beforeEach(async () => {
    await env.DB.exec("DELETE FROM push_subscriptions");
    await env.DB.exec("DELETE FROM menu_days");
    await addUser("plan-editor", "editor@example.test");
    await addUser("plan-partner", "partner@example.test");
    await addUser("plan-former", "former-plan@example.test");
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

  it("reminds every editor device, whatever its freezer setting, when next week is empty", async () => {
    await addDevice("plan-editor", fcm("evening"), "evening", 20);
    await addDevice("plan-editor", fcm("morning"), "morning", 7);
    await addDevice("plan-partner", fcm("partner"));

    expect(await sendPlanReminders(env, wednesday)).toEqual({ due: 3, sent: 3, gone: 0 });
    expect(sent.sort()).toEqual([fcm("evening"), fcm("morning"), fcm("partner")]);
    expect(await claimed()).toEqual([
      { endpoint: fcm("evening"), plan_sent_week: nextWeek },
      { endpoint: fcm("morning"), plan_sent_week: nextWeek },
      { endpoint: fcm("partner"), plan_sent_week: nextWeek },
    ]);
  });

  it("reminds when next week is only partly planned", async () => {
    for (const date of days.slice(0, 6)) await plan(date);
    await addDevice("plan-editor", fcm("one"));
    expect((await sendPlanReminders(env, wednesday)).sent).toBe(1);
  });

  it("stays quiet when every day has a dish or nobody home, like the bar", async () => {
    for (const date of days.slice(0, 6)) await plan(date);
    await plan(days[6] ?? "", {
      dish: "",
      away: ["editor@example.test", "partner@example.test"],
    });
    await addDevice("plan-editor", fcm("one"));

    expect(await sendPlanReminders(env, wednesday)).toEqual({ due: 0, sent: 0, gone: 0 });
    expect(sent).toEqual([]);
  });

  it("counts a day with one person away and no dish as not planned", async () => {
    for (const date of days.slice(0, 6)) await plan(date);
    await plan(days[6] ?? "", { dish: "", away: ["editor@example.test"] });
    await addDevice("plan-editor", fcm("one"));
    expect((await sendPlanReminders(env, wednesday)).sent).toBe(1);
  });

  it("ignores this week's menu", async () => {
    await plan(addDays(days[0] ?? "", -7));
    await addDevice("plan-editor", fcm("one"));
    expect((await sendPlanReminders(env, wednesday)).sent).toBe(1);
  });

  it("does nothing outside Wednesday morning", async () => {
    await addDevice("plan-editor", fcm("one"));
    await sendPlanReminders(env, at("2026-12-16T07:00:00Z"));
    await sendPlanReminders(env, at("2026-12-17T08:00:00Z"));
    expect(sent).toEqual([]);
  });

  it("sends once per device per week, also when runs repeat or overlap", async () => {
    await addDevice("plan-editor", fcm("one"));
    await addDevice("plan-partner", fcm("two"));

    await Promise.all([sendPlanReminders(env, wednesday), sendPlanReminders(env, wednesday)]);
    await sendPlanReminders(env, at("2026-12-16T09:00:00Z"));
    await sendPlanReminders(env, at("2026-12-16T10:00:00Z"));

    expect(sent.sort()).toEqual([fcm("one"), fcm("two")]);
  });

  it("reminds again the next week", async () => {
    await addDevice("plan-editor", fcm("one"));
    await sendPlanReminders(env, wednesday);
    await sendPlanReminders(env, at("2026-12-23T08:00:00Z"));
    expect(sent).toEqual([fcm("one"), fcm("one")]);
    expect((await claimed())[0]).toMatchObject({ plan_sent_week: "2026-W53" });
  });

  it("skips devices of someone who is no longer an editor", async () => {
    await addDevice("plan-former", fcm("former"));
    await sendPlanReminders(env, wednesday);
    expect(sent).toEqual([]);
  });

  it("removes a device the push service no longer knows", async () => {
    await addDevice("plan-editor", fcm("gone"));
    status = 410;
    expect(await sendPlanReminders(env, wednesday)).toEqual({ due: 1, sent: 0, gone: 1 });
    expect(await claimed()).toEqual([]);
  });

  it("gives the claim back after a push service error, so the next hour tries again", async () => {
    await addDevice("plan-editor", fcm("flaky"));
    status = 500;
    await sendPlanReminders(env, wednesday);
    expect((await claimed())[0]).toMatchObject({ plan_sent_week: null });
    status = 201;
    await sendPlanReminders(env, at("2026-12-16T09:00:00Z"));
    expect(sent).toEqual([fcm("flaky"), fcm("flaky")]);
    expect((await claimed())[0]).toMatchObject({ plan_sent_week: nextWeek });
  });

  it("sends at most 6 pushes per run and the rest the next hour", async () => {
    for (let index = 0; index < 8; index++) {
      await addDevice("plan-editor", fcm(`d${index}`));
    }
    expect((await sendPlanReminders(env, wednesday)).sent).toBe(6);
    expect((await sendPlanReminders(env, at("2026-12-16T09:00:00Z"))).sent).toBe(2);
    expect(new Set(sent).size).toBe(8);
  });

  it("sends nothing without a VAPID key", async () => {
    await addDevice("plan-editor", fcm("one"));
    const keyless = { ...env, VAPID_PRIVATE_KEY: "" } as Env;
    expect(await sendPlanReminders(keyless, wednesday)).toEqual({ due: 0, sent: 0, gone: 0 });
    expect(sent).toEqual([]);
  });

  it("runs from the hourly Cron Trigger next to the freezer reminders", async () => {
    await addDevice("plan-editor", fcm("one"));
    const waits: Promise<unknown>[] = [];
    await worker.scheduled?.(
      {
        cron: "0 * * * *",
        scheduledTime: wednesday.getTime(),
        noRetry: () => {},
      } as ScheduledController,
      env,
      {
        waitUntil: (promise: Promise<unknown>) => waits.push(promise),
      } as unknown as ExecutionContext,
    );
    await Promise.all(waits);
    expect(sent).toEqual([fcm("one")]);
  });

  it("still sends the plan push when the freezer run fails", async () => {
    await addDevice("plan-editor", fcm("one"));
    const broken = {
      ...env,
      DB: new Proxy(env.DB, {
        get(target, key) {
          if (key === "prepare") {
            return (sql: string) => {
              if (sql.includes("last_sent_key")) throw new Error("freezer query broke");
              return target.prepare(sql);
            };
          }
          const value = Reflect.get(target, key);
          return typeof value === "function" ? value.bind(target) : value;
        },
      }),
    } as Env;
    const waits: Promise<unknown>[] = [];
    await worker.scheduled?.(
      {
        cron: "0 * * * *",
        scheduledTime: wednesday.getTime(),
        noRetry: () => {},
      } as ScheduledController,
      broken,
      {
        waitUntil: (promise: Promise<unknown>) => waits.push(promise),
      } as unknown as ExecutionContext,
    );
    const settled = await Promise.allSettled(waits);
    expect(settled.some((result) => result.status === "rejected")).toBe(true);
    expect(sent).toEqual([fcm("one")]);
  });
});
