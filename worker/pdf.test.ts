import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import { insertRecipe } from "./db/recipes.ts";
import worker from "./index.ts";

const shell = (css = "index-abc123.css") =>
  `<!doctype html><html><head><link rel="stylesheet" href="/assets/${css}"></head><body></body></html>`;

interface Render {
  url: string;
  options: BrowserRunPDFOptions;
}

function setup({
  css = "index-abc123.css",
  browser = (): Response =>
    new Response("%PDF-1.7 fake", { headers: { "content-type": "application/pdf" } }),
  limited = false,
} = {}) {
  const renders: Render[] = [];
  const testEnv = {
    ...env,
    ASSETS: {
      fetch: async () => new Response(shell(css), { headers: { "content-type": "text/html" } }),
    },
    BROWSER: {
      quickAction: async (_action: string, options: BrowserRunPDFOptions) => {
        renders.push({ url: (options as { url?: string }).url ?? "", options });
        return browser();
      },
    },
    PDF_RATE_LIMIT: { limit: async () => ({ success: !limited }) },
  } as unknown as Env;
  const get = (path: string) =>
    worker.fetch(new Request(`https://recepten.example.test${path}`), testEnv, {
      waitUntil: () => {},
      passThroughOnException: () => {},
    } as unknown as ExecutionContext);
  return { renders, get };
}

async function pdfKeys() {
  const listed = await env.PHOTOS.list({ prefix: "pdf/" });
  return listed.objects.map((object) => object.key).sort();
}

beforeEach(async () => {
  await env.DB.exec("DELETE FROM recipes");
  for (const recipe of fixtureRecipes) {
    await insertRecipe(env.DB, recipe);
  }
  for (const key of await pdfKeys()) {
    await env.PHOTOS.delete(key);
  }
});

describe("book PDF", () => {
  it("renders /boek with the print CSS and serves it as a download", async () => {
    const { renders, get } = setup();

    const response = await get("/api/pdf/boek");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="Ons receptenboek.pdf"',
    );
    expect(await response.text()).toBe("%PDF-1.7 fake");
    expect(renders).toHaveLength(1);
    expect(renders[0]?.url).toBe("https://recepten.example.test/boek");
    expect(renders[0]?.options).toMatchObject({
      emulateMediaType: "print",
      gotoOptions: { waitUntil: "networkidle0" },
      waitForSelector: { selector: ".print-recipe" },
      pdfOptions: { format: "a4", printBackground: true, preferCSSPageSize: true },
    });
  });

  it("serves the cached PDF until the book changes", async () => {
    const { renders, get } = setup();
    await get("/api/pdf/boek");
    await get("/api/pdf/boek");
    expect(renders).toHaveLength(1);

    await env.DB.exec(
      "UPDATE recipes SET title = 'Pasta', updated_at = '2999-01-01T00:00:00.000Z' WHERE slug = 'tomatenpasta-met-basilicum'",
    );
    await get("/api/pdf/boek");
    expect(renders).toHaveLength(2);

    await env.DB.exec("UPDATE units SET plural = 'teentjes' WHERE name = 'teen'");
    await get("/api/pdf/boek");
    expect(renders).toHaveLength(3);
    await env.DB.exec("UPDATE units SET plural = 'tenen' WHERE name = 'teen'");

    expect(await pdfKeys()).toHaveLength(1);
  });

  it("renders a recipe again when a recipe it links to gets another page", async () => {
    const { renders, get } = setup();
    await env.DB.prepare(
      `UPDATE ingredients SET recipe_id = (SELECT id FROM recipes WHERE slug = 'kruidenyoghurtsaus'),
         recipe_slug = 'kruidenyoghurtsaus'
       WHERE position = 0 AND group_id IN (SELECT g.id FROM ingredient_groups g
         JOIN recipes r ON r.id = g.recipe_id WHERE r.slug = 'linzencurry')`,
    ).run();
    await get("/api/pdf/recept/linzencurry");
    await get("/api/pdf/recept/linzencurry");
    expect(renders).toHaveLength(1);

    await env.DB.exec("UPDATE recipes SET number = 9 WHERE slug = 'kruidenyoghurtsaus'");
    await get("/api/pdf/recept/linzencurry");
    expect(renders).toHaveLength(2);
  });

  it("renders again after a new app version changes the print layout", async () => {
    await setup({ css: "index-old.css" }).get("/api/pdf/boek");
    const { renders, get } = setup({ css: "index-new.css" });

    await get("/api/pdf/boek");

    expect(renders).toHaveLength(1);
  });

  it("asks to wait when too many new renders are requested", async () => {
    const { renders, get } = setup({ limited: true });

    const response = await get("/api/pdf/boek");

    expect(response.status).toBe(429);
    expect(((await response.json()) as { error: string }).error).toMatch(/over een minuut/);
    expect(renders).toHaveLength(0);
  });

  it("explains a failed render and caches nothing", async () => {
    const { get } = setup({ browser: () => new Response("busy", { status: 429 }) });

    const response = await get("/api/pdf/boek");

    expect(response.status).toBe(503);
    expect(((await response.json()) as { error: string }).error).toMatch(/PDF maken lukt nu niet/);
    expect(await pdfKeys()).toHaveLength(0);
  });
});

describe("recipe PDF", () => {
  it("renders one recipe through the book's print route, with the servings", async () => {
    const { renders, get } = setup();

    const response = await get("/api/pdf/recept/kip-uit-de-oven?p=6");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="Kip uit de oven.pdf"',
    );
    expect(renders[0]?.url).toBe("https://recepten.example.test/boek?recept=kip-uit-de-oven&p=6");

    await get("/api/pdf/recept/kip-uit-de-oven?p=6");
    await get("/api/pdf/recept/kip-uit-de-oven");
    expect(renders.map((render) => render.url)).toEqual([
      "https://recepten.example.test/boek?recept=kip-uit-de-oven&p=6",
      "https://recepten.example.test/boek?recept=kip-uit-de-oven",
    ]);
  });

  it("only renders again when that recipe changes", async () => {
    const { renders, get } = setup();
    await get("/api/pdf/recept/kip-uit-de-oven");

    await env.DB.exec(
      "UPDATE recipes SET updated_at = '2999-01-01T00:00:00.000Z' WHERE slug = 'linzencurry'",
    );
    await get("/api/pdf/recept/kip-uit-de-oven");
    expect(renders).toHaveLength(1);

    await env.DB.exec(
      "UPDATE recipes SET note = 'Nieuw', updated_at = '2999-01-01T00:00:00.000Z' WHERE slug = 'kip-uit-de-oven'",
    );
    await get("/api/pdf/recept/kip-uit-de-oven");
    expect(renders).toHaveLength(2);
  });

  it("is 404 for an unknown recipe and ignores odd servings", async () => {
    const { renders, get } = setup();

    expect((await get("/api/pdf/recept/bestaat-niet")).status).toBe(404);
    await get("/api/pdf/recept/kip-uit-de-oven?p=abc");
    expect(renders[0]?.url).toBe("https://recepten.example.test/boek?recept=kip-uit-de-oven");
  });
});
