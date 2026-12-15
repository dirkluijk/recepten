import type { Recipe } from "../shared/types.ts";
import { InputError } from "./db/editing.ts";
import { getRecipe } from "./db/recipes.ts";
import { storePhoto } from "./photos.ts";

/** Workers AI image models and their cost per 1024x1024 image, measured in the photo trial. */
export const imageModels = {
  "4b": { id: "@cf/black-forest-labs/flux-2-klein-4b", neurons: 105 },
  "9b": { id: "@cf/black-forest-labs/flux-2-klein-9b", neurons: 1364 },
} as const;

export type ImageModel = keyof typeof imageModels;

/** The free Workers AI allocation per UTC day. */
export const dailyNeurons = 10_000;

const plateStyle =
  "Overhead three-quarter view food photograph, natural window daylight, served on a simple homely ceramic plate on a wooden kitchen table, realistic home-cooked look, shallow depth of field, no text, no hands, no people.";
const glassStyle =
  "Three-quarter view drink photograph, natural window daylight, served in a simple glass on a wooden kitchen table, realistic homemade look, shallow depth of field, no text, no hands, no people.";

/**
 * The photo trial's style sentence, filled with the recipe's title and main ingredients, plus the
 * editor's hint as typed (often Dutch; FLUX copes with simple Dutch and English).
 */
export function photoPrompt(recipe: Recipe, hint?: string): string {
  const ingredients = recipe.ingredientGroups
    .flatMap((group) => group.ingredients)
    .filter((ingredient) => ingredient.amount !== null)
    .map((ingredient) => ingredient.name)
    .slice(0, 8);
  const dish = `A home-cooked dish called "${recipe.title}"${
    ingredients.length > 0 ? `, made with ${ingredients.join(", ")}` : ""
  }.`;
  const wishes = hint
    ?.replace(/\s+/g, " ")
    .trim()
    .replace(/[.!]+$/, "");
  return `${dish} ${recipe.chapter === "dranken" ? glassStyle : plateStyle}${
    wishes ? ` Extra wishes, these go before the style above: ${wishes}.` : ""
  }`;
}

const today = () => new Date().toISOString().slice(0, 10);

export async function aiUsage(db: D1Database) {
  const row = await db
    .prepare("SELECT neurons FROM ai_usage WHERE day = ?")
    .bind(today())
    .first<{ neurons: number }>();
  const used = Math.min(dailyNeurons, row?.neurons ?? 0);
  const remaining = dailyNeurons - used;
  return {
    used,
    budget: dailyNeurons,
    remaining,
    images: {
      "4b": Math.floor(remaining / imageModels["4b"].neurons),
      "9b": Math.floor(remaining / imageModels["9b"].neurons),
    },
  };
}

export async function addUsage(db: D1Database, neurons: number) {
  await db
    .prepare(
      `INSERT INTO ai_usage (day, neurons) VALUES (?, ?)
       ON CONFLICT (day) DO UPDATE SET neurons = neurons + excluded.neurons`,
    )
    .bind(today(), neurons)
    .run();
}

const outOfBudget = () =>
  new InputError(
    "Het gratis dagbudget voor AI-beelden is op. Morgen (na 01:00 Nederlandse tijd) kan het weer.",
    429,
  );

export function looksLikeDailyLimit(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /4006|daily free allocation|neurons/i.test(message);
}

const candidateKey = (id: string) => `candidates/${id}.jpg`;
const candidateId = /^[a-z0-9-]+-[a-f0-9]{8}$/;

/** Makes an AI image for the recipe and keeps it as a candidate until an editor approves it. */
export async function generateCandidate(env: Env, slug: string, model: ImageModel, hint?: string) {
  const recipe = await getRecipe(env.DB, slug);
  if (!recipe) {
    throw new InputError("Dit recept bestaat niet (meer).", 404);
  }
  const { id: modelId, neurons } = imageModels[model];
  if ((await aiUsage(env.DB)).remaining < neurons) {
    throw outOfBudget();
  }

  // Without a seed the model starts from the same noise for the same prompt, so "Opnieuw" gave
  // (nearly) the same image. A fresh seed per try gives a new image; it is kept for later.
  const seed = String(crypto.getRandomValues(new Uint32Array(1))[0] ?? 0);
  const form = new FormData();
  form.append("prompt", photoPrompt(recipe, hint));
  form.append("seed", seed);
  form.append("width", "1024");
  form.append("height", "1024");
  const body = new Response(form);
  let image: string | undefined;
  try {
    const result = (await env.AI.run(
      modelId as Parameters<Ai["run"]>[0],
      {
        multipart: {
          body: body.body,
          contentType: body.headers.get("content-type") ?? "multipart/form-data",
        },
      } as never,
    )) as { image?: string };
    image = result.image;
  } catch (error) {
    if (looksLikeDailyLimit(error)) {
      await addUsage(env.DB, dailyNeurons);
      throw outOfBudget();
    }
    console.error(error);
    throw new InputError("Het AI-beeld lukte niet. Probeer het opnieuw.", 502);
  }
  if (!image) {
    throw new InputError("Het AI-beeld lukte niet. Probeer het opnieuw.", 502);
  }
  await addUsage(env.DB, neurons);

  const id = `${slug}-${crypto.randomUUID().replaceAll("-", "").slice(0, 8)}`;
  const bytes = Uint8Array.from(atob(image), (char) => char.charCodeAt(0));
  await env.PHOTOS.put(candidateKey(id), bytes, {
    httpMetadata: { contentType: "image/jpeg" },
    customMetadata: { slug, model: modelId, seed },
  });
  return { candidate: id, model: modelId, usage: await aiUsage(env.DB) };
}

export async function serveCandidate(env: Env, id: string): Promise<Response> {
  const object = candidateId.test(id) ? await env.PHOTOS.get(candidateKey(id)) : null;
  if (!object) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const headers = new Headers({ "cache-control": "private, no-store" });
  object.writeHttpMetadata(headers);
  return new Response(object.body, { headers });
}

/** Makes an approved candidate the recipe's photo, with the model as its source. */
export async function approveCandidate(env: Env, slug: string, id: string) {
  const object = candidateId.test(id) ? await env.PHOTOS.get(candidateKey(id)) : null;
  if (!object || object.customMetadata?.slug !== slug) {
    throw new InputError("Dit voorstel bestaat niet meer. Maak een nieuw AI-beeld.", 404);
  }
  const bytes = new Uint8Array(await object.arrayBuffer());
  const key = await storePhoto(env, slug, bytes, object.customMetadata.model ?? "ai");
  await env.PHOTOS.delete(candidateKey(id));
  return key;
}

export async function discardCandidate(env: Env, id: string) {
  if (candidateId.test(id)) {
    await env.PHOTOS.delete(candidateKey(id));
  }
}
