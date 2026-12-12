import type { Recipe } from "../../shared/types.ts";
import { apiCache, bookUrls, photoCache, photoUrl } from "./caches.ts";

async function isCached(cacheName: string, url: string): Promise<boolean> {
  const cache = await caches.open(cacheName);
  return (await cache.match(url)) !== undefined;
}

async function countReady(recipes: Recipe[]): Promise<number> {
  const book = await Promise.all(bookUrls.map((url) => isCached(apiCache, url)));
  if (!book.every(Boolean)) {
    return 0;
  }
  const ready = await Promise.all(
    recipes.map((recipe) =>
      recipe.photoKey ? isCached(photoCache, photoUrl(recipe.photoKey)) : Promise.resolve(true),
    ),
  );
  return ready.filter(Boolean).length;
}

/**
 * Makes sure the service worker has cached the book data and every photo. The first visit loads
 * the data before the service worker controls the page, so those responses are fetched again
 * through it. Offline it only checks the cache. Resolves true when everything is in the cache.
 */
export async function prepareOffline(
  recipes: Recipe[],
  fetchMissing: boolean,
  onProgress: (done: number) => void = () => {},
): Promise<boolean> {
  const wanted: [string, string][] = [
    ...bookUrls.map((url): [string, string] => [apiCache, url]),
    ...recipes.flatMap((recipe): [string, string][] =>
      recipe.photoKey ? [[photoCache, photoUrl(recipe.photoKey)]] : [],
    ),
  ];

  onProgress(await countReady(recipes));
  if (fetchMissing) {
    for (const [cacheName, url] of wanted) {
      if (!(await isCached(cacheName, url))) {
        await fetch(url);
        if (cacheName === photoCache) {
          onProgress(await countReady(recipes));
        }
      }
    }
  }

  // The service worker writes to the cache after it has answered, so give it a moment.
  for (let attempt = 0; attempt < 20; attempt++) {
    const done = await countReady(recipes);
    onProgress(done);
    if (done === recipes.length) {
      return true;
    }
    if (!fetchMissing) {
      return false;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

export function waitForController(): Promise<void> {
  if (navigator.serviceWorker.controller) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true });
  });
}
