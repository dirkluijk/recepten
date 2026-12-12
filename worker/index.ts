import { app } from "./app.ts";
import { recipePage } from "./share.ts";

const recipePath = /^\/recept\/([^/]+)\/?$/;

export default {
  fetch: (request, env, ctx) => {
    const match = recipePath.exec(new URL(request.url).pathname);
    if (match?.[1] && (request.method === "GET" || request.method === "HEAD")) {
      return recipePage(request, env, decodeURIComponent(match[1]));
    }
    return app.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
