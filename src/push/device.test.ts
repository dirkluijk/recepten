import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetReminder } from "./device.ts";

const endpoint = "https://fcm.googleapis.com/fcm/send/device-one";

function fakeServiceWorker(subscription: object | null) {
  const registration = { pushManager: { getSubscription: async () => subscription } };
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: async () => registration, ready: Promise.resolve(registration) },
  });
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "serviceWorker");
  vi.unstubAllGlobals();
});

describe("forgetReminder", () => {
  it("removes this device's reminder on the server and in the browser", async () => {
    const calls: { method: string; url: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      calls.push({ method: init.method ?? "GET", url, body: JSON.parse(String(init.body)) });
      return new Response(null, { status: 204 });
    });
    const unsubscribe = vi.fn(async () => true);
    fakeServiceWorker({ endpoint, unsubscribe });

    await forgetReminder();

    expect(calls).toEqual([{ method: "DELETE", url: "/api/push/devices", body: { endpoint } }]);
    expect(unsubscribe).toHaveBeenCalled();
  });

  it("does nothing for a device without a reminder", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    fakeServiceWorker(null);
    await forgetReminder();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("never blocks the logout", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("offline");
    });
    const unsubscribe = vi.fn(async () => true);
    fakeServiceWorker({ endpoint, unsubscribe });
    await expect(forgetReminder()).resolves.toBeUndefined();
    expect(unsubscribe).toHaveBeenCalled();
    Reflect.deleteProperty(navigator, "serviceWorker");
    await expect(forgetReminder()).resolves.toBeUndefined();
  });
});
