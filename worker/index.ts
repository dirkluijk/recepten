import { app } from "./app.ts";
import { serveAsset } from "./assets.ts";
import { moveToAppHost } from "./host.ts";
import { sendPlanReminders } from "./plan-reminders.ts";
import { sendDueReminders } from "./reminders.ts";
import { recipePage } from "./share.ts";

const recipePath = /^\/recept\/([^/]+)\/?$/;

export default {
  fetch: (request, env, ctx) => {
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
  },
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
