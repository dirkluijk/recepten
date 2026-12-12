import { Hono } from "hono";
import { createAuth } from "./auth/auth.ts";
import { isEditor } from "./auth/editors.ts";
import { getRecipe, listChapters, listLabels, listRecipes } from "./db/recipes.ts";

interface Editor {
  id: string;
  email: string;
}

export const app = new Hono<{ Bindings: Env; Variables: { editor: Editor } }>().basePath("/api");

app.get("/health", (c) => c.json({ status: "ok" }));

app.on(["GET", "POST"], "/auth/*", (c) => createAuth(c.env, c.req.raw).handler(c.req.raw));

// Everything that writes lives under /api/edit and needs an editor session. Reads stay public.
app.use("/edit/*", async (c, next) => {
  // SameSite=Lax does not stop requests from sibling subdomains, so writes must come from here.
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("origin");
    if (origin !== new URL(c.req.url).origin) {
      return c.json({ error: "Forbidden" }, 403);
    }
  }
  const session = await createAuth(c.env, c.req.raw).api.getSession({
    headers: c.req.raw.headers,
  });
  if (!session || !isEditor(c.env, session.user.email)) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  c.set("editor", { id: session.user.id, email: session.user.email });
  await next();
});

app.get("/chapters", async (c) => c.json(await listChapters(c.env.DB)));

app.get("/labels", async (c) => c.json(await listLabels(c.env.DB)));

app.get("/recipes", async (c) => c.json(await listRecipes(c.env.DB)));

app.get("/recipes/:slug", async (c) => {
  const recipe = await getRecipe(c.env.DB, c.req.param("slug"));
  return recipe ? c.json(recipe) : c.json({ error: "Not found" }, 404);
});

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((error, c) => {
  console.error(error);
  return c.json({ error: "Internal error" }, 500);
});
