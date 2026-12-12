import { afterEach, describe, expect, it, vi } from "vitest";
import type { Recipe } from "../../shared/types.ts";
import { recipes } from "../test/render.tsx";
import { apiCache, photoCache } from "./caches.ts";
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
  it("fetches whatever the service worker has not cached yet, including photos", async () => {
    const store = fakeCaches({ [apiCache]: ["/api/chapters", "/api/labels", "/api/units"] });
    const fetched: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      fetched.push(url);
      const cacheName = url.startsWith("/api/photos/") ? photoCache : apiCache;
      store.set(cacheName, new Set([...(store.get(cacheName) ?? []), url]));
      return new Response("");
    });

    expect(await prepareOffline(withPhoto, true)).toBe(true);
    expect(fetched).toEqual(["/api/recipes", "/api/photos/pasta.jpg"]);
  });

  it("only checks the cache while offline", async () => {
    fakeCaches({ [apiCache]: ["/api/chapters", "/api/labels", "/api/units", "/api/recipes"] });
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    expect(await prepareOffline(recipes, false)).toBe(true);
    expect(await prepareOffline(withPhoto, false)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
});
