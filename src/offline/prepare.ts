import type { Recipe } from "../../shared/types.ts";
import { apiCache, bookUrls, photoCache, photoUrl } from "./caches.ts";

async function isCached(cacheName: string, url: string): Promise<boolean> {
  const cache = await caches.open(cacheName);
  return (await cache.match(url)) !== undefined;
}

/**
 * Makes sure the service worker has cached the book data and every photo. The first visit loads
 * the data before the service worker controls the page, so those responses are fetched again
 * through it. Offline it only checks the cache. Resolves true when everything is in the cache.
 */
export async function prepareOffline(recipes: Recipe[], fetchMissing: boolean): Promise<boolean> {
  const photos = recipes.flatMap((recipe) => (recipe.photoKey ? [photoUrl(recipe.photoKey)] : []));
  const wanted: [string, string][] = [
    ...bookUrls.map((url): [string, string] => [apiCache, url]),
    ...photos.map((url): [string, string] => [photoCache, url]),
  ];

  for (const [cacheName, url] of wanted) {
    if (fetchMissing && !(await isCached(cacheName, url))) {
      await fetch(url);
    }
  }

  // The service worker writes to the cache after it has answered, so give it a moment.
  for (let attempt = 0; attempt < 20; attempt++) {
    const cached = await Promise.all(wanted.map(([cacheName, url]) => isCached(cacheName, url)));
    if (cached.every(Boolean)) {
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
