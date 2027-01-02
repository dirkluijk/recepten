import PicnicClient from "picnic-api";
import { pantryKey } from "../../shared/shopping.ts";
import type { PicnicChoice, PicnicProduct, PicnicSearch } from "../../shared/types.ts";
import { InputError } from "../db/editing.ts";
import { household } from "../db/menu.ts";
import { PicnicError, picnicImageId, picnicImageUrl } from "./client.ts";
import { expireKey, linkedKey } from "./link.ts";
import { guessPieceGrams, piecesPerPack } from "./packs.ts";

// A Picnic product per ingredient name (TASK-96). Picnic's search is an RSC page with a server
// action, so it goes through the community client picnic-api (it runs on Workers); one search is a
// few requests to Picnic. Only search here: nothing that writes the cart.

const boughtBeforeMax = 6;
const resultsMax = 12;

/**
 * The most requests one call of ours may make to Picnic. picnic-api fetches the page, the bootstrap,
 * every client chunk of the search component (in parallel, as many as the page lists) and the
 * action; Workers Free allows 50 subrequests per call. Found action ids are cached per isolate, so
 * later searches need far fewer.
 */
export const picnicRequestBudget = 20;

type Tile = {
  id: string;
  name: string;
  brand: string | null;
  imageId: string | null;
  displayPrice: number;
  unitPrice: string | null;
  unitQuantity: string;
  isUnavailable: boolean;
};

type Catalog = {
  getSearchResults(query: string): Promise<{
    products: { sections: { type: string; products: Tile[] }[] } | null;
  }>;
  getImageUrl(imageId: string): string;
};

/** Where the search comes from; tests replace it, so they never reach Picnic. */
/** A picnic-api client that makes at most picnicRequestBudget requests to Picnic. */
export function budgetedClient(options: {
  countryCode: "NL";
  authKey: string;
  deviceId: string;
}): PicnicClient {
  const client = new PicnicClient({ ...options, timeout: 10_000 });
  // Every request of picnic-api goes through fetchResponse; past the budget it fails before
  // anything is sent.
  const http = client as unknown as {
    fetchResponse: (...args: unknown[]) => Promise<Response>;
  };
  const send = http.fetchResponse.bind(client);
  let used = 0;
  http.fetchResponse = (...args) => {
    if (used >= picnicRequestBudget) return Promise.reject(new PicnicError("down"));
    used += 1;
    return send(...args);
  };
  return client;
}

export const picnicCatalog = {
  open(options: { countryCode: "NL"; authKey: string; deviceId: string }): Catalog {
    return budgetedClient(options).catalog as unknown as Catalog;
  },
};

/** picnic-api's PicnicApiError, by its shape: an HTTP status from Picnic, and whether the edge blocked us. */
const isPicnicApiError = (error: unknown): error is { status: number; blocked: boolean } =>
  error instanceof Error &&
  error.name === "PicnicApiError" &&
  typeof (error as { status?: unknown }).status === "number";

/** Picnic's failure as a plain message; a key Picnic refuses is marked expired. */
export async function failure(
  env: Env,
  error: unknown,
  stored: string | null,
): Promise<PicnicError> {
  if (isPicnicApiError(error)) {
    if (error.blocked) return new PicnicError("blocked");
    if (error.status === 401 || error.status === 403) {
      await expireKey(env, stored);
      return new PicnicError("expired");
    }
  }
  return new PicnicError("down");
}

function toProduct(tile: Tile, catalog: Catalog): PicnicProduct {
  return {
    id: tile.id,
    name: tile.name,
    brand: tile.brand,
    // "500 gram, In prijs verlaagd" is "500 gram".
    quantity: tile.unitQuantity.split(", ")[0] ?? "",
    price: tile.displayPrice,
    unitPrice: tile.unitPrice,
    available: !tile.isUnavailable,
    imageUrl: tile.imageId ? catalog.getImageUrl(tile.imageId) : null,
  };
}

type Link = Awaited<ReturnType<typeof linkedKey>>;

export const openCatalog = (link: Link) =>
  picnicCatalog.open({ countryCode: "NL", authKey: link.key, deviceId: link.deviceId });

export async function runSearch(
  env: Env,
  query: string,
  link: Link,
  catalog: Catalog,
): Promise<PicnicSearch> {
  return (await searchAll(env, query, link, catalog)).search;
}

