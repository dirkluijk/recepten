import { Hono } from "hono";
import { getRecipe, listChapters, listLabels, listRecipes } from "./db/recipes.ts";

export const app = new Hono<{ Bindings: Env }>().basePath("/api");

app.get("/health", (c) => c.json({ status: "ok" }));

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
