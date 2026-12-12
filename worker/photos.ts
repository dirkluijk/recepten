import { InputError } from "./db/editing.ts";

const maxBytes = 4 * 1024 * 1024;
const keyPattern = /^[a-z0-9-]+\.(jpg|webp|png)$/;
const contentTypes = { jpg: "image/jpeg", webp: "image/webp", png: "image/png" } as const;

/** Recognises JPEG, WebP and PNG by their first bytes, whatever the request claims. */
export function imageType(bytes: Uint8Array): keyof typeof contentTypes | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    return "png";
  return null;
}

export async function servePhoto(bucket: R2Bucket, key: string): Promise<Response> {
  if (!keyPattern.test(key)) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const object = await bucket.get(key);
  if (!object) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  // Keys are never reused: a new photo gets a new key.
  headers.set("cache-control", "public, max-age=31536000, immutable");
  return new Response(object.body, { headers });
}

/** Stores an image as the recipe's photo and removes the photo it replaces. */
export async function storePhoto(
  env: Env,
  slug: string,
  bytes: Uint8Array,
  source: string,
): Promise<string> {
  if (bytes.byteLength === 0 || bytes.byteLength > maxBytes) {
    throw new InputError("De foto is te groot of leeg (maximaal 4 MB).");
  }
  const type = imageType(bytes);
  if (!type) {
    throw new InputError("Dit is geen JPEG-, WebP- of PNG-afbeelding.");
  }
  const recipe = await env.DB.prepare("SELECT photo_key FROM recipes WHERE slug = ?")
    .bind(slug)
    .first<{ photo_key: string | null }>();
  if (!recipe) {
    throw new InputError("Dit recept bestaat niet (meer).", 404);
  }
  const key = `${slug}-${crypto.randomUUID().slice(0, 8)}.${type}`;
  await env.PHOTOS.put(key, bytes, { httpMetadata: { contentType: contentTypes[type] } });
  await env.DB.prepare(
    `UPDATE recipes SET photo_key = ?, photo_source = ?,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE slug = ?`,
  )
    .bind(key, source, slug)
    .run();
  if (recipe.photo_key) {
    await env.PHOTOS.delete(recipe.photo_key);
  }
  return key;
}

export async function removePhoto(env: Env, slug: string) {
  const recipe = await env.DB.prepare("SELECT photo_key FROM recipes WHERE slug = ?")
    .bind(slug)
    .first<{ photo_key: string | null }>();
  if (!recipe) {
    throw new InputError("Dit recept bestaat niet (meer).", 404);
  }
  await env.DB.prepare(
    `UPDATE recipes SET photo_key = NULL, photo_source = NULL,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE slug = ?`,
  )
    .bind(slug)
    .run();
  if (recipe.photo_key) {
    await env.PHOTOS.delete(recipe.photo_key);
  }
}