/** The search as the API gives it, and every product found, to look one up by id. */
export async function searchAll(
  env: Env,
  query: string,
  link: Link,
  catalog: Catalog,
): Promise<{ search: PicnicSearch; all: PicnicProduct[] }> {
  let found: Awaited<ReturnType<Catalog["getSearchResults"]>>;
  try {
    found = await catalog.getSearchResults(query);
  } catch (error) {
    throw await failure(env, error, link.stored);
  }
  const sections = found.products?.sections ?? [];
  // Every product bought before counts for the proposal; only the list is cut short.
  const allBoughtBefore = sections
    .filter((section) => section.type === "RFY")
    .flatMap((section) => section.products)
    .filter((tile, index, all) => all.findIndex((other) => other.id === tile.id) === index)
    .map((tile) => toProduct(tile, catalog));
  const boughtBefore = allBoughtBefore.slice(0, boughtBeforeMax);
  const seen = new Set(boughtBefore.map((product) => product.id));
  const results: PicnicProduct[] = [];
  for (const tile of sections
    .filter((section) => section.type !== "RFY")
    .flatMap((s) => s.products)) {
    if (results.length >= resultsMax) break;
    if (seen.has(tile.id)) continue;
    seen.add(tile.id);
    results.push(toProduct(tile, catalog));
  }
  const available = allBoughtBefore.filter((product) => product.available);
  return {
    search: {
      query,
      boughtBefore,
      results,
      proposal: available.length === 1 ? (available[0] ?? null) : null,
    },
    all: sections.flatMap((section) => section.products).map((tile) => toProduct(tile, catalog)),
  };
}

export async function searchPicnic(env: Env, query: string): Promise<PicnicSearch> {
  const trimmed = query.trim();
  if (!trimmed || trimmed.length > 100) {
    throw new InputError("Zoek op een woord of een paar woorden.");
  }
  const link = await linkedKey(env);
  return runSearch(env, trimmed, link, openCatalog(link));
}

interface ChoiceRow {
  key: string;
  chosen_by: string;
  chosen_at: string;
}

interface ItemRow {
  key: string;
  image_id: string | null;
  product_id: string;
  name: string;
  brand: string | null;
  quantity: string;
  count: number | null;
  piece_grams: number | null;
  available: number | null;
}

/** The choices for these keys, or all of them, with their products in order. */
async function readChoices(env: Env, keys?: string[]): Promise<PicnicChoice[]> {
  const where = keys ? `WHERE key IN (${keys.map(() => "?").join(", ") || "NULL"})` : "";
  const [heads, items] = await env.DB.batch<unknown>([
    env.DB.prepare(
      `SELECT key, chosen_by, chosen_at FROM picnic_products ${where} ORDER BY key`,
    ).bind(...(keys ?? [])),
    env.DB.prepare(
      `SELECT i.key, i.product_id, i.name, i.brand, i.quantity, i.count, i.image_id, i.piece_grams,
         a.available
       FROM picnic_product_items i LEFT JOIN picnic_availability a ON a.product_id = i.product_id
       ${where.replace("key", "i.key")}
       ORDER BY i.key, i.position`,
    ).bind(...(keys ?? [])),
  ]);
  const names = new Map((await household(env)).map((member) => [member.id, member.name]));
  const byKey = new Map<string, ItemRow[]>();
  for (const item of (items?.results ?? []) as ItemRow[]) {
    byKey.set(item.key, [...(byKey.get(item.key) ?? []), item]);
  }
  return ((heads?.results ?? []) as ChoiceRow[]).flatMap((row) => {
    const products = (byKey.get(row.key) ?? []).map((item) => ({
      id: item.product_id,
      name: item.name,
      brand: item.brand,
      quantity: item.quantity,
      count: item.count,
      ...(item.image_id ? { imageUrl: picnicImageUrl(item.image_id) } : {}),
      ...(piecesPerPack(item.quantity)
        ? { pieceGrams: item.piece_grams ?? guessPieceGrams(item.key, item.name, item.quantity) }
        : {}),
      ...(item.available === 0 ? { unavailable: true } : {}),
    }));
    const first = products[0];
    if (!first) return [];
    return [
      {
        key: row.key,
        productId: first.id,
        name: first.name,
        brand: first.brand,
        quantity: first.quantity,
        chosenAt: row.chosen_at,
        chosenBy: names.get(row.chosen_by.toLowerCase()) ?? row.chosen_by,
        products,
      },
    ];
  });
}

export async function listChoices(env: Env): Promise<Record<string, PicnicChoice>> {
  return Object.fromEntries((await readChoices(env)).map((choice) => [choice.key, choice]));
}

type ChosenProduct = {
  id: string;
  name: string;
  brand: string | null;
  quantity: string;
  imageUrl?: string | null | undefined;
};

/**
 * The weight per piece to store: left out keeps the stored one. The guess that reading gives
 * comes back unchanged with every save of the set; it is not stored, so it stays a guess.
 */
function storedPieceGrams(
  key: string,
  product: ChosenProduct & { pieceGrams?: number | null | undefined },
  kept: number | null,
): number | null {
  if (product.pieceGrams === undefined) return kept;
  if (
    kept === null &&
    product.pieceGrams === guessPieceGrams(key, product.name, product.quantity)
  ) {
    return null;
  }
  return product.pieceGrams;
}

