import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { currentOffer, dismissInstall, isDismissed, noteRecipeViewed } from "./install.ts";

function userAgent(value: string) {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(value);
}

describe("install offer", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("waits until a recipe has been opened", () => {
    userAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)");
    expect(currentOffer()).toBeNull();

    noteRecipeViewed();
    expect(currentOffer()).toBe("ios");
  });

  it("offers Chromium's prompt once the browser allows it", () => {
    userAgent("Mozilla/5.0 (Linux; Android 16) Chrome/150");
    noteRecipeViewed();
    expect(currentOffer()).toBeNull();

    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => {},
      userChoice: Promise.resolve({ outcome: "dismissed" as const }),
    });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(currentOffer()).toBe("prompt");

    window.dispatchEvent(new Event("appinstalled"));
    expect(currentOffer()).toBeNull();
  });

  it("stays quiet for 30 days after Niet nu", () => {
    userAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)");
    noteRecipeViewed();
    const now = Date.now();
    dismissInstall(now);

    expect(currentOffer()).toBeNull();
    expect(isDismissed(now + 29 * 24 * 60 * 60 * 1000)).toBe(true);
    expect(isDismissed(now + 31 * 24 * 60 * 60 * 1000)).toBe(false);
  });

  it("never shows in the installed app", () => {
    userAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)");
    noteRecipeViewed();
    Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
    expect(currentOffer()).toBeNull();
    Object.defineProperty(navigator, "standalone", { value: undefined, configurable: true });
  });
});
