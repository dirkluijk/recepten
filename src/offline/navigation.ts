/**
 * The service worker's handler for page navigations (vite.config.ts). The network comes first, so
 * a page always points at the hashed files of the live deploy. When it takes longer than 3 s, or
 * fails, the precached index.html opens instead: it belongs to the bundle this worker precached.
 *
 * Workbox copies this function into sw.js as source text, so it may only use globals: no imports
 * and no module-level constants.
 */
export async function openPage({ request }: { request: Request }): Promise<Response> {
  const network = fetch(request).catch(() => undefined);
  const slow = new Promise<undefined>((resolve) => setTimeout(resolve, 3000));
  const answer = await Promise.race([network, slow]);
  if (answer) return answer;
  // Typed by hand: vite.config.ts checks this file with the Workers types, not the DOM ones.
  const storage = caches as unknown as {
    match(url: string, options: { ignoreSearch: boolean }): Promise<Response | undefined>;
  };
  const shell = await storage.match(`${new URL(request.url).origin}/index.html`, {
    ignoreSearch: true,
  });
  return shell ?? (await network) ?? Response.error();
}
