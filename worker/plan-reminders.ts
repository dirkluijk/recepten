import { plannedDays } from "../shared/plan.ts";
import { addWeeks, isoWeekOf } from "../shared/week.ts";
import { isEditor } from "./auth/editors.ts";
import { getWeek } from "./db/menu.ts";
import { deleteDeviceById, type PushDevice } from "./db/push.ts";
import { type PushNotice, type PushResult, pushConfigured, sendPush } from "./push.ts";
import { amsterdamClock } from "./reminders.ts";

// Runs in the same hourly Cron invocation as the freezer reminders and shares its 50 subrequests:
// one read of the devices, three for next week's menu, then per device a claim, a push and at
// worst a release or removal. 4 + 3 x 6 here plus 2 + 2 x 12 for the freezer stays at 48.
export const maxPlanPushesPerRun = 6;

// A missed run still sends within this many hours after the chosen one, never past midnight.
const catchUpHours = 3;

/** ISO weekday, 1 = Monday to 7 = Sunday. */
const isoWeekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() || 7;

interface PlanSchedule {
  weekday: number;
  hour: number;
}

/**
 * The ISO week to plan (the week after today) when a device's chosen weekday and hour have come
 * on the Dutch clock, for a few hours; else null. A 02:00 that spring skips sends at 03:00; the
 * 02:00 that autumn repeats is due twice, and the claim per week keeps that to one push.
 */
export function duePlanWeek(schedule: PlanSchedule, now: Date): string | null {
  const clock = amsterdamClock(now);
  if (isoWeekday(clock.date) !== schedule.weekday) return null;
  const late = clock.hour - schedule.hour;
  if (late < 0 || late >= catchUpHours) return null;
  return addWeeks(isoWeekOf(clock.date), 1);
}

export function planNotice(week: string, planned: number): PushNotice {
  return {
    title: "Plan volgende week",
    body: planned === 0 ? "Er staat nog niets op het weekmenu." : `${planned} van 7 dagen gepland.`,
    url: `/weekmenu?week=${week}`,
    tag: `plan-${week}`,
  };
}

type DeviceRow = PushDevice & { email: string; plan_weekday: number; plan_hour: number };

/**
 * 'Plan volgende week' to every editor device with the plan reminder on, at its own weekday and
 * hour, when next week still needs planning by the same rule as the bar in the week menu. A
 * device is claimed for the week before its push, so runs that repeat or overlap send it once;
 * a failed push gives the claim back.
 */
export async function sendPlanReminders(env: Env, now: Date) {
  const none = { due: 0, sent: 0, gone: 0 };
  if (!pushConfigured(env)) return none;
  const today = amsterdamClock(now).date;
  const week = addWeeks(isoWeekOf(today), 1);

  const { results } = await env.DB.prepare(
    `SELECT s.id, s.endpoint, s.p256dh, s.auth, s.mode, s.hour, s.plan_weekday, s.plan_hour, u.email
     FROM push_subscriptions s JOIN "user" u ON u.id = s.user_id
     WHERE s.plan_on = 1 AND s.plan_weekday = ?
       AND (s.plan_sent_week IS NULL OR s.plan_sent_week <> ?) ORDER BY s.id`,
  )
    .bind(isoWeekday(today), week)
    .all<DeviceRow>();
  const devices = results.filter(
    (device) =>
      isEditor(env, device.email) &&
      duePlanWeek({ weekday: device.plan_weekday, hour: device.plan_hour }, now) === week,
  );
  if (devices.length === 0) return none;

  const planned = plannedDays(await getWeek(env, week));
  if (planned >= 7) return none;

  const notice = planNotice(week, planned);
  const batch = devices.slice(0, maxPlanPushesPerRun);
  const outcomes = await Promise.all(
    batch.map(async (device): Promise<PushResult | "taken"> => {
      const claim = await env.DB.prepare(
        `UPDATE push_subscriptions SET plan_sent_week = ?
         WHERE id = ? AND (plan_sent_week IS NULL OR plan_sent_week <> ?)
         RETURNING id`,
      )
        .bind(week, device.id, week)
        .first<{ id: number }>();
      if (!claim) return "taken";
      let result: PushResult;
      try {
        result = await sendPush(env, device, notice);
      } catch (error) {
        console.error("plan reminder failed", error);
        result = "failed";
      }
      if (result === "gone") {
        await deleteDeviceById(env.DB, device.id);
      } else if (result === "failed") {
        await env.DB.prepare(
          "UPDATE push_subscriptions SET plan_sent_week = NULL WHERE id = ? AND plan_sent_week = ?",
        )
          .bind(device.id, week)
          .run();
      }
      return result;
    }),
  );
  return {
    due: outcomes.filter((outcome) => outcome !== "taken").length,
    sent: outcomes.filter((outcome) => outcome === "sent").length,
    gone: outcomes.filter((outcome) => outcome === "gone").length,
  };
}
