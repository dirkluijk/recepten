import type { FreezerItemBody, MenuIdeaBody } from "../../shared/schema.ts";
import type { FreezerItem, MenuIdea } from "../../shared/types.ts";
import { InputError } from "./editing.ts";

// Inspiratie and Vriezer next to the week menu. Only reached through /api/menu, which requires an
// editor session.

interface IdeaRow {
  id: number;
  kind: MenuIdea["kind"];
  text: string;
  url: string | null;
  planned: string | null;
  pinned: number;
}

const toIdea = (row: IdeaRow): MenuIdea => ({ ...row, pinned: row.pinned === 1 });

interface FreezerRow {
  id: number;
  name: string;
  count: number | null;
  unit: string | null;
  for_whom: string | null;
  planned: string | null;
  planned_amount: number;
}

const toFreezerItem = (row: FreezerRow): FreezerItem => ({
  id: row.id,
  name: row.name,
  count: row.count,
  unit: row.unit,
  forWhom: row.for_whom,
  planned: row.planned,
  plannedAmount: row.planned_amount,
});

const orNull = (value: string | null) => value || null;

/** Ideas and easy dishes; an idea that was on the menu before today has been eaten and is left out. */
export async function listIdeas(env: Env, today: string): Promise<MenuIdea[]> {
  const { results } = await env.DB.prepare(
    `SELECT i.id, i.kind, i.text, i.url,
       (SELECT min(d.date) FROM menu_dishes d WHERE d.idea_id = i.id AND d.date >= ?1) AS planned,
       i.pinned_at IS NOT NULL AS pinned
     FROM menu_ideas i
     WHERE i.kind = 'easy'
       OR NOT EXISTS (SELECT 1 FROM menu_dishes d WHERE d.idea_id = i.id AND d.date < ?1)
     ORDER BY i.pinned_at IS NULL, i.pinned_at DESC, i.id`,
  )
    .bind(today)
    .all<IdeaRow>();
  return results.map(toIdea);
}

export async function addIdeas(
  env: Env,
  kind: MenuIdea["kind"],
  items: Omit<MenuIdeaBody, "kind">[],
  by: string,
): Promise<MenuIdea[]> {
  const results = await env.DB.batch<IdeaRow>(
    items.map((item) =>
      env.DB.prepare(
        "INSERT INTO menu_ideas (kind, text, url, created_by) VALUES (?, ?, ?, ?) RETURNING id, kind, text, url, NULL AS planned, 0 AS pinned",
      ).bind(kind, item.text, orNull(item.url), by),
    ),
  );
  return results.flatMap((result) => result.results.map(toIdea));
}

export async function pinIdea(env: Env, id: number, pinned: boolean): Promise<void> {
  const { meta } = await env.DB.prepare(
    "UPDATE menu_ideas SET pinned_at = CASE WHEN ?1 THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') END WHERE id = ?2",
  )
    .bind(pinned ? 1 : 0, id)
    .run();
  if (meta.changes === 0) throw new InputError("Dit ideetje bestaat niet meer.", 404);
}

export async function updateIdea(env: Env, id: number, body: MenuIdeaBody): Promise<void> {
  const { meta } = await env.DB.prepare(
    "UPDATE menu_ideas SET kind = ?, text = ?, url = ? WHERE id = ?",
  )
    .bind(body.kind, body.text, orNull(body.url), id)
    .run();
  if (meta.changes === 0) throw new InputError("Dit ideetje bestaat niet meer.", 404);
}

export async function deleteIdea(env: Env, id: number): Promise<void> {
  const { meta } = await env.DB.prepare("DELETE FROM menu_ideas WHERE id = ?").bind(id).run();
  if (meta.changes === 0) throw new InputError("Dit ideetje bestaat niet meer.", 404);
}

// Freezer dishes of days before today that did not take their amount off the count yet.
const unused = `SELECT d.freezer_id, d.date, sum(coalesce(d.amount, 1)) AS amount FROM menu_dishes d
  WHERE d.freezer_id IS NOT NULL AND d.date < ?1
    AND NOT EXISTS (SELECT 1 FROM freezer_used u WHERE u.freezer_id = d.freezer_id AND u.date = d.date)
  GROUP BY d.freezer_id, d.date`;

/**
 * The freezer list. Each day that had a freezer item on the menu before today takes the dish's
 * amount (or one) off its count once; an item without a count counts as one, and an item at 0 is
 * removed.
 */
export async function listFreezer(env: Env, today: string): Promise<FreezerItem[]> {
  const eaten = `(SELECT coalesce(sum(e.amount), 0) FROM (${unused}) e
    WHERE e.freezer_id = freezer_items.id)`;
  const [, , , list] = await env.DB.batch<FreezerRow>([
    env.DB.prepare(`DELETE FROM freezer_items WHERE coalesce(count, 1) - ${eaten} <= 0`).bind(
      today,
    ),
    env.DB.prepare(`UPDATE freezer_items SET count = count - ${eaten} WHERE ${eaten} > 0`).bind(
      today,
    ),
    env.DB.prepare(
      `INSERT OR IGNORE INTO freezer_used (freezer_id, date) SELECT freezer_id, date FROM (${unused})`,
    ).bind(today),
    env.DB.prepare(
      `SELECT f.id, f.name, f.count, f.unit, f.for_whom,
         (SELECT min(d.date) FROM menu_dishes d WHERE d.freezer_id = f.id AND d.date >= ?1) AS planned,
         (SELECT coalesce(sum(coalesce(d.amount, 1)), 0) FROM menu_dishes d
          WHERE d.freezer_id = f.id AND d.date >= ?1) AS planned_amount
       FROM freezer_items f ORDER BY f.id`,
    ).bind(today),
  ]);
  return (list?.results ?? []).map(toFreezerItem);
}

export async function addFreezerItems(
  env: Env,
  items: FreezerItemBody[],
  by: string,
): Promise<FreezerItem[]> {
  const results = await env.DB.batch<FreezerRow>(
    items.map((item) =>
      env.DB.prepare(
        `INSERT INTO freezer_items (name, count, unit, for_whom, created_by) VALUES (?, ?, ?, ?, ?)
         RETURNING id, name, count, unit, for_whom, NULL AS planned, 0 AS planned_amount`,
      ).bind(item.name, item.count, orNull(item.unit), orNull(item.forWhom), by),
    ),
  );
  return results.flatMap((result) => result.results.map(toFreezerItem));
}

export async function updateFreezerItem(
  env: Env,
  id: number,
  item: FreezerItemBody,
): Promise<void> {
  const { meta } = await env.DB.prepare(
    "UPDATE freezer_items SET name = ?, count = ?, unit = ?, for_whom = ? WHERE id = ?",
  )
    .bind(item.name, item.count, orNull(item.unit), orNull(item.forWhom), id)
    .run();
  if (meta.changes === 0) throw new InputError("Dit staat niet meer in de vriezer.", 404);
}

export async function deleteFreezerItem(env: Env, id: number): Promise<void> {
  const { meta } = await env.DB.prepare("DELETE FROM freezer_items WHERE id = ?").bind(id).run();
  if (meta.changes === 0) throw new InputError("Dit staat niet meer in de vriezer.", 404);
}
