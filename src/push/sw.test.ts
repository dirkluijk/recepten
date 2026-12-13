import { describe, expect, it, vi } from "vitest";
import source from "../../public/push-sw.js?raw";

type Listener = (event: unknown) => void;

function loadWorker({
  windows = [] as unknown[],
  setAppBadge = undefined as undefined | ((count: number) => Promise<void>),
} = {}) {
  const listeners = new Map<string, Listener>();
  const self = {
    location: { origin: "https://recepten.example.test" },
    navigator: setAppBadge ? { setAppBadge } : {},
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    registration: { showNotification: vi.fn(async () => {}) },
    clients: {
      matchAll: vi.fn(async () => windows),
      openWindow: vi.fn(async (url: string) => ({ url })),
    },
  };
  new Function("self", source)(self);
  const dispatch = async (type: string, event: object) => {
    let done: Promise<unknown> = Promise.resolve();
    listeners.get(type)?.({ ...event, waitUntil: (promise: Promise<unknown>) => (done = promise) });
    await done;
  };
  return { self, dispatch };
}

const pushOf = (data: unknown) => ({
  data: {
    json: () => (typeof data === "string" ? JSON.parse(data) : data),
  },
});

describe("push service worker", () => {
  it("shows the notice with the week menu as target", async () => {
    const { self, dispatch } = loadWorker();
    await dispatch(
      "push",
      pushOf({ title: "Testmelding", body: "Zo ziet het eruit.", url: "/weekmenu", tag: "test" }),
    );
    expect(self.registration.showNotification).toHaveBeenCalledWith("Testmelding", {
      body: "Zo ziet het eruit.",
      tag: "test",
      icon: "/icons/pwa-192x192.png",
      data: { url: "/weekmenu" },
    });
  });

  it("sets the app badge for a reminder where supported", async () => {
    const setAppBadge = vi.fn(async () => {});
    const { dispatch } = loadWorker({ setAppBadge });
    await dispatch("push", pushOf({ title: "Testmelding", body: "", url: "/weekmenu", tag: "t" }));
    expect(setAppBadge).not.toHaveBeenCalled();
    await dispatch(
      "push",
      pushOf({
        title: "Zalm uit de vriezer halen",
        body: "",
        url: "/weekmenu",
        tag: "f",
        badge: true,
      }),
    );
    expect(setAppBadge).toHaveBeenCalledWith(1);
  });

  it("shows a reminder without badge support", async () => {
    const { self, dispatch } = loadWorker();
    await dispatch(
      "push",
      pushOf({ title: "Zalm", body: "", url: "/weekmenu", tag: "f", badge: true }),
    );
    expect(self.registration.showNotification).toHaveBeenCalled();
  });

  it("still shows a notification for a push it cannot read", async () => {
    const { self, dispatch } = loadWorker();
    await dispatch("push", pushOf("not json"));
    await dispatch("push", { data: null });
    expect(self.registration.showNotification).toHaveBeenCalledTimes(2);
    expect(self.registration.showNotification).toHaveBeenLastCalledWith(
      "Recepten",
      expect.objectContaining({ data: { url: "/weekmenu" } }),
    );
  });

  it("never links outside the app", async () => {
    const { self, dispatch } = loadWorker();
    await dispatch("push", pushOf({ title: "x", body: "", url: "https://evil.test/", tag: "t" }));
    await dispatch("push", pushOf({ title: "x", body: "", url: "//evil.test/", tag: "t" }));
    await dispatch("push", pushOf({ title: "x", body: "", url: "/\\evil.test/", tag: "t" }));
    await dispatch("push", pushOf({ title: "x", body: "", url: "/\t/evil.test/", tag: "t" }));
    for (const [, options] of self.registration.showNotification.mock.calls as unknown as [
      string,
      { data: { url: string } },
    ][]) {
      expect(options.data.url).toBe("/weekmenu");
    }
  });

  it("keeps a path of the app itself", async () => {
    const { self, dispatch } = loadWorker();
    await dispatch(
      "push",
      pushOf({ title: "x", body: "", url: "/weekmenu/vriezer?x=1", tag: "t" }),
    );
    expect(self.registration.showNotification).toHaveBeenCalledWith(
      "x",
      expect.objectContaining({ data: { url: "/weekmenu/vriezer?x=1" } }),
    );
  });

  it("opens the week menu on tap when the app is closed", async () => {
    const { self, dispatch } = loadWorker();
    const close = vi.fn();
    await dispatch("notificationclick", { notification: { close, data: { url: "/weekmenu" } } });
    expect(close).toHaveBeenCalled();
    expect(self.clients.openWindow).toHaveBeenCalledWith("https://recepten.example.test/weekmenu");
  });

  it("focuses an open app and moves it to the week menu", async () => {
    const client = {
      url: "https://recepten.example.test/recept/zalm",
      focus: vi.fn(async () => client),
      navigate: vi.fn(async (url: string) => ({ url })),
    };
    const { self, dispatch } = loadWorker({ windows: [client] });
    await dispatch("notificationclick", {
      notification: { close: () => {}, data: { url: "/weekmenu" } },
    });
    expect(client.focus).toHaveBeenCalled();
    expect(client.navigate).toHaveBeenCalledWith("https://recepten.example.test/weekmenu");
    expect(self.clients.openWindow).not.toHaveBeenCalled();
  });
});
