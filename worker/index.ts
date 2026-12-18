import { app } from "./app.ts";
import { serveAsset } from "./assets.ts";
import { moveToAppHost } from "./host.ts";
import { sendPlanReminders } from "./plan-reminders.ts";
import { sendDueReminders } from "./reminders.ts";
import { recipePage } from "./share.ts";

const recipePath = /^\/recept\/([^/]+)\/?$/;

/**
 * The book is semi-private: shared links must keep working, but search engines should not list
 * it. robots.txt only stops crawling, so every response also says noindex. The asset layer adds
 * the same header to the files it serves without the Worker (public/_headers).
 */
function noIndex(response: Response): Response {
  const marked = new Response(response.body, response);
  marked.headers.set("x-robots-tag", "noindex, nofollow");
  return marked;
}

async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const moved = moveToAppHost(request, env);
  if (moved) return moved;
  const match = recipePath.exec(new URL(request.url).pathname);
  if (match?.[1] && (request.method === "GET" || request.method === "HEAD")) {
    return recipePage(request, env, decodeURIComponent(match[1]));
  }
  // Other /recept/* pages, such as /recept/:slug/bewerken, are plain app routes.
  if (!new URL(request.url).pathname.startsWith("/api/")) {
    return serveAsset(request, env);
  }
  return app.fetch(request, env, ctx);
}

export default {
  fetch: async (request, env, ctx) => noIndex(await route(request, env, ctx)),
  // Hourly; each device's reminder hour is checked in Europe/Amsterdam time (worker/reminders.ts),
  // and on Wednesday morning the 'Plan volgende week' push (worker/plan-reminders.ts). Their caps
  // keep both within the 50 subrequests of a run; each runs on its own, so one failing never
  // skips the other.
  scheduled: (controller, env, ctx) => {
    const now = new Date(controller.scheduledTime);
    ctx.waitUntil(sendDueReminders(env, now));
    ctx.waitUntil(sendPlanReminders(env, now));
  },
} satisfies ExportedHandler<Env>;
