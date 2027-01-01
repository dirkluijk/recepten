import { PicnicError, readCart, removeFromCart } from "./client.ts";
import { expireKey, linkedKey } from "./link.ts";

// "Vervang wat de app eerder toevoegde" (TASK-110): takes out of the Picnic basket only what the app
// put in it before. Products added by hand are never touched, and the basket is never emptied.

export interface BasketCount {
  /** Packs in the basket. */
  total: number;
  /** Of those, packs the app added before and could take out again. */
  fromApp: number;
}

export interface RemoveResult {
  productId: string;
  count: number;
  status: "removed" | "failed" | "uncertain";
  error?: string;
}

interface AddedRow {
  week: string;
  line_key: string;
  product_id: string;
  count: number;
}

const uncertain =
  "Misschien is dit al uit je Picnic-mandje gehaald. Kijk in Picnic voor je het nog eens doet.";

async function addedByApp(env: Env): Promise<AddedRow[]> {
  const { results } = await env.DB.prepare(
    "SELECT week, line_key, product_id, count FROM picnic_cart WHERE state = 'added' ORDER BY added_at",
  ).all<AddedRow>();
  return results;
}

/** Per product: how many packs to take out, at most what the app added and what is still there. */
function plan(rows: AddedRow[], cart: Map<string, number>) {
  const byProduct = new Map<string, AddedRow[]>();
  for (const row of rows)
    byProduct.set(row.product_id, [...(byProduct.get(row.product_id) ?? []), row]);
  return [...byProduct].flatMap(([productId, claims]) => {
    const ours = claims.reduce((sum, row) => sum + row.count, 0);
    const count = Math.min(ours, cart.get(productId) ?? 0);
    return count > 0 ? [{ productId, count, claims }] : [];
  });
}

/** One read of the basket, for the question before adding. */
export async function basketCount(env: Env): Promise<BasketCount> {
  const link = await linkedKey(env);
  const cart = await readCart(link.key, link.deviceId);
  const total = [...cart.values()].reduce((sum, count) => sum + count, 0);
  const fromApp = plan(await addedByApp(env), cart).reduce((sum, item) => sum + item.count, 0);
  return { total, fromApp };
}

/**
 * Takes what the app added out of the basket, one remove call per product. Claims go to 'removing'
 * first; a clear answer makes them 'removed' (or back to 'added' when Picnic refused), no answer
 * leaves them 'removing', which is never removed again blindly. An expired key or a block stops it.
 */
export async function replaceAppItems(env: Env): Promise<RemoveResult[]> {
  const link = await linkedKey(env);
  const cart = await readCart(link.key, link.deviceId);
  const results: RemoveResult[] = [];
  let stop: PicnicError | null = null;
  for (const item of plan(await addedByApp(env), cart)) {
    if (stop) {
      results.push({
        productId: item.productId,
        count: item.count,
        status: "failed",
        error: stop.message,
      });
      continue;
    }
    const claims = (state: string, from: string) =>
      env.DB.batch(
        item.claims.map((row) =>
          env.DB.prepare(
            "UPDATE picnic_cart SET state = ? WHERE week = ? AND line_key = ? AND product_id = ? AND state = ?",
          ).bind(state, row.week, row.line_key, row.product_id, from),
        ),
      );
    await claims("removing", "added");
    try {
      await removeFromCart(link.key, link.deviceId, item.productId, item.count);
    } catch (error) {
      const failure = error instanceof PicnicError ? error : new PicnicError("down", false);
      if (failure.answered) {
        await claims("added", "removing");
        results.push({
          productId: item.productId,
          count: item.count,
          status: "failed",
          error: failure.message,
        });
      } else {
        results.push({
          productId: item.productId,
          count: item.count,
          status: "uncertain",
          error: uncertain,
        });
      }
      if (failure.failure === "expired") await expireKey(env, link.stored);
      if (failure.failure === "expired" || failure.failure === "blocked") stop = failure;
      continue;
    }
    await claims("removed", "removing");
    results.push({ productId: item.productId, count: item.count, status: "removed" });
  }
  return results;
}
