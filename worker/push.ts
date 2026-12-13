import { buildPushPayload } from "@block65/webcrypto-web-push";
import { deleteDeviceById, type PushDevice } from "./db/push.ts";

/** What the service worker shows (public/push-sw.js). */
export interface PushNotice {
  title: string;
  body: string;
  url: string;
  tag: string;
  badge?: boolean;
}

export type PushResult = "sent" | "gone" | "failed";

/**
 * Encrypts and posts one notice to a device. A device the push service no longer knows (404 or
 * 410) is removed, so a reinstalled app or revoked permission cleans itself up.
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
  if (response.status === 404 || response.status === 410) {
    await deleteDeviceById(env.DB, device.id);
    return "gone";
  }
  if (!response.ok) {
    console.warn("push failed", response.status, new URL(device.endpoint).hostname);
    return "failed";
  }
  return "sent";
}
