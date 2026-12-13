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

/** Adds or updates this device; a device that was signed in as someone else moves over. */
export async function saveDevice(db: D1Database, userId: string, body: PushDeviceBody) {
  const { endpoint, keys } = body.subscription;
  await db.batch([
    db
      .prepare(
        `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, mode, hour)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id,
           p256dh = excluded.p256dh, auth = excluded.auth,
           mode = excluded.mode, hour = excluded.hour`,
      )
      .bind(userId, endpoint, keys.p256dh, keys.auth, body.mode, body.hour),
    db
      .prepare(
        `DELETE FROM push_subscriptions WHERE user_id = ? AND id NOT IN (
           SELECT id FROM push_subscriptions WHERE user_id = ? ORDER BY id DESC LIMIT ?)`,
      )
      .bind(userId, userId, maxDevicesPerEditor),
  ]);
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

export async function deleteDevice(db: D1Database, userId: string, endpoint: string) {
  await db
    .prepare("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?")
    .bind(userId, endpoint)
    .run();
}

export async function deleteDeviceById(db: D1Database, id: number) {
  await db.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(id).run();
}
