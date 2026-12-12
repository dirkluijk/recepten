import type { Recipe } from "../../shared/types.ts";
import { apiCache, bookUrls } from "./caches.ts";

async function isCached(cacheName: string, url: string): Promise<boolean> {
  const cache = await caches.open(cacheName);
  return (await cache.match(url)) !== undefined;
}

async function countReady(recipes: Recipe[]): Promise<number> {
  const book = await Promise.all(bookUrls.map((url) => isCached(apiCache, url)));
  return book.every(Boolean) ? recipes.length : 0;
}

/**
 * Makes sure the service worker has cached the book data. The first visit loads it before the
 * service worker controls the page, so those responses are fetched again through it. Offline it
 * only checks the cache. Photos are not fetched ahead: the service worker keeps the photos of
 * recipes you looked at, up to a limit.
 */
export async function prepareOffline(
  recipes: Recipe[],
  fetchMissing: boolean,
  onProgress: (done: number) => void = () => {},
): Promise<boolean> {
  onProgress(await countReady(recipes));
  if (fetchMissing) {
    for (const url of bookUrls) {
      if (!(await isCached(apiCache, url))) {
        await fetch(url);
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