/** Stores the set of products for a name, in one batch; null or an empty set clears it. */
export async function chooseProducts(
  env: Env,
  name: string,
  products:
    | (ChosenProduct & { count: number | null; pieceGrams?: number | null | undefined })[]
    | null,
  editor: string,
): Promise<PicnicChoice | null> {
  const key = pantryKey(name);
  if (!key) throw new InputError("Vul een naam in.");
  // A weight per piece left out keeps the one stored for that product.
  const { results: stored } = await env.DB.prepare(
    "SELECT product_id, piece_grams FROM picnic_product_items WHERE key = ? AND piece_grams IS NOT NULL",
  )
    .bind(key)
    .all<{ product_id: string; piece_grams: number }>();
  const kept = new Map(stored.map((row) => [row.product_id, row.piece_grams]));
  const clear = [env.DB.prepare("DELETE FROM picnic_product_items WHERE key = ?").bind(key)];
  if (!products || products.length === 0) {
    await env.DB.batch([
      ...clear,
      env.DB.prepare("DELETE FROM picnic_products WHERE key = ?").bind(key),
    ]);
    return null;
  }
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO picnic_products (key, chosen_by) VALUES (?1, ?2)
       ON CONFLICT (key) DO UPDATE SET chosen_by = ?2,
         chosen_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
    ).bind(key, editor),
    ...clear,
    ...products.map((product, position) =>
      env.DB.prepare(
        `INSERT INTO picnic_product_items
           (key, position, product_id, name, brand, quantity, count, image_id, piece_grams)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        key,
        position,
        product.id,
        product.name,
        product.brand,
        product.quantity,
        product.count,
        picnicImageId(product.imageUrl),
        storedPieceGrams(key, product, kept.get(product.id) ?? null),
      ),
    ),
  ]);
  return (await readChoices(env, [key]))[0] ?? null;
}

/** One product, as before TASK-101: a set of one with a count from the line. */
export function chooseProduct(
  env: Env,
  name: string,
  product: ChosenProduct | null,
  editor: string,
): Promise<PicnicChoice | null> {
  return chooseProducts(env, name, product ? [{ ...product, count: null }] : null, editor);
}

/** The proposal per name without a choice: one search each, and the first failure stops. */
export async function proposeProducts(
  env: Env,
  names: string[],
): Promise<Record<string, PicnicProduct | null>> {
  const link = await linkedKey(env);
  const keys = [...new Set(names.map(pantryKey).filter(Boolean))];
  const { results } = await env.DB.prepare(
    `SELECT key FROM picnic_products WHERE key IN (${keys.map(() => "?").join(", ") || "NULL"})`,
  )
    .bind(...keys)
    .all<{ key: string }>();
  const chosen = new Set(results.map((row) => row.key));
  const proposals: Record<string, PicnicProduct | null> = {};
  // One client for all names, so they share one request budget.
  const catalog = openCatalog(link);
  for (const key of keys.filter((candidate) => !chosen.has(candidate))) {
    proposals[key] = (await runSearch(env, key, link, catalog)).proposal;
  }
  return proposals;
}

/** Products a call looks up a photo for; each is one Picnic search, well inside the budget. */
export const imageBatch = 5;

/**
 * Photos for products chosen before TASK-105 (TASK-109): a few per call, each found by a search on
 * the product's own name and matched on its id. Only the image id is kept; "" marks one looked for
 * without a photo, so it is not asked again. A failure of Picnic stops the call and keeps the rest.
 */
export async function backfillImages(env: Env): Promise<{ found: number; left: number }> {
  const link = await linkedKey(env);
  const { results } = await env.DB.prepare(
    `SELECT key, position, product_id, name FROM picnic_product_items
     WHERE image_id IS NULL ORDER BY key, position LIMIT ?`,
  )
    .bind(imageBatch)
    .all<{ key: string; position: number; product_id: string; name: string }>();
  const catalog = openCatalog(link);
  let found = 0;
  for (const row of results) {
    let all: PicnicProduct[];
    try {
      ({ all } = await searchAll(env, row.name, link, catalog));
    } catch {
      break;
    }
    const image = picnicImageId(all.find((product) => product.id === row.product_id)?.imageUrl);
    // Only the product that was looked up: a choice replaced meanwhile keeps its own state.
    const { meta } = await env.DB.prepare(
      `UPDATE picnic_product_items SET image_id = ?
       WHERE key = ? AND position = ? AND product_id = ? AND image_id IS NULL`,
    )
      .bind(image ?? "", row.key, row.position, row.product_id)
      .run();
    if (image && meta.changes > 0) found += 1;
  }
  const left = await env.DB.prepare(
    "SELECT COUNT(*) AS left FROM picnic_product_items WHERE image_id IS NULL",
  ).first<{ left: number }>();
  return { found, left: left?.left ?? 0 };
}
