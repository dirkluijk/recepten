import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import headersFile from "../public/_headers?raw";
import robots from "../public/robots.txt?raw";
import worker from "./index.ts";

const files: Record<string, { body: string; type: string }> = {
  "/": { body: "<!doctype html><div id=root></div>", type: "text/html" },
  "/robots.txt": { body: robots, type: "text/plain" },
  "/sw.js": { body: "self;", type: "text/javascript" },
};

// The asset layer with not_found_handling "none"; its responses are immutable, like real ones.
const assets = {
  fetch: async (input: RequestInfo) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    const file = files[pathname];
    const response = file
      ? new Response(file.body, { headers: { "content-type": file.type } })
      : new Response("Not Found", { status: 404 });
    return Object.freeze(response);
  },
} as unknown as Fetcher;

const get = (url: string) =>
  worker.fetch(
    new Request(url) as Request<unknown, IncomingRequestCfProperties>,
    { ...env, ASSETS: assets, APP_HOST: "recepten.dirkluijk.nl" },
    { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext,
  );

const app = (path: string) => get(`https://recepten.dirkluijk.nl${path}`);

describe("search engines", () => {
  it("are asked not to crawl anything", () => {
    expect(robots).toBe("User-agent: *\nDisallow: /\n");
  });

  it("serve robots.txt as the text file, not the app shell", async () => {
    const response = await app("/robots.txt");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/plain");
    expect(await response.text()).toBe(robots);
  });

  it("are told not to index or follow any response the Worker sends", async () => {
    for (const response of [
      await app("/"),
      await app("/weekmenu"),
      await app("/recept/bestaat-niet"),
      await app("/robots.txt"),
      await app("/sw.js"),
      await app("/assets/gone.js"),
      await app("/api/health"),
      await app("/api/recipes"),
      await app("/api/nope"),
      await get("http://recepten.dirkluijk.nl/"),
      await get("https://recepten.example.workers.dev/recept/x"),
    ]) {
      expect(response.headers.get("x-robots-tag"), response.url || String(response.status)).toBe(
        "noindex, nofollow",
      );
    }
  });

  it("keep link previews working for shared recipe links", async () => {
    const response = await app("/recept/bestaat-niet");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
  });

  it("get the same header on files the asset layer serves without the Worker", () => {
    expect(headersFile).toMatch(/^\/\*\n {2}X-Robots-Tag: noindex, nofollow\n/m);
  });
});
