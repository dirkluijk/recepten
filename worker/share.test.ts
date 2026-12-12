import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import { insertRecipe } from "./db/recipes.ts";
import worker from "./index.ts";
import { recipeDescription } from "./share.ts";

const shell = `<!doctype html><html lang="nl"><head>
<meta name="description" content="Ons receptenboek, ook offline." />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Ons receptenboek" />
<meta property="og:title" content="Ons receptenboek" />
<meta property="og:description" content="Ons receptenboek, ook offline." />
<meta property="og:url" content="/" />
<meta property="og:image" content="/icons/pwa-512x512.png" />
<meta name="twitter:card" content="summary" />
<title>Ons receptenboek</title>
</head><body><div id="root"></div></body></html>`;

const assets = {
  fetch: async () => new Response(shell, { headers: { "content-type": "text/html" } }),
} as unknown as Fetcher;

async function page(path: string) {
  const response = await worker.fetch(
    new Request(`https://recepten.example.test${path}`),
    { ...env, ASSETS: assets },
    {} as ExecutionContext,
  );
  return { response, html: await response.text() };
}

const meta = (html: string, key: string) =>
  html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`))?.[1];

beforeAll(async () => {
  await env.DB.exec("DELETE FROM recipes");
  for (const recipe of fixtureRecipes) {
    await insertRecipe(env.DB, recipe);
  }
});

describe("other recipe routes", () => {
  it("serve the app shell for the editor", async () => {
    const { response, html } = await page("/recept/tomatenpasta-met-basilicum/bewerken");

    expect(response.status).toBe(200);
    expect(html).toContain('<div id="root">');
  });
});

describe("recipe link previews", () => {
  it("puts the recipe in the title and the Open Graph tags", async () => {
    const { response, html } = await page("/recept/tomatenpasta-met-basilicum");

    expect(response.status).toBe(200);
    expect(html).toContain("<title>Tomatenpasta met basilicum · Ons receptenboek</title>");
    expect(meta(html, "og:title")).toBe("Tomatenpasta met basilicum");
    expect(meta(html, "og:type")).toBe("article");
    expect(meta(html, "og:url")).toBe(
      "https://recepten.example.test/recept/tomatenpasta-met-basilicum",
    );
    expect(meta(html, "og:image")).toBe("https://recepten.example.test/icons/pwa-512x512.png");
    expect(meta(html, "og:description")).toBe(meta(html, "description"));
    expect(meta(html, "og:description")).toMatch(/^Hoofdgerechten · 2 personen\. Met spaghetti/);
  });

  it("escapes recipe text in attributes", async () => {
    await insertRecipe(env.DB, {
      ...fixtureRecipes[0],
      slug: "quote-test",
      title: 'Taart "met" <room> & meer',
    } as (typeof fixtureRecipes)[number]);

    const { html } = await page("/recept/quote-test");

    const decode = (value = "") =>
      value
        .replaceAll("&quot;", '"')
        .replaceAll("&lt;", "<")
        .replaceAll("&gt;", ">")
        .replaceAll("&amp;", "&");
    expect(decode(meta(html, "og:title"))).toBe('Taart "met" <room> & meer');
    expect(html).not.toContain("<room> & meer ·");
  });

  it("leaves the app shell alone for an unknown recipe", async () => {
    const { response, html } = await page("/recept/bestaat-niet");

    expect(response.status).toBe(200);
    expect(html).toBe(shell);
  });
});

describe("recipeDescription", () => {
  it("lists the chapter, servings and the first ingredients", () => {
    expect(
      recipeDescription(
        {
          servings: { min: 2, max: 3 },
          ingredientGroups: [
            {
              name: null,
              ingredients: ["kip", "uien", "knoflook", "rijst", "peper"].map((name) => ({
                amount: null,
                unit: null,
                name,
                note: null,
              })),
            },
          ],
        },
        "Hoofdgerechten",
      ),
    ).toBe("Hoofdgerechten · 2-3 personen. Met kip, uien, knoflook, rijst en meer.");
  });

  it("works without servings and with few ingredients", () => {
    expect(
      recipeDescription(
        {
          servings: null,
          ingredientGroups: [
            {
              name: null,
              ingredients: [{ amount: null, unit: null, name: "melk", note: null }],
            },
          ],
        },
        "Dranken",
      ),
    ).toBe("Dranken. Met melk.");
  });
});
