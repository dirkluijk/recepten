// Static files that are gone, such as the hashed bundle of an older deploy, must fail with a 404.
// Answering them with index.html makes a browser that still holds an old page load HTML as a
// script, and the app never starts. So the asset layer runs with not_found_handling "none" and
// only real app routes fall back to the shell here.
const staticFile = /^\/(assets|icons)\/|\.[a-z0-9]+$/i;

function fresh(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("cache-control", "no-cache");
  return new Response(response.body, { status: response.status, headers });
}

/** The app's index.html for any route; browsers check with the server before every reuse. */
export async function appShell(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const shell = await env.ASSETS.fetch(new Request(`${url.origin}/`, { method: request.method }));
  return fresh(shell);
}

/** A file from the build, or the app shell for a client-side route. */
export async function serveAsset(request: Request, env: Env): Promise<Response> {
  const response = await env.ASSETS.fetch(request);
  const { pathname } = new URL(request.url);
  if (response.status !== 404 || staticFile.test(pathname)) {
    return response.headers.get("content-type")?.includes("text/html") ? fresh(response) : response;
  }
  return appShell(request, env);
}
