/** Hosts that may run the app and its login: the app's own domain and local development. */
export function isAllowedHost(hostname: string, env: Pick<Env, "APP_HOST">): boolean {
  return hostname === env.APP_HOST || hostname === "localhost" || hostname === "127.0.0.1";
}

/**
 * A service worker for the old workers.dev address. An app installed there keeps its old service
 * worker, which serves the cached app and never sees a redirect. The browser fetches /sw.js on
 * every launch, gets this one, and it removes the old caches and itself, then opens the same page
 * on the new domain.
 */
function farewellWorker(appOrigin: string): string {
  return `const appOrigin = ${JSON.stringify(appOrigin)};
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) await caches.delete(key);
    await self.registration.unregister();
    for (const client of await self.clients.matchAll({ type: "window" })) {
      const page = new URL(client.url);
      client.navigate(appOrigin + page.pathname + page.search).catch(() => {});
    }
  })());
});
`;
}

/**
 * Moves requests on the old workers.dev address to the app's own domain, and plain http on that
 * domain to https: passkeys, the service worker and the login's origin check all need https.
 */
export function moveToAppHost(request: Request, env: Pick<Env, "APP_HOST">): Response | null {
  const url = new URL(request.url);
  if (url.hostname === env.APP_HOST && url.protocol === "http:") {
    url.protocol = "https:";
    const reading = request.method === "GET" || request.method === "HEAD";
    return Response.redirect(url.toString(), reading ? 301 : 308);
  }
  if (!url.hostname.endsWith(".workers.dev")) {
    return null;
  }
  const appOrigin = `https://${env.APP_HOST}`;
  if (url.pathname === "/sw.js") {
    return new Response(farewellWorker(appOrigin), {
      headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" },
    });
  }
  const reading = request.method === "GET" || request.method === "HEAD";
  return Response.redirect(`${appOrigin}${url.pathname}${url.search}`, reading ? 301 : 308);
}
