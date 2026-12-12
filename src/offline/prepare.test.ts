import { afterEach, describe, expect, it, vi } from "vitest";
import type { Recipe } from "../../shared/types.ts";
import { recipes } from "../test/render.tsx";
import { apiCache } from "./caches.ts";
import { prepareOffline } from "./prepare.ts";

function fakeCaches(initial: Record<string, string[]>) {
  const store = new Map(Object.entries(initial).map(([name, urls]) => [name, new Set(urls)]));
  vi.stubGlobal("caches", {
    open: async (name: string) => ({
      match: async (url: string) => (store.get(name)?.has(url) ? new Response("") : undefined),
    }),
  });
  return store;
}

const withPhoto: Recipe[] = recipes.map((recipe, index) =>
  index === 0 ? { ...recipe, photoKey: "pasta.jpg" } : recipe,
);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("prepareOffline", () => {
  it("fetches the book data the service worker has not cached yet, but no photos", async () => {
    const store = fakeCaches({ [apiCache]: ["/api/chapters", "/api/labels", "/api/units"] });
    const fetched: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      fetched.push(url);
      store.set(apiCache, new Set([...(store.get(apiCache) ?? []), url]));
      return new Response("");
    });

    expect(await prepareOffline(withPhoto, true)).toBe(true);
    expect(fetched).toEqual(["/api/recipes"]);
  });

  it("only checks the cache while offline", async () => {
    fakeCaches({ [apiCache]: ["/api/chapters", "/api/labels", "/api/units"] });
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    expect(await prepareOffline(recipes, false)).toBe(false);
    fakeCaches({ [apiCache]: ["/api/chapters", "/api/labels", "/api/units", "/api/recipes"] });
    expect(await prepareOffline(withPhoto, false)).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
});
