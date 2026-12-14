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

const planHour = 9;
const catchUpHours = 3;
const wednesday = 3;

/** The ISO week to plan, on Wednesday from 09:00 Dutch time for a couple of hours; else null. */
export function duePlanWeek(now: Date): string | null {
  const clock = amsterdamClock(now);
  if (new Date(`${clock.date}T12:00:00Z`).getUTCDay() !== wednesday) return null;
  const late = clock.hour - planHour;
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

type DeviceRow = PushDevice & { email: string };

/**
 * 'Plan volgende week' to every editor device with push on, when next week still needs planning
 * by the same rule as the bar in the week menu. A device is claimed for the week before its push,
 * so runs that repeat or overlap send it once; a failed push gives the claim back.
 */
export async function sendPlanReminders(env: Env, now: Date) {
  const none = { due: 0, sent: 0, gone: 0 };
  const week = duePlanWeek(now);
  if (!week || !pushConfigured(env)) return none;

  const { results } = await env.DB.prepare(
    `SELECT s.id, s.endpoint, s.p256dh, s.auth, s.mode, s.hour, u.email
     FROM push_subscriptions s JOIN "user" u ON u.id = s.user_id
     WHERE s.plan_sent_week IS NULL OR s.plan_sent_week <> ? ORDER BY s.id`,
  )
    .bind(week)
    .all<DeviceRow>();
  const devices = results.filter((device) => isEditor(env, device.email));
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
