import { InputError } from "../db/editing.ts";
import {
  PicnicError,
  type RawOrderSummary,
  readCart,
  readOrderSummaries,
  removeFromCart,
} from "./client.ts";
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

/**
 * When the household last placed a Picnic order, from one POST /deliveries/summary: the newest
 * creation time of an order that was not cancelled (a second order for the same delivery counts
 * too), else the delivery's own time. Null when there is no order; undefined when it is not known,
 * also when an order that was not cancelled has no time: then the app cannot tell and offers no Vervang.
 */
async function lastOrder(link: {
  key: string;
  deviceId: string;
}): Promise<string | null | undefined> {
  let summaries: RawOrderSummary[];
  try {
    summaries = await readOrderSummaries(link.key, link.deviceId);
  } catch {
    return undefined;
  }
  const times: string[] = [];
  for (const summary of summaries) {
    if (summary.status === "CANCELLED") continue;
    const orders = (summary.orders ?? []).filter(
      (order) => order.status !== "CANCELLED" && !order.cancellation_time,
    );
    const found = [
      ...orders.map((order) => order.creation_time),
      ...(orders.length === 0 ? [summary.creation_time ?? summary.delivery_time?.start] : []),
    ];
    if (found.length === 0 || found.some((time) => !time || Number.isNaN(Date.parse(time)))) {
      return undefined;
    }
    times.push(...found.map((time) => new Date(time as string).toISOString()));
  }
  return times.sort().at(-1) ?? null;
}

/**
 * The app's claims that are still its own in the basket. Claims from before the last order become
 * 'ordered'; claims whose product is no longer in the basket become 'gone'. Both can be added again.
 */
async function addedByApp(
  env: Env,
  cart: Map<string, number>,
  ordered: string | null,
  readAt: string,
): Promise<AddedRow[]> {
  if (ordered) {
    await env.DB.prepare(
      "UPDATE picnic_cart SET state = 'ordered' WHERE state = 'added' AND added_at <= ?",
    )
      .bind(ordered)
      .run();
  }
  const { results } = await env.DB.prepare(
    "SELECT week, line_key, product_id, count, added_at FROM picnic_cart WHERE state = 'added' ORDER BY added_at",
  ).all<AddedRow & { added_at: string }>();
  // Only a claim older than the read of the basket: another editor's add may be landing right now.
  const gone = results.filter((row) => !cart.has(row.product_id) && row.added_at < readAt);
  if (gone.length > 0) {
    await env.DB.batch(
      gone.map((row) =>
        env.DB.prepare(
          `UPDATE picnic_cart SET state = 'gone'
           WHERE week = ? AND line_key = ? AND product_id = ? AND state = 'added'`,
        ).bind(row.week, row.line_key, row.product_id),
      ),
    );
  }
  return results.filter((row) => cart.has(row.product_id));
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
  const readAt = new Date().toISOString();
  const cart = await readCart(link.key, link.deviceId);
  const total = [...cart.values()].reduce((sum, count) => sum + count, 0);
  if (total === 0) return { total, fromApp: 0 };
  // Without the last order the app cannot tell its products from ones added by hand: no Vervang.
  const ordered = await lastOrder(link);
  if (ordered === undefined) return { total, fromApp: 0 };
  const fromApp = plan(await addedByApp(env, cart, ordered, readAt), cart).reduce(
    (sum, item) => sum + item.count,
    0,
  );
  return { total, fromApp };
}

/**
 * Takes what the app added out of the basket, one remove call per product. Each claim is taken over
 * ('added' to 'removing') only when it still is 'added', so two replaces at once remove it once. A
 * clear answer makes them 'removed' (or back to 'added' when Picnic refused); no answer leaves them
 * 'removing', which is never removed again blindly. An expired key or a block stops the rest.
 */
export async function replaceAppItems(env: Env): Promise<RemoveResult[]> {
  const link = await linkedKey(env);
  const readAt = new Date().toISOString();
  const cart = await readCart(link.key, link.deviceId);
  const ordered = await lastOrder(link);
  if (ordered === undefined) {
    throw new InputError(
      "Picnic vertelt nu niet wat er al besteld is. Voeg toe in plaats van vervangen.",
      502,
    );
  }
  const results: RemoveResult[] = [];
  let stop: PicnicError | null = null;
  for (const planned of plan(await addedByApp(env, cart, ordered, readAt), cart)) {
    const result = (
      count: number,
      status: RemoveResult["status"],
      error?: string,
    ): RemoveResult => ({
      productId: planned.productId,
      count,
      status,
      ...(error ? { error } : {}),
    });
    if (stop) {
      results.push(result(planned.count, "failed", stop.message));
      continue;
    }
    const taken: AddedRow[] = [];
    for (const row of planned.claims) {
      const { meta } = await env.DB.prepare(
        `UPDATE picnic_cart SET state = 'removing'
         WHERE week = ? AND line_key = ? AND product_id = ? AND state = 'added'`,
      )
        .bind(row.week, row.line_key, row.product_id)
        .run();
      if (meta.changes > 0) taken.push(row);
    }
    const count = Math.min(
      planned.count,
      taken.reduce((sum, row) => sum + row.count, 0),
    );
    if (count === 0) continue;
    const claims = (state: string, from: string) =>
      env.DB.batch(
        taken.map((row) =>
          env.DB.prepare(
            "UPDATE picnic_cart SET state = ? WHERE week = ? AND line_key = ? AND product_id = ? AND state = ?",
          ).bind(state, row.week, row.line_key, row.product_id, from),
        ),
      );
    try {
      await removeFromCart(link.key, link.deviceId, planned.productId, count);
    } catch (error) {
      const failure = error instanceof PicnicError ? error : new PicnicError("down", false);
      if (failure.answered) {
        await claims("added", "removing");
        results.push(result(count, "failed", failure.message));
      } else {
        results.push(result(count, "uncertain", uncertain));
      }
      if (failure.failure === "expired") await expireKey(env, link.stored);
      if (failure.failure === "expired" || failure.failure === "blocked") stop = failure;
      continue;
    }
    await claims("removed", "removing");
    results.push(result(count, "removed"));
  }
  return results;
}
