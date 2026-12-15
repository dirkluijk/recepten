import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import wrangler from "../wrangler.jsonc?raw";
import worker from "./index.ts";

const shell = "<!doctype html><title>Ons receptenboek</title><div id=root></div>";

// Behaves like the asset layer with not_found_handling "none": only files that exist answer.
const assets = {
  fetch: async (input: RequestInfo) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    if (pathname === "/") {
      return new Response(shell, {
        headers: { "content-type": "text/html", "cache-control": "public, max-age=0" },
      });
    }
    if (pathname === "/sw.js") {
      return new Response("self;", { headers: { "content-type": "text/javascript" } });
    }
    return new Response("Not Found", { status: 404 });
  },
} as unknown as Fetcher;

const get = (path: string, init?: RequestInit) =>
  worker.fetch(
    new Request(`https://recepten.dirkluijk.nl${path}`, init) as Request<
      unknown,
      IncomingRequestCfProperties
    >,
    { ...env, ASSETS: assets, APP_HOST: "recepten.dirkluijk.nl" },
    {} as ExecutionContext,
  );

describe("static files", () => {
  it("answer a missing hashed asset with 404, not the app shell", async () => {
    for (const path of ["/assets/index-BNo_UIYu.js", "/assets/index-old.css", "/icons/gone.png"]) {
      const response = await get(path, { headers: { "sec-fetch-mode": "cors" } });

      expect(response.status, path).toBe(404);
      expect(response.headers.get("content-type") ?? "", path).not.toContain("text/html");
    }
  });

  it("answer a missing file with an extension with 404", async () => {
    const response = await get("/workbox-1234.js");

    expect(response.status).toBe(404);
  });

  it("serve files that exist as they are", async () => {
    const response = await get("/sw.js");

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("self;");
  });
});

describe("app routes", () => {
  it("get the app shell, never cached without asking", async () => {
    for (const path of ["/", "/weekmenu", "/recept/onbekend/bewerken"]) {
      const response = await get(path, { headers: { "sec-fetch-mode": "navigate" } });

      expect(response.status, path).toBe(200);
      expect(await response.text(), path).toBe(shell);
      expect(response.headers.get("cache-control"), path).toBe("no-cache");
    }
  });

  it("get the app shell for a recipe link preview, never cached without asking", async () => {
    const response = await get("/recept/bestaat-niet");

    expect(response.status).toBe(200);
    expect(await response.text()).toContain("<div id=root>");
    expect(response.headers.get("cache-control")).toBe("no-cache");
  });
});

describe("the asset layer", () => {
  it("has no index.html fallback of its own, so missing files reach a 404", () => {
    const config = JSON.parse(wrangler.replace(/^\s*\/\/.*$/gm, "")) as {
      assets: { not_found_handling?: string };
    };

    expect(config.assets.not_found_handling).toBe("none");
  });
});
