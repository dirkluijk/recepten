import type { PushDeviceBody, ReminderMode } from "../../shared/schema.ts";

const maxDevicesPerEditor = 10;

export interface PushDevice {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  mode: ReminderMode;
  hour: number;
}

/** What the app shows on Mijn > Meldingen for this device. */
export interface DeviceSettings {
  mode: ReminderMode;
  hour: number;
  freezerOn: boolean;
  planOn: boolean;
  planWeekday: number;
  planHour: number;
  commentsOn: boolean;
}

interface SettingsRow {
  mode: ReminderMode;
  hour: number;
  freezer_on: number;
  plan_on: number;
  plan_weekday: number;
  plan_hour: number;
  comments_on: number;
}

const settingsColumns = "mode, hour, freezer_on, plan_on, plan_weekday, plan_hour, comments_on";

function toSettings(row: SettingsRow): DeviceSettings {
  return {
    mode: row.mode,
    hour: row.hour,
    freezerOn: row.freezer_on === 1,
    planOn: row.plan_on === 1,
    planWeekday: row.plan_weekday,
    planHour: row.plan_hour,
    commentsOn: row.comments_on === 1,
  };
}

const flag = (value: boolean | undefined) => (value === undefined ? null : Number(value));

/** Adds or updates this device; a device that was signed in as someone else moves over. */
export async function saveDevice(
  db: D1Database,
  userId: string,
  body: PushDeviceBody,
): Promise<DeviceSettings> {
  const { endpoint, keys } = body.subscription;
  const [saved] = await db.batch<SettingsRow>([
    db
      .prepare(
        `INSERT INTO push_subscriptions
           (user_id, endpoint, p256dh, auth, mode, hour, freezer_on, plan_on, plan_weekday, plan_hour,
            comments_on)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, COALESCE(?7, 1), COALESCE(?8, 1), COALESCE(?9, 3), COALESCE(?10, 9),
           COALESCE(?11, 1))
         ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id,
           p256dh = excluded.p256dh, auth = excluded.auth,
           mode = excluded.mode, hour = excluded.hour,
           freezer_on = COALESCE(?7, freezer_on), plan_on = COALESCE(?8, plan_on),
           plan_weekday = COALESCE(?9, plan_weekday), plan_hour = COALESCE(?10, plan_hour),
           comments_on = COALESCE(?11, comments_on)
         RETURNING ${settingsColumns}`,
      )
      .bind(
        userId,
        endpoint,
        keys.p256dh,
        keys.auth,
        body.mode,
        body.hour,
        flag(body.freezerOn),
        flag(body.planOn),
        body.planWeekday ?? null,
        body.planHour ?? null,
        flag(body.commentsOn),
      ),
    db
      .prepare(
        `DELETE FROM push_subscriptions WHERE user_id = ? AND id NOT IN (
           SELECT id FROM push_subscriptions WHERE user_id = ? ORDER BY id DESC LIMIT ?)`,
      )
      .bind(userId, userId, maxDevicesPerEditor),
  ]);
  const row = saved?.results[0];
  if (!row) throw new Error("push device was not saved");
  return toSettings(row);
}

export async function findDevice(
  db: D1Database,
  userId: string,
  endpoint: string,
): Promise<PushDevice | null> {
  return db
    .prepare(
      "SELECT id, endpoint, p256dh, auth, mode, hour FROM push_subscriptions WHERE user_id = ? AND endpoint = ?",
    )
    .bind(userId, endpoint)
    .first<PushDevice>();
}

export async function findSettings(
  db: D1Database,
  userId: string,
  endpoint: string,
): Promise<DeviceSettings | null> {
  const row = await db
    .prepare(`SELECT ${settingsColumns} FROM push_subscriptions WHERE user_id = ? AND endpoint = ?`)
    .bind(userId, endpoint)
    .first<SettingsRow>();
  return row ? toSettings(row) : null;
}

export async function deleteDevice(db: D1Database, userId: string, endpoint: string) {
  await db
    .prepare("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?")
    .bind(userId, endpoint)
    .run();
}

export async function deleteDeviceById(db: D1Database, id: number) {
  await db.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(id).run();
}
