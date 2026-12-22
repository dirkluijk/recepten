import { getRecipe, listChapters, listLabels, listRecipes } from "./db/recipes.ts";
import { listUnits } from "./db/units.ts";

// The book and single recipes as PDF, rendered by Browser Run from the app's own print layout
// (/boek and /boek?recept=<slug>) and cached in the photo bucket under pdf/. The cache key is a
// hash of everything that shows in the PDF plus the stylesheet of the deployed app, so any recipe,
// chapter, label or unit change and any new print CSS leads to a new render on the next download.

const bookTitle = "Ons receptenboek";

class PdfError extends Error {
  status: 404 | 429 | 503;

  constructor(message: string, status: 404 | 429 | 503) {
    super(message);
    this.status = status;
  }
}

async function shortHash(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return [...digest.slice(0, 8)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The hashed stylesheet name of the deployed app; it changes with every CSS change. */
async function stylesheet(env: Env, origin: string): Promise<string> {
  const shell = await env.ASSETS.fetch(new Request(`${origin}/`));
  return /\/assets\/[^"']+\.css/.exec(await shell.text())?.[0] ?? "";
}

async function bookParts(env: Env, origin: string) {
  const [chapters, labels, units, css] = await Promise.all([
    listChapters(env.DB),
    listLabels(env.DB),
    listUnits(env.DB),
    stylesheet(env, origin),
  ]);
  return { chapters, labels, units: units.map(({ usage: _usage, ...unit }) => unit), css };
}

function attachment(name: string): string {
  const ascii = name
    .normalize("NFD")
    .replace(/[^\x20-\x7e]/g, "")
    .replace(/["\\]/g, "");
  const plain = `attachment; filename="${ascii}.pdf"`;
  return ascii === name ? plain : `${plain}; filename*=UTF-8''${encodeURIComponent(`${name}.pdf`)}`;
}

function pdfResponse(body: ReadableStream | ArrayBuffer, name: string): Response {
  return new Response(body, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": attachment(name),
      "cache-control": "no-cache",
    },
  });
}

async function render(env: Env, url: string, selector: string): Promise<ArrayBuffer> {
  const { success } = await env.PDF_RATE_LIMIT.limit({ key: "render" });
  if (!success) {
    throw new PdfError(
      "Er worden net veel PDF's gemaakt. Probeer het over een minuut opnieuw.",
      429,
    );
  }
  const response = await env.BROWSER.quickAction("pdf", {
    url,
    emulateMediaType: "print",
    gotoOptions: { waitUntil: "networkidle0", timeout: 60_000 },
    waitForSelector: { selector, timeout: 60_000 },
    pdfOptions: { format: "a4", printBackground: true, preferCSSPageSize: true, timeout: 120_000 },
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/pdf")) {
    console.error("PDF render failed", response.status, await response.text().catch(() => ""));
    throw new PdfError("PDF maken lukt nu niet. Probeer het over een minuut opnieuw.", 503);
  }
  return response.arrayBuffer();
}

/** Serves the cached PDF for this version, or renders and stores it, removing older versions. */
async function cached(
  env: Env,
  prefix: string,
  version: string,
  name: string,
  url: string,
  selector: string,
): Promise<Response> {
  const key = `${prefix}${version}.pdf`;
  const hit = await env.PHOTOS.get(key);
  if (hit) {
    return pdfResponse(hit.body, name);
  }
  const bytes = await render(env, url, selector);
  await env.PHOTOS.put(key, bytes, { httpMetadata: { contentType: "application/pdf" } });
  const old = await env.PHOTOS.list({ prefix });
  const stale = old.objects.map((object) => object.key).filter((other) => other !== key);
  if (stale.length > 0) {
    await env.PHOTOS.delete(stale);
  }
  return pdfResponse(bytes, name);
}

function failure(error: unknown): Response {
  if (error instanceof PdfError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  throw error;
}

export async function bookPdf(request: Request, env: Env): Promise<Response> {
  try {
    const origin = new URL(request.url).origin;
    const [recipes, parts] = await Promise.all([listRecipes(env.DB), bookParts(env, origin)]);
    const version = await shortHash({ recipes, ...parts });
    return await cached(env, "pdf/boek-", version, bookTitle, `${origin}/boek`, ".print-recipe");
  } catch (error) {
    return failure(error);
  }
}

function servingsParam(value: string | null): number | null {
  const number = Number(value);
  return value && Number.isInteger(number) && number > 0 && number <= 99 ? number : null;
}

export async function recipePdf(request: Request, env: Env, slug: string): Promise<Response> {
  try {
    const url = new URL(request.url);
    const recipe = await getRecipe(env.DB, slug);
    if (!recipe) {
      throw new PdfError("Dit recept bestaat niet (meer).", 404);
    }
    const servings = recipe.servings ? servingsParam(url.searchParams.get("p")) : null;
    const parts = await bookParts(env, url.origin);
    // The "zie 3·1" after a linked row follows the chapter and number of the recipe it links to.
    const linked = [
      ...new Set(
        recipe.ingredientGroups.flatMap((group) =>
          group.ingredients.flatMap((row) => (row.recipe ? [row.recipe] : [])),
        ),
      ),
    ];
    const pages = linked.length
      ? (
          await env.DB.prepare(
            `SELECT r.slug, r.number, r.chapter_id FROM recipes r
             WHERE r.slug IN (SELECT value FROM json_each(?)) ORDER BY r.slug`,
          )
            .bind(JSON.stringify(linked))
            .all()
        ).results
      : [];
    const version = await shortHash({
      recipe,
      servings,
      ...parts,
      ...(linked.length ? { pages } : {}),
    });
    const page = `${url.origin}/boek?recept=${encodeURIComponent(slug)}${servings ? `&p=${servings}` : ""}`;
    return await cached(
      env,
      `pdf/recept/${slug}-${servings ?? 0}-`,
      version,
      recipe.title,
      page,
      ".print-recipe",
    );
  } catch (error) {
    return failure(error);
  }
}
