import { pantryKey } from "../../shared/shopping.ts";
import type {
  Amount,
  BasketItem,
  BasketLine,
  BasketProduct,
  CartResult,
  CartState,
  PicnicChoiceProduct,
  PicnicProduct,
  ShoppingLine,
} from "../../shared/types.ts";
import { InputError } from "../db/editing.ts";
import { cartStates, getShoppingList } from "../db/shopping.ts";
import { addToCart, PicnicError } from "./client.ts";
import { expireKey, linkedKey } from "./link.ts";
import {
  baseUnit,
  gramsOf,
  guessPieceGrams,
  inBase,
  needsPieceWeight,
  packsFor,
  piecesPerPack,
} from "./packs.ts";
import { openCatalog, searchAll } from "./products.ts";

// "Naar Picnic" (TASK-97): a preview of the week's open lines with a product each, and adding them
// to the household's Picnic cart. Only add-to-cart; ordering stays in the Picnic app.

const claimMinutes = 2;

const open = (line: ShoppingLine) => !line.removed;

function fromChoice(product: PicnicChoiceProduct): BasketProduct {
  return {
    id: product.id,
    name: product.name,
    brand: product.brand,
    quantity: product.quantity,
    price: null,
    imageUrl: product.imageUrl ?? null,
    // The last known state: false when known unavailable, else not known here.
    available: product.unavailable ? false : null,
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

type States = Map<string, Map<string, Exclude<CartState, null>>>;

/** A preview line from its products, each with a count. */
function toBasketLine(
  line: ShoppingLine,
  products: {
    product: BasketProduct;
    count: number | null;
    pieceGrams?: number | null | undefined;
  }[],
  source: BasketLine["source"],
  states: States,
): BasketLine {
  const fixedCount = Math.min(99, Math.max(1, line.amount?.min ?? 1));
  // Without a unit, or in one like pak or fles, a fixed grocery's count is packs (TASK-115).
  const inPacks = !line.unit || !inBase(line.amount, line.unit);
  // A fixed grocery's packs plus what the recipes need of it, in packs of this product; a need
  // it cannot count in this pack (spoons against grams) is covered by the fixed part. With a unit
  // of pieces, weight or volume (TASK-115) the fixed part is added to the needs in the same kind
  // first, and the sum counted in packs: 6 eggs and 4 for pancakes are 10, two boxes of 6.
  const fixedWithNeeds = (pack: string, grams: number | null): { packs: number; fits: boolean } => {
    const packsOf = (need: { amount: Amount | null; unit: string | null }) =>
      packsFor(need.amount, need.unit, pack, grams) ?? 0;
    const fixed = inPacks ? null : inBase(line.amount, line.unit);
    if (!fixed) {
      return {
        packs: fixedCount + line.needs.reduce((sum, need) => sum + packsOf(need), 0),
        fits: true,
      };
    }
    const same = line.needs.filter((need) => inBase(need.amount, need.unit)?.base === fixed.base);
    const total =
      fixed.value +
      same.reduce((sum, need) => sum + (inBase(need.amount, need.unit)?.value ?? 0), 0);
    const counted = packsFor({ min: total, max: null }, baseUnit(fixed.base), pack, grams);
    const rest = line.needs
      .filter((need) => !same.includes(need))
      .reduce((sum, need) => sum + packsOf(need), 0);
    // A count that does not fit the product (pieces against grams) is one pack, to be checked.
    return counted === null
      ? { packs: 1 + rest, fits: false }
      : { packs: counted + rest, fits: true };
  };
  // A product's own count first; a single product without one follows the line (a fixed
  // grocery's count with its needs, or the packs the amount needs); in a set of several, one pack.
  // The full count first; only the total is cut to 99, the most one add takes, and said so.
  const items: BasketItem[] = products.map(({ product, count, pieceGrams }) => {
    // Grams against a product sold per piece count with its weight per piece (TASK-113); a search
    // result has none stored, so it starts from the guess.
    const grams =
      pieceGrams === undefined
        ? guessPieceGrams(pantryKey(line.name), product.name, product.quantity)
        : pieceGrams;
    const fromLine =
      count === null && products.length === 1 && !line.fixed
        ? packsFor(line.amount, line.unit, product.quantity, grams)
        : null;
    const fixedFit =
      line.fixed && count === null && products.length === 1
        ? fixedWithNeeds(product.quantity, grams)
        : { packs: fixedCount, fits: true };
    const needed =
      count ?? (products.length > 1 ? 1 : line.fixed ? fixedFit.packs : (fromLine ?? 1));
    // Only for a count that follows the line (or a fixed grocery's recipe needs): grams against a
    // product sold per piece. Without a weight per piece those grams are not counted, and the
    // count is to be checked.
    const follows = count === null && products.length === 1;
    const gramNeeds = !follows
      ? []
      : line.fixed
        ? line.needs
        : [{ amount: line.amount, unit: line.unit }];
    const needGrams = gramNeeds
      .filter((need) => needsPieceWeight(need.unit, product.quantity))
      .reduce<number | null>((sum, need) => {
        const needed = gramsOf(need.amount, need.unit);
        return needed === null ? sum : (sum ?? 0) + needed;
      }, null);
    const pieces = piecesPerPack(product.quantity);
    return {
      product,
      count: Math.min(99, needed),
      capped: needed > 99,
      cart: states.get(line.key)?.get(product.id) ?? null,
      unavailable: product.available === false,
      ...((needGrams !== null && !grams) || !fixedFit.fits ? { needsCount: true as const } : {}),
      ...(needGrams !== null && pieces
        ? { weight: { needGrams, pieceGrams: grams, piecesPerPack: pieces } }
        : {}),
    };
  });
  return {
    key: line.key,
    name: line.name,
    amount: line.amount,
    unit: line.unit,
    fixed: line.fixed,
    product: items[0]?.product ?? null,
    source,
    count: items[0]?.count ?? (line.fixed && inPacks ? fixedCount : 1),
    capped: items[0]?.capped ?? false,
    inCart: line.inCart,
    cart: line.cart,
    items,
    needs: line.needs,
    unavailable: items.some((item) => item.unavailable),
  };
}

const chosenItems = (line: ShoppingLine) =>
  (line.product?.products ?? []).map((product) => ({
    product: fromChoice(product),
    count: product.count,
    pieceGrams: product.pieceGrams ?? null,
  }));

/** Every open line of the week, with its chosen product; the rest is "pending". No Picnic call. */
export async function basket(env: Env, week: string): Promise<BasketLine[]> {
  const list = await getShoppingList(env, week);
  const states = await cartStates(env, week);
  return list.lines
    .filter(open)
    .map((line) =>
      line.product
        ? toBasketLine(line, chosenItems(line), "chosen", states)
        : toBasketLine(line, [], "pending", states),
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
  const states = await cartStates(env, week);
  const catalog = openCatalog(link);
  const searched = new Map<string, Awaited<ReturnType<typeof searchAll>>>();
  const resolved: BasketLine[] = [];
  for (const line of lines) {
    const query = pantryKey(line.name);
    const { search: found, all } =
      searched.get(query) ?? (await searchAll(env, query, link, catalog));
    searched.set(query, { search: found, all });
    if (line.product) {
      // Each chosen product with its price, image and availability when the search has it.
      const items = line.product.products.map((chosen) => {
        const live = all.find((product) => product.id === chosen.id);
        return {
          product: live
            ? { ...fromSearch(live), name: chosen.name, quantity: chosen.quantity }
            : fromChoice(chosen),
          count: chosen.count,
          pieceGrams: chosen.pieceGrams ?? null,
        };
      });
      resolved.push(toBasketLine(line, items, "chosen", states));
      // Remember what the search said, for the list and for adding; a product it did not
      // find keeps its last known state.
      const seen = line.product.products.flatMap((chosen) => {
        const live = all.find((product) => product.id === chosen.id);
        return live ? [{ id: chosen.id, available: live.available }] : [];
      });
      if (seen.length > 0) {
        await env.DB.batch(
          seen.map(({ id, available }) =>
            env.DB.prepare(
              `INSERT INTO picnic_availability (product_id, available) VALUES (?, ?)
               ON CONFLICT (product_id) DO UPDATE SET available = excluded.available,
                 checked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
            ).bind(id, available ? 1 : 0),
          ),
        );
      }
      continue;
    }
    const guess = [...found.boughtBefore, ...found.results].find((product) => product.available);
    const proposed = found.proposal ?? guess ?? null;
    resolved.push(
      found.proposal
        ? toBasketLine(
            line,
            [{ product: fromSearch(found.proposal), count: null }],
            "bought-before",
            states,
          )
        : guess
          ? toBasketLine(line, [{ product: fromSearch(guess), count: null }], "guess", states)
          : toBasketLine(line, [], "none", states),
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
const running = (key: string, productId: string): CartResult => ({
  key,
  productId,
  status: "adding",
  error: "Dit wordt nu al toegevoegd. Kijk zo nog eens.",
});

const uncertain =
  "Misschien staat dit al in je Picnic-mandje. Kijk in Picnic of voeg het toch toe.";

interface Claim {
  state: "adding" | "added" | "unknown" | "removing" | "removed" | "ordered" | "gone";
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
    "SELECT state, added_at FROM picnic_cart WHERE week = ? AND line_key = ? AND product_id = ?",
  )
    .bind(week, item.key, item.productId)
    .first<Claim>();
  const answer = (status: CartResult["status"], error?: string): CartResult => ({
    key: item.key,
    productId: item.productId,
    status,
    ...(error ? { error } : {}),
  });
  const staleBefore = new Date(Date.now() - claimMinutes * 60_000).toISOString();
  if (existing && ["removed", "ordered", "gone"].includes(existing.state)) {
    // Taken out by "Vervang", ordered, or no longer in the basket: a new add starts afresh.
    const { meta } = await env.DB.prepare(
      `UPDATE picnic_cart SET state = 'adding', count = ?, added_by = ?,
         added_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE week = ? AND line_key = ? AND product_id = ? AND state = ?`,
    )
      .bind(item.count, editor, week, item.key, item.productId, existing.state)
      .run();
    return meta.changes === 0 ? running(item.key, item.productId) : null;
  }
  if (existing) {
    const open =
      existing.state === "unknown" ||
      existing.state === "removing" ||
      existing.added_at < staleBefore;
    if (existing.state === "added") return answer("already");
    if (!open) return running(item.key, item.productId);
    if (!item.force) return answer("uncertain", uncertain);
    // Take it over only as it was read, so two editors who both force it add it once.
    const { meta } = await env.DB.prepare(
      `UPDATE picnic_cart SET state = 'adding', count = ?, added_by = ?,
         added_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE week = ? AND line_key = ? AND product_id = ? AND state = ? AND added_at = ?`,
    )
      .bind(item.count, editor, week, item.key, item.productId, existing.state, existing.added_at)
      .run();
    return meta.changes === 0 ? running(item.key, item.productId) : null;
  }
  const { meta } = await env.DB.prepare(
    `INSERT INTO picnic_cart (week, line_key, product_id, count, state, added_by)
     VALUES (?, ?, ?, ?, 'adding', ?) ON CONFLICT (week, line_key, product_id) DO NOTHING`,
  )
    .bind(week, item.key, item.productId, item.count, editor)
    .run();
  return meta.changes === 0 ? running(item.key, item.productId) : null;
}

/**
 * Records that Picnic took the add, in a few tries. False when it could not be written down: the
 * claim then stays 'adding', which later reads as uncertain and is never added again blindly.
 */
async function markAdded(env: Env, week: string, key: string, productId: string): Promise<boolean> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await env.DB.prepare(
        "UPDATE picnic_cart SET state = 'added' WHERE week = ? AND line_key = ? AND product_id = ?",
      )
        .bind(week, key, productId)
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
  // Nothing goes to Picnic while a product on an open line is known not to be deliverable: swap
  // it or take its line off first (TASK-117).
  const sent = items.filter((item) => openLines.has(item.key));
  const ids = [...new Set(sent.map((item) => item.productId))];
  if (ids.length > 0) {
    const { results: blocked } = await env.DB.prepare(
      `SELECT product_id FROM picnic_availability
       WHERE available = 0 AND product_id IN (${ids.map(() => "?").join(", ")})`,
    )
      .bind(...ids)
      .all<{ product_id: string }>();
    if (blocked.length > 0) {
      const blockedIds = new Set(blocked.map((row) => row.product_id));
      const names = [
        ...new Set(
          sent
            .filter((item) => blockedIds.has(item.productId))
            .map(
              (item) =>
                openLines
                  .get(item.key)
                  ?.product?.products.find((product) => product.id === item.productId)?.name ??
                item.productId,
            ),
        ),
      ];
      throw new InputError(
        `Niet leverbaar: ${names.join(", ")}. Wissel het product of haal de regel weg.`,
      );
    }
  }
  const results: CartResult[] = [];
  let stop: PicnicError | null = null;
  for (const item of items) {
    const answer = (status: CartResult["status"], error?: string): CartResult => ({
      key: item.key,
      productId: item.productId,
      status,
      ...(error ? { error } : {}),
    });
    const line = openLines.get(item.key);
    if (!line) {
      results.push(answer("failed", "Deze regel staat niet (meer) op de lijst."));
      continue;
    }
    // A line with a choice takes only its products; without one, only the preview's proposal.
    const allowed = line.product
      ? line.product.products.some((product) => product.id === item.productId)
      : proposals.get(item.key) === item.productId;
    if (!allowed) {
      results.push(answer("failed", "Kies eerst een product voor deze regel."));
      continue;
    }
    if (stop) {
      results.push(answer("failed", stop.message));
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
          `DELETE FROM picnic_cart WHERE week = ? AND line_key = ? AND product_id = ?
             AND state = 'adding'`,
        )
          .bind(week, item.key, item.productId)
          .run();
        results.push(answer("failed", failure.message));
      } else {
        await env.DB.prepare(
          `UPDATE picnic_cart SET state = 'unknown'
           WHERE week = ? AND line_key = ? AND product_id = ? AND state = 'adding'`,
        )
          .bind(week, item.key, item.productId)
          .run();
        results.push(answer("uncertain", uncertain));
      }
      if (failure.failure === "expired") await expireKey(env, link.stored);
      if (failure.failure === "expired" || failure.failure === "blocked") stop = failure;
      continue;
    }
    results.push(
      (await markAdded(env, week, item.key, item.productId))
        ? answer("added")
        : answer("uncertain", uncertain),
    );
  }
  return results;
}
