import { buildPushPayload } from "@block65/webcrypto-web-push";
import type { PushDevice } from "./db/push.ts";

/** What the service worker shows (public/push-sw.js). */
export interface PushNotice {
  title: string;
  body: string;
  url: string;
  tag: string;
  badge?: boolean;
}

/** Without the VAPID_PRIVATE_KEY secret nothing can be signed, so push stays off as a whole. */
export function pushConfigured(env: Pick<Env, "VAPID_PRIVATE_KEY">): boolean {
  return Boolean(env.VAPID_PRIVATE_KEY?.trim());
}

export type PushResult = "sent" | "gone" | "failed";

/**
 * Encrypts and posts one notice to a device. "gone" means the push service no longer knows it
 * (404 or 410, a reinstalled app or revoked permission): the caller removes the device.
 */
export async function sendPush(
  env: Env,
  device: PushDevice,
  notice: PushNotice,
  ttlSeconds = 12 * 60 * 60,
): Promise<PushResult> {
  const payload = await buildPushPayload(
    {
      data: JSON.stringify(notice),
      options: { ttl: ttlSeconds, urgency: "normal", topic: notice.tag },
    },
    {
      endpoint: device.endpoint,
      expirationTime: null,
      keys: { p256dh: device.p256dh, auth: device.auth },
    },
    {
      subject: `https://${env.APP_HOST}`,
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
    },
  );
  const response = await fetch(device.endpoint, payload);
  if (response.status === 404 || response.status === 410) return "gone";
  if (!response.ok) {
    console.warn("push failed", response.status, new URL(device.endpoint).hostname);
    return "failed";
  }
  return "sent";
}
