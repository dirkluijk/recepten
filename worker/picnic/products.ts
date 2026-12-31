import PicnicClient from "picnic-api";
import { pantryKey } from "../../shared/shopping.ts";
import type { PicnicChoice, PicnicProduct, PicnicSearch } from "../../shared/types.ts";
import { InputError } from "../db/editing.ts";
import { household } from "../db/menu.ts";
import { PicnicError } from "./client.ts";
import { expireKey, linkedKey } from "./link.ts";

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
  product_id: string;
  name: string;
  brand: string | null;
  quantity: string;
  chosen_by: string;
  chosen_at: string;
}

async function toChoices(env: Env, rows: ChoiceRow[]): Promise<PicnicChoice[]> {
  const names = new Map((await household(env)).map((member) => [member.id, member.name]));
  return rows.map((row) => ({
    key: row.key,
    productId: row.product_id,
    name: row.name,
    brand: row.brand,
    quantity: row.quantity,
    chosenAt: row.chosen_at,
    chosenBy: names.get(row.chosen_by.toLowerCase()) ?? row.chosen_by,
  }));
}

export async function listChoices(env: Env): Promise<Record<string, PicnicChoice>> {
  const { results } = await env.DB.prepare(
    "SELECT key, product_id, name, brand, quantity, chosen_by, chosen_at FROM picnic_products ORDER BY key",
  ).all<ChoiceRow>();
  return Object.fromEntries((await toChoices(env, results)).map((choice) => [choice.key, choice]));
}

export async function chooseProduct(
  env: Env,
  name: string,
  product: { id: string; name: string; brand: string | null; quantity: string } | null,
  editor: string,
): Promise<PicnicChoice | null> {
  const key = pantryKey(name);
  if (!key) throw new InputError("Vul een naam in.");
  if (!product) {
    await env.DB.prepare("DELETE FROM picnic_products WHERE key = ?").bind(key).run();
    return null;
  }
  const row = await env.DB.prepare(
    `INSERT INTO picnic_products (key, product_id, name, brand, quantity, chosen_by)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT (key) DO UPDATE SET product_id = ?2, name = ?3, brand = ?4, quantity = ?5,
       chosen_by = ?6, chosen_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     RETURNING key, product_id, name, brand, quantity, chosen_by, chosen_at`,
  )
    .bind(key, product.id, product.name, product.brand, product.quantity, editor)
    .first<ChoiceRow>();
  if (!row) throw new Error("Upsert returned no row");
  return (await toChoices(env, [row]))[0] ?? null;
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
