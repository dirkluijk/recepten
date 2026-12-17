import type { ReminderMode } from "../../shared/schema.ts";
import { isIos, isStandalone } from "../lib/install.ts";

/** One device's reminders: the freezer one (mode and hour), 'Plan volgende week' and new comments. */
export interface ReminderSettings {
  mode: ReminderMode;
  hour: number;
  freezerOn: boolean;
  planOn: boolean;
  /** ISO weekday, 1 = Monday to 7 = Sunday. */
  planWeekday: number;
  planHour: number;
  /** A push when another editor writes a comment on a recipe; on unless turned off. */
  commentsOn: boolean;
}

export const defaultHour: Record<ReminderMode, number> = { evening: 20, morning: 7 };

export const defaultSettings: ReminderSettings = {
  mode: "evening",
  hour: defaultHour.evening,
  freezerOn: true,
  planOn: true,
  planWeekday: 3,
  planHour: 9,
  commentsOn: true,
};

/** What this device can do: iOS only delivers push to the app on the Home Screen. */
export type PushSupport = "ok" | "ios-browser" | "unsupported" | "denied";

export function pushSupport(): PushSupport {
  if (isIos() && !isStandalone()) return "ios-browser";
  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    return "unsupported";
  }
  return Notification.permission === "denied" ? "denied" : "ok";
}

async function request(method: string, path: string, body?: unknown): Promise<Response> {
  const response = await fetch(path, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? "Dat lukt nu niet. Probeer het later opnieuw.");
  }
  return response;
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  // getRegistration first: ready never settles when no service worker is registered (dev).
  if (!(await navigator.serviceWorker.getRegistration())) return null;
  return navigator.serviceWorker.ready;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  return (await registration())?.pushManager.getSubscription() ?? null;
}

function deviceBody(subscription: PushSubscription, settings: ReminderSettings) {
  const json = subscription.toJSON();
  return {
    subscription: {
      endpoint: subscription.endpoint,
      keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
    },
    ...settings,
  };
}

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function sameKey(subscription: PushSubscription, key: Uint8Array): boolean {
  const current = subscription.options.applicationServerKey;
  if (!current) return false;
  const bytes = new Uint8Array(current);
  return bytes.length === key.length && bytes.every((byte, index) => byte === key[index]);
}

/** This device's reminder, or null when it is off (or the server no longer knows it). */
export async function loadReminder(): Promise<ReminderSettings | null> {
  const subscription = await currentSubscription();
  if (!subscription) return null;
  const response = await request("POST", "/api/push/devices/find", {
    endpoint: subscription.endpoint,
  });
  return (await response.json()) as ReminderSettings | null;
}

export async function fetchPublicKey(): Promise<string> {
  const response = await request("GET", "/api/push/key");
  return ((await response.json()) as { publicKey: string }).publicKey;
}

/**
 * Call straight from the tap: iOS only shows the permission prompt for a user gesture, so the
 * permission request comes before anything else is awaited.
 */
export async function enableReminder(publicKey: string, settings: ReminderSettings) {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Zonder toestemming voor meldingen kan de herinnering niet aan.");
  }
  const worker = await registration();
  if (!worker)
    throw new Error("De app is nog niet klaar voor meldingen. Herlaad en probeer opnieuw.");
  const key = keyBytes(publicKey);
  let subscription = await worker.pushManager.getSubscription();
  if (subscription && !sameKey(subscription, key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await worker.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: key,
  });
  await request("PUT", "/api/push/devices", deviceBody(subscription, settings));
}

export async function updateReminder(settings: ReminderSettings) {
  const subscription = await currentSubscription();
  if (!subscription) throw new Error("De herinnering staat niet meer aan op dit apparaat.");
  await request("PUT", "/api/push/devices", deviceBody(subscription, settings));
}

export async function disableReminder() {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await request("DELETE", "/api/push/devices", { endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}

/**
 * On logout: removes this device's reminder while the session still exists, so a device that is
 * no longer signed in gets no dish names. Never blocks the logout itself.
 */
export async function forgetReminder() {
  if (!("serviceWorker" in navigator)) return;
  try {
    await disableReminder();
  } catch {
    // The server could not be told: drop the browser's subscription anyway, so the push service
    // answers 410 on the next reminder and the Worker removes the device then.
    await currentSubscription()
      .then((subscription) => subscription?.unsubscribe())
      .catch(() => {});
  }
}

export async function sendTestReminder() {
  const subscription = await currentSubscription();
  if (!subscription) throw new Error("De herinnering staat niet meer aan op dit apparaat.");
  await request("POST", "/api/push/devices/test", { endpoint: subscription.endpoint });
}
