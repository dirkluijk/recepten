import { pantryKey } from "../../shared/shopping.ts";
import type {
  BasketLine,
  BasketProduct,
  CartResult,
  PicnicChoice,
  PicnicProduct,
  ShoppingLine,
} from "../../shared/types.ts";
import { InputError } from "../db/editing.ts";
import { getShoppingList } from "../db/shopping.ts";
import { addToCart, PicnicError } from "./client.ts";
import { expireKey, linkedKey } from "./link.ts";
import { packCount } from "./packs.ts";
import { openCatalog, runSearch } from "./products.ts";

// "Naar Picnic" (TASK-97): a preview of the week's open lines with a product each, and adding them
// to the household's Picnic cart. Only add-to-cart; ordering stays in the Picnic app.

const claimMinutes = 2;

const open = (line: ShoppingLine) => !line.removed;

function fromChoice(choice: PicnicChoice): BasketProduct {
  return {
    id: choice.productId,
    name: choice.name,
    brand: choice.brand,
    quantity: choice.quantity,
    price: null,
    imageUrl: null,
    available: null,
  };
}

function fromSearch(product: PicnicProduct): BasketProduct {
  return {
    id: product.id,
    name: product.name,
    brand: product.brand,
    quantity: product.quantity,
    price: product.price,
    imageUrl: product.imageUrl,
    available: product.available,
  };
}

function toBasketLine(
  line: ShoppingLine,
  product: BasketProduct | null,
  source: BasketLine["source"],
): BasketLine {
  // A fixed grocery has its own count; a recipe line the packs its amount needs.
  const count = line.fixed
    ? (line.amount?.min ?? 1)
    : product
      ? packCount(line.amount, line.unit, product.quantity)
      : 1;
  return {
    key: line.key,
    name: line.name,
    amount: line.amount,
    unit: line.unit,
    fixed: line.fixed,
    product,
    source,
    count: Math.min(20, Math.max(1, count)),
    inCart: line.inCart,
  };
}

/** Every open line of the week, with its chosen product; the rest is "pending". No Picnic call. */
export async function basket(env: Env, week: string): Promise<BasketLine[]> {
  const list = await getShoppingList(env, week);
  return list.lines
    .filter(open)
    .map((line) =>
      line.product
        ? toBasketLine(line, fromChoice(line.product), "chosen")
        : toBasketLine(line, null, "pending"),
    );
}

/** Finds a product for a few pending lines: the only one bought before, else the first available. */
export async function resolveBasket(env: Env, week: string, keys: string[]): Promise<BasketLine[]> {
  const link = await linkedKey(env);
  const wanted = new Set(keys);
  const lines = (await getShoppingList(env, week)).lines.filter(
    (line) => open(line) && wanted.has(line.key),
  );
  const catalog = openCatalog(link);
  const searched = new Map<string, Awaited<ReturnType<typeof runSearch>>>();
  const resolved: BasketLine[] = [];
  for (const line of lines) {
    if (line.product) {
      resolved.push(toBasketLine(line, fromChoice(line.product), "chosen"));
      continue;
    }
    const query = pantryKey(line.name);
    const found = searched.get(query) ?? (await runSearch(env, query, link, catalog));
    searched.set(query, found);
    const guess = [...found.boughtBefore, ...found.results].find((product) => product.available);
    resolved.push(
      found.proposal
        ? toBasketLine(line, fromSearch(found.proposal), "bought-before")
        : guess
          ? toBasketLine(line, fromSearch(guess), "guess")
          : toBasketLine(line, null, "none"),
    );
  }
  return resolved;
}

/**
 * Adds the products to the cart, one Picnic call each. A line is claimed for the week first, so a
 * second tap, or another editor at the same time, adds nothing twice. A failed add frees the line
 * again; an expired key stops the rest.
 */
export async function addToPicnicCart(
  env: Env,
  week: string,
  items: { key: string; productId: string; count: number }[],
  editor: string,
): Promise<CartResult[]> {
  if (!/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(week)) {
    throw new InputError(`Onbekende week: ${week}`);
  }
  const link = await linkedKey(env);
  const results: CartResult[] = [];
  let stop: PicnicError | null = null;
  for (const item of items) {
    if (stop) {
      results.push({ key: item.key, status: "failed", error: stop.message });
      continue;
    }
    const { meta } = await env.DB.prepare(
      `INSERT INTO picnic_cart (week, line_key, product_id, count, state, added_by)
       VALUES (?1, ?2, ?3, ?4, 'adding', ?5)
       ON CONFLICT (week, line_key) DO UPDATE SET product_id = ?3, count = ?4, added_by = ?5,
         added_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE state = 'adding' AND added_at < ?6`,
    )
      .bind(
        week,
        item.key,
        item.productId,
        item.count,
        editor,
        new Date(Date.now() - claimMinutes * 60_000).toISOString(),
      )
      .run();
    if (meta.changes === 0) {
      results.push({ key: item.key, status: "already" });
      continue;
    }
    try {
      await addToCart(link.key, link.deviceId, item.productId, item.count);
      await env.DB.prepare("UPDATE picnic_cart SET state = 'added' WHERE week = ? AND line_key = ?")
        .bind(week, item.key)
        .run();
      results.push({ key: item.key, status: "added" });
    } catch (error) {
      await env.DB.prepare(
        "DELETE FROM picnic_cart WHERE week = ? AND line_key = ? AND state = 'adding'",
      )
        .bind(week, item.key)
        .run();
      const failure = error instanceof PicnicError ? error : new PicnicError("down");
      if (failure.failure === "expired") await expireKey(env, link.stored);
      if (failure.failure === "expired" || failure.failure === "blocked") stop = failure;
      results.push({ key: item.key, status: "failed", error: failure.message });
    }
  }
  return results;
}
