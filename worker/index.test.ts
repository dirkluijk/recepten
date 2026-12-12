import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

describe("API worker", () => {
  it("GET /api/health returns ok", async () => {
    const response = await exports.default.fetch("http://example.com/api/health");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("returns 404 for unknown API routes", async () => {
    const response = await exports.default.fetch("http://example.com/api/nope");

    expect(response.status).toBe(404);
  });
});
