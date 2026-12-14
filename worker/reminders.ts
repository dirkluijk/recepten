import type { ReminderMode } from "../shared/schema.ts";
import { addDays } from "../shared/week.ts";
import { isEditor } from "./auth/editors.ts";
import { deleteDeviceById, type PushDevice } from "./db/push.ts";
import { type PushNotice, type PushResult, pushConfigured, sendPush } from "./push.ts";

// One run an hour (Cron Trigger "0 * * * *"). Workers Free allows 50 subrequests and 10 ms CPU
// per run: two D1 reads, then per device one push and one D1 write. The Wednesday plan push
// (worker/plan-reminders.ts) shares the run: 2 + 2 x 12 here and at most 4 + 3 x 6 there.
// The rest follows an hour later, within the catch-up window.
const maxPushesPerRun = 12;

// A missed or late run still sends within this many hours after the chosen one.
const catchUpHours = 3;

const clockFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Amsterdam",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

/** The household's wall clock. Never a fixed offset: Intl follows the Dutch clock changes. */
export function amsterdamClock(now: Date): { date: string; hour: number } {
  const parts = Object.fromEntries(clockFormat.formatToParts(now).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

interface Schedule {
  mode: ReminderMode;
  hour: number;
  lastSentKey: string | null;
}

/**
 * The menu date a device should hear about now, or null. Due from the chosen hour on for a few
 * hours (so a missed run or the hour that spring skips still sends), never past midnight, and
 * keyed on menu date and mode so the hour that autumn repeats does not send twice.
 */
export function dueReminder(
  schedule: Schedule,
  now: Date,
): { menuDate: string; key: string } | null {
  const clock = amsterdamClock(now);
  const late = clock.hour - schedule.hour;
  if (late < 0 || late >= catchUpHours) return null;
  const menuDate = schedule.mode === "evening" ? addDays(clock.date, 1) : clock.date;
  const key = `${menuDate} ${schedule.mode}`;
  return key === schedule.lastSentKey ? null : { menuDate, key };
}

export function reminderNotice(mode: ReminderMode, menuDate: string, dishes: string[]): PushNotice {
  return {
    title: `${dishes.join(" en ")} uit de vriezer halen`,
    body:
      mode === "evening"
        ? "Leg het vanavond in de koelkast, dan is het morgen ontdooid."
        : "Staat vandaag op het weekmenu.",
    url: "/weekmenu",
    tag: `freezer-${menuDate}`,
    badge: true,
  };
}

type DeviceRow = PushDevice & { email: string; last_sent_key: string | null };

export async function sendDueReminders(env: Env, now: Date) {
  if (!pushConfigured(env)) {
    console.warn("freezer reminders skipped: VAPID_PRIVATE_KEY is not set");
    return { due: 0, sent: 0, gone: 0 };
  }
  const { results: devices } = await env.DB.prepare(
    `SELECT s.id, s.endpoint, s.p256dh, s.auth, s.mode, s.hour, s.last_sent_key, u.email
     FROM push_subscriptions s JOIN "user" u ON u.id = s.user_id
     WHERE s.freezer_on = 1 ORDER BY s.id`,
  ).all<DeviceRow>();

  const due = devices.flatMap((device) => {
    if (!isEditor(env, device.email)) return [];
    const reminder = dueReminder(
      { mode: device.mode, hour: device.hour, lastSentKey: device.last_sent_key },
      now,
    );
    return reminder ? [{ device, ...reminder }] : [];
  });
  if (due.length === 0) return { due: 0, sent: 0, gone: 0 };

  const dates = [...new Set(due.map((item) => item.menuDate))];
  const { results: dishes } = await env.DB.prepare(
    `SELECT date, text FROM menu_dishes WHERE source = 'freezer' AND date IN (${dates.map(() => "?").join(", ")})
     ORDER BY date, position`,
  )
    .bind(...dates)
    .all<{ date: string; text: string }>();
  const byDate = new Map<string, string[]>();
  for (const dish of dishes) byDate.set(dish.date, [...(byDate.get(dish.date) ?? []), dish.text]);

  const batch = due.filter((item) => byDate.has(item.menuDate)).slice(0, maxPushesPerRun);
  // Each device is stamped (or removed) right after its own push, so a run that gets cut off
  // never sends the finished devices again.
  const results = await Promise.all(
    batch.map(async (item) => {
      const notice = reminderNotice(
        item.device.mode,
        item.menuDate,
        byDate.get(item.menuDate) ?? [],
      );
      let result: PushResult;
      try {
        result = await sendPush(env, item.device, notice);
      } catch (error) {
        console.error("reminder failed", error);
        return "failed" as const;
      }
      if (result === "sent") {
        await env.DB.prepare(
          "UPDATE push_subscriptions SET last_sent_key = ?, last_sent_at = ? WHERE id = ?",
        )
          .bind(item.key, now.toISOString(), item.device.id)
          .run();
      } else if (result === "gone") {
        await deleteDeviceById(env.DB, item.device.id);
      }
      return result;
    }),
  );
  const sent = results.filter((result) => result === "sent").length;
  const gone = results.filter((result) => result === "gone").length;
  return { due: batch.length, sent, gone };
}
