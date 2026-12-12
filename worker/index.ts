import { app } from "./app.ts";
import { moveToAppHost } from "./host.ts";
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
      return env.ASSETS.fetch(request);
    }
    return app.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
