import { describe, expect, it } from "vitest";
import { deviceName } from "./client.ts";

describe("deviceName", () => {
  it.each([
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X)", "iPhone"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 15_5)", "Mac"],
    ["Mozilla/5.0 (Linux; Android 16; Pixel 9)", "Android"],
    ["curl/8", "Passkey"],
  ])("names %s %s", (userAgent, name) => {
    expect(deviceName(userAgent)).toBe(name);
  });
});
