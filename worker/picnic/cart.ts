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
import { openCatalog, searchAll } from "./products.ts";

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
  // A fixed grocery has its own count (up to 99); a recipe line the packs its amount needs.
  const count = line.fixed
    ? Math.min(99, Math.max(1, line.amount?.min ?? 1))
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
    count,
    inCart: line.inCart,
    cart: line.cart,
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

/**
 * Finds a product for a few lines: the only one bought before, else the first available. A chosen
 * product stays, with its price, image and availability from the search when it is in there.
 */
export async function resolveBasket(env: Env, week: string, keys: string[]): Promise<BasketLine[]> {
  const link = await linkedKey(env);
  const wanted = new Set(keys);
  const lines = (await getShoppingList(env, week)).lines.filter(
    (line) => open(line) && wanted.has(line.key),
  );
  const catalog = openCatalog(link);
  const searched = new Map<string, Awaited<ReturnType<typeof searchAll>>>();
  const resolved: BasketLine[] = [];
  for (const line of lines) {
    const query = pantryKey(line.name);
    const { search: found, all } =
      searched.get(query) ?? (await searchAll(env, query, link, catalog));
    searched.set(query, { search: found, all });
    if (line.product) {
      const chosen = line.product;
      const live = all.find((product) => product.id === chosen.productId);
      resolved.push(
        toBasketLine(
          line,
          live
            ? { ...fromSearch(live), name: chosen.name, quantity: chosen.quantity }
            : fromChoice(chosen),
          "chosen",
        ),
      );
      continue;
    }
    const guess = [...found.boughtBefore, ...found.results].find((product) => product.available);
    const proposed = found.proposal ?? guess ?? null;
    resolved.push(
      found.proposal
        ? toBasketLine(line, fromSearch(found.proposal), "bought-before")
        : guess
          ? toBasketLine(line, fromSearch(guess), "guess")
          : toBasketLine(line, null, "none"),
    );
    // Adding takes only this product or the remembered choice.
    if (proposed) {
      await env.DB.prepare(
        `INSERT INTO picnic_proposals (week, line_key, product_id) VALUES (?, ?, ?)
         ON CONFLICT (week, line_key) DO UPDATE SET product_id = excluded.product_id,
           created_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
      )
        .bind(week, line.key, proposed.id)
        .run();
    }
  }
  return resolved;
}

/** Another add of the line is running right now. */
const running = (key: string): CartResult => ({
  key,
  status: "adding",
  error: "Dit wordt nu al toegevoegd. Kijk zo nog eens.",
});

const uncertain =
  "Misschien staat dit al in je Picnic-mandje. Kijk in Picnic of voeg het toch toe.";

interface Claim {
  state: "adding" | "added" | "unknown";
  added_at: string;
}

/**
 * Claims the line for this add. Null with the answer for the editor when it must not be added now:
 * already in the cart, being added right now, or an earlier add with no known outcome (then only
 * with force).
 */
async function claim(
  env: Env,
  week: string,
  item: { key: string; productId: string; count: number; force?: boolean | undefined },
  editor: string,
): Promise<CartResult | null> {
  const existing = await env.DB.prepare(
    "SELECT state, added_at FROM picnic_cart WHERE week = ? AND line_key = ?",
  )
    .bind(week, item.key)
    .first<Claim>();
  const staleBefore = new Date(Date.now() - claimMinutes * 60_000).toISOString();
  if (existing) {
    const open = existing.state === "unknown" || existing.added_at < staleBefore;
    if (existing.state === "added") return { key: item.key, status: "already" };
    if (!open) return running(item.key);
    if (!item.force) return { key: item.key, status: "uncertain", error: uncertain };
    // Take it over only as it was read, so two editors who both force it add it once.
    const { meta } = await env.DB.prepare(
      `UPDATE picnic_cart SET state = 'adding', product_id = ?, count = ?, added_by = ?,
         added_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE week = ? AND line_key = ? AND state = ? AND added_at = ?`,
    )
      .bind(item.productId, item.count, editor, week, item.key, existing.state, existing.added_at)
      .run();
    return meta.changes === 0 ? running(item.key) : null;
  }
  const { meta } = await env.DB.prepare(
    `INSERT INTO picnic_cart (week, line_key, product_id, count, state, added_by)
     VALUES (?, ?, ?, ?, 'adding', ?) ON CONFLICT (week, line_key) DO NOTHING`,
  )
    .bind(week, item.key, item.productId, item.count, editor)
    .run();
  return meta.changes === 0 ? running(item.key) : null;
}

/**
 * Records that Picnic took the add, in a few tries. False when it could not be written down: the
 * claim then stays 'adding', which later reads as uncertain and is never added again blindly.
 */
async function markAdded(env: Env, week: string, key: string): Promise<boolean> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await env.DB.prepare("UPDATE picnic_cart SET state = 'added' WHERE week = ? AND line_key = ?")
        .bind(week, key)
        .run();
      return true;
    } catch {
      // Picnic has it; try to write it down again.
    }
  }
  return false;
}

/**
 * Adds the products to the cart, one Picnic call each. A line is claimed for the week first, so a
 * second tap, or another editor at the same time, adds nothing twice. Only an add Picnic refused
 * frees the line; one without an answer becomes 'unknown'. An expired key or a block stops the rest.
 */
export async function addToPicnicCart(
  env: Env,
  week: string,
  items: { key: string; productId: string; count: number; force?: boolean | undefined }[],
  editor: string,
): Promise<CartResult[]> {
  if (!/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(week)) {
    throw new InputError(`Onbekende week: ${week}`);
  }
  const link = await linkedKey(env);
  // Only lines that are on the week's list and not taken off: no made-up or removed keys. And only
  // the product the household chose for the line, or the one the preview proposed for it.
  const openLines = new Map(
    (await getShoppingList(env, week)).lines.filter(open).map((line) => [line.key, line]),
  );
  const { results: proposalRows } = await env.DB.prepare(
    "SELECT line_key, product_id FROM picnic_proposals WHERE week = ?",
  )
    .bind(week)
    .all<{ line_key: string; product_id: string }>();
  const proposals = new Map(proposalRows.map((row) => [row.line_key, row.product_id]));
  const results: CartResult[] = [];
  let stop: PicnicError | null = null;
  for (const item of items) {
    const line = openLines.get(item.key);
    if (!line) {
      results.push({
        key: item.key,
        status: "failed",
        error: "Deze regel staat niet (meer) op de lijst.",
      });
      continue;
    }
    if (line.product?.productId !== item.productId && proposals.get(item.key) !== item.productId) {
      results.push({
        key: item.key,
        status: "failed",
        error: "Kies eerst een product voor deze regel.",
      });
      continue;
    }
    if (stop) {
      results.push({ key: item.key, status: "failed", error: stop.message });
      continue;
    }
    const refused = await claim(env, week, item, editor);
    if (refused) {
      results.push(refused);
      continue;
    }
    try {
      await addToCart(link.key, link.deviceId, item.productId, item.count);
    } catch (error) {
      const failure = error instanceof PicnicError ? error : new PicnicError("down", false);
      if (failure.answered) {
        await env.DB.prepare(
          "DELETE FROM picnic_cart WHERE week = ? AND line_key = ? AND state = 'adding'",
        )
          .bind(week, item.key)
          .run();
        results.push({ key: item.key, status: "failed", error: failure.message });
      } else {
        await env.DB.prepare(
          "UPDATE picnic_cart SET state = 'unknown' WHERE week = ? AND line_key = ? AND state = 'adding'",
        )
          .bind(week, item.key)
          .run();
        results.push({ key: item.key, status: "uncertain", error: uncertain });
      }
      if (failure.failure === "expired") await expireKey(env, link.stored);
      if (failure.failure === "expired" || failure.failure === "blocked") stop = failure;
      continue;
    }
    results.push(
      (await markAdded(env, week, item.key))
        ? { key: item.key, status: "added" }
        : { key: item.key, status: "uncertain", error: uncertain },
    );
  }
  return results;
}
