import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { isAllowedHost } from "./host.ts";
import worker from "./index.ts";

const assets = {
  fetch: async () =>
    new Response("<!doctype html><div id=root></div>", {
      headers: { "content-type": "text/html" },
    }),
} as unknown as Fetcher;

const fetchAt = (url: string, init?: RequestInit) =>
  worker.fetch(
    new Request(url, init) as Request<unknown, IncomingRequestCfProperties>,
    { ...env, ASSETS: assets, APP_HOST: "recepten.dirkluijk.nl" },
    {
      waitUntil: () => {},
      passThroughOnException: () => {},
      props: {},
    } as unknown as ExecutionContext,
  );

describe("the old workers.dev address", () => {
  it("sends pages and API reads to the new domain with path and query", async () => {
    for (const path of ["/", "/recept/rendang?p=4", "/api/recipes", "/boek?recept=rendang"]) {
      const response = await fetchAt(`https://recepten.dirkluijk.workers.dev${path}`, {
        redirect: "manual",
      });
      expect(response.status).toBe(301);
      expect(response.headers.get("location")).toBe(`https://recepten.dirkluijk.nl${path}`);
    }
  });

  it("keeps the method for writes", async () => {
    const response = await fetchAt("https://recepten.dirkluijk.workers.dev/api/edit/recipes", {
      method: "POST",
      redirect: "manual",
    });

    expect(response.status).toBe(308);
  });

  it("replaces an installed app's service worker with one that cleans up and moves on", async () => {
    const response = await fetchAt("https://recepten.dirkluijk.workers.dev/sw.js");
    const script = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("javascript");
    expect(response.headers.get("cache-control")).toBe("no-cache");
    expect(script).toContain("registration.unregister()");
    expect(script).toContain('"https://recepten.dirkluijk.nl"');
  });
});

describe("the app's own address", () => {
  it("moves plain http to https, because passkeys and the service worker need it", async () => {
    const response = await fetchAt("http://recepten.dirkluijk.nl/recept/rendang?p=2", {
      redirect: "manual",
    });

    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe(
      "https://recepten.dirkluijk.nl/recept/rendang?p=2",
    );
  });

  it("serves the app", async () => {
    const response = await fetchAt("https://recepten.dirkluijk.nl/");

    expect(response.status).toBe(200);
    expect(await response.text()).toContain("<div id=root>");
  });
});

describe("isAllowedHost", () => {
  it("allows the app host and local development only", () => {
    const appEnv = { APP_HOST: "recepten.dirkluijk.nl" } as const;
    expect(isAllowedHost("recepten.dirkluijk.nl", appEnv)).toBe(true);
    expect(isAllowedHost("localhost", appEnv)).toBe(true);
    expect(isAllowedHost("127.0.0.1", appEnv)).toBe(true);
    expect(isAllowedHost("recepten.dirkluijk.workers.dev", appEnv)).toBe(false);
    expect(isAllowedHost("evil.example", appEnv)).toBe(false);
  });
});
