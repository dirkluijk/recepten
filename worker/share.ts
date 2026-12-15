import type { Recipe } from "../shared/types.ts";
import { appShell } from "./assets.ts";
import { getRecipe, listChapters } from "./db/recipes.ts";

// The app is a single page app, so link previews (WhatsApp, iMessage, Slack) only see index.html.
// For /recept/:slug the Worker fills in the Open Graph tags of that shell with the recipe.

const siteName = "Ons receptenboek";
const ingredientsInDescription = 4;

export function recipeDescription(
  recipe: Pick<Recipe, "servings" | "ingredientGroups">,
  chapterName: string,
): string {
  const head = [chapterName];
  if (recipe.servings) {
    const { min, max } = recipe.servings;
    head.push(
      `${max === null ? min : `${min}-${max}`} ${max === null && min === 1 ? "persoon" : "personen"}`,
    );
  }
  const names = recipe.ingredientGroups.flatMap((group) => group.ingredients.map((i) => i.name));
  if (names.length === 0) {
    return `${head.join(" · ")}.`;
  }
  const shown = names.slice(0, ingredientsInDescription);
  const list =
    names.length > shown.length
      ? `${shown.join(", ")} en meer`
      : shown.length === 1
        ? shown[0]
        : `${shown.slice(0, -1).join(", ")} en ${shown.at(-1)}`;
  return `${head.join(" · ")}. Met ${list}.`;
}

export async function recipePage(request: Request, env: Env, slug: string): Promise<Response> {
  const shell = await appShell(request, env);
  const recipe = await getRecipe(env.DB, slug);
  if (!recipe || !shell.headers.get("content-type")?.includes("text/html")) {
    return shell;
  }
  const chapter = (await listChapters(env.DB)).find((c) => c.slug === recipe.chapter);
  const url = new URL(request.url);
  const description = recipeDescription(recipe, chapter?.name ?? siteName);
  const content: Record<string, string> = {
    description,
    "og:type": "article",
    "og:title": recipe.title,
    "og:description": description,
    "og:url": `${url.origin}/recept/${encodeURIComponent(recipe.slug)}`,
    "og:image": recipe.photoKey
      ? `${url.origin}/api/photos/${recipe.photoKey}`
      : `${url.origin}/icons/pwa-512x512.png`,
  };

  return new HTMLRewriter()
    .on("title", {
      element(element) {
        element.setInnerContent(`${recipe.title} · ${siteName}`);
      },
    })
    .on("meta", {
      element(element) {
        const key = element.getAttribute("property") ?? element.getAttribute("name");
        const value = key ? content[key] : undefined;
        if (value !== undefined) {
          element.setAttribute("content", value);
        }
      },
    })
    .transform(shell);
}
