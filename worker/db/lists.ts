import type { ChapterMoment, FreezerItemBody, MenuIdeaBody } from "../../shared/schema.ts";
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
  recipe_slug: string | null;
  recipe_title: string | null;
  chapter: string | null;
  moment: ChapterMoment | null;
  photo_key: string | null;
}

const toIdea = (row: IdeaRow): MenuIdea => ({
  id: row.id,
  kind: row.kind,
  text: row.recipe_title ?? row.text,
  url: row.url,
  planned: row.planned,
  pinned: row.pinned === 1,
  recipe:
    row.recipe_slug && row.recipe_title
      ? {
          slug: row.recipe_slug,
          title: row.recipe_title,
          chapter: row.chapter ?? "",
          moment: row.moment ?? "maaltijd",
          photoKey: row.photo_key,
        }
      : null,
});

// An idea with the recipe it links to, if any. ?1 is today: the first planned day from then on.
const ideaSelect = `SELECT i.id, i.kind, i.text, i.url,
       (SELECT min(d.date) FROM menu_dishes d WHERE d.idea_id = i.id AND d.date >= ?1) AS planned,
       i.pinned_at IS NOT NULL AS pinned,
       r.slug AS recipe_slug, r.title AS recipe_title, c.name AS chapter, c.moment,
       r.photo_key
     FROM menu_ideas i
     LEFT JOIN recipes r ON r.id = i.recipe_id
     LEFT JOIN chapters c ON c.id = r.chapter_id`;

// Still on the list: an easy dish always, an idea until a day before today had it on the menu.
const open = `(i.kind = 'easy'
       OR NOT EXISTS (SELECT 1 FROM menu_dishes d WHERE d.idea_id = i.id AND d.date < ?1))`;

interface FreezerRow {
  id: number;
  name: string;
  count: number | null;
  unit: string | null;
  for_whom: string | null;
  planned: string | null;
  planned_amount: number;
  recipe_slug: string | null;
  recipe_title: string | null;
  source_date: string | null;
}

const toFreezerItem = (row: FreezerRow): FreezerItem => ({
  id: row.id,
  name: row.name,
  count: row.count,
  unit: row.unit,
  forWhom: row.for_whom,
  planned: row.planned,
  plannedAmount: row.planned_amount,
  recipe:
    row.recipe_slug && row.recipe_title ? { slug: row.recipe_slug, title: row.recipe_title } : null,
  fromDate: row.source_date,
});

const orNull = (value: string | null) => value || null;

/** Ideas and easy dishes; an idea that was on the menu before today has been eaten and is left out. */
export async function listIdeas(env: Env, today: string): Promise<MenuIdea[]> {
  // A recipe idea whose recipe was deleted waits out of sight until an import brings it back.
  const { results } = await env.DB.prepare(
    `${ideaSelect}
     WHERE ${open} AND (i.recipe_slug IS NULL OR i.recipe_id IS NOT NULL)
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
        `INSERT INTO menu_ideas (kind, text, url, created_by) VALUES (?, ?, ?, ?)
         RETURNING id, kind, text, url, NULL AS planned, 0 AS pinned, NULL AS recipe_slug,
           NULL AS recipe_title, NULL AS chapter, NULL AS moment, NULL AS photo_key`,
      ).bind(kind, item.text, orNull(item.url), by),
    ),
  );
  return results.flatMap((result) => result.results.map(toIdea));
}

async function recipeIdOf(env: Env, slug: string): Promise<number> {
  const recipe = await env.DB.prepare("SELECT id FROM recipes WHERE slug = ?")
    .bind(slug)
    .first<{ id: number }>();
  if (!recipe) throw new InputError("Dit recept bestaat niet (meer).", 404);
  return recipe.id;
}

/** The recipe's idea that is still on the list, if any. */
export async function openRecipeIdea(
  env: Env,
  recipeId: number,
  today: string,
): Promise<MenuIdea | null> {
  const row = await env.DB.prepare(`${ideaSelect} WHERE i.recipe_id = ?2 AND ${open} LIMIT 1`)
    .bind(today, recipeId)
    .first<IdeaRow>();
  return row ? toIdea(row) : null;
}

/**
 * Puts a recipe on Ideetjes for later. A recipe that is on the list already is not added again;
 * the insert checks that itself, so two taps at once still make one idea.
 */
export async function addRecipeIdea(
  env: Env,
  slug: string,
  today: string,
  by: string,
): Promise<{ idea: MenuIdea; created: boolean }> {
  const recipeId = await recipeIdOf(env, slug);
  const { meta } = await env.DB.prepare(
    `INSERT INTO menu_ideas (kind, text, recipe_id, recipe_slug, created_by)
     SELECT 'idea', r.title, r.id, r.slug, ?3 FROM recipes r
     WHERE r.id = ?2
       AND NOT EXISTS (SELECT 1 FROM menu_ideas i WHERE i.recipe_id = r.id AND ${open})`,
  )
    .bind(today, recipeId, by)
    .run();
  const idea = await openRecipeIdea(env, recipeId, today);
  if (!idea) throw new InputError("Dit recept bestaat niet (meer).", 404);
  return { idea, created: meta.changes > 0 };
}

/** Takes a recipe off Ideetjes again; a dish already planned from it stays on its day. */
export async function removeRecipeIdea(env: Env, slug: string, today: string): Promise<number> {
  const recipeId = await recipeIdOf(env, slug);
  const { meta } = await env.DB.prepare(
    `DELETE FROM menu_ideas AS i WHERE i.recipe_id = ?2 AND ${open}`,
  )
    .bind(today, recipeId)
    .run();
  return meta.changes;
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
      `SELECT f.id, f.name, f.count, f.unit, f.for_whom, f.source_date,
         r.slug AS recipe_slug, r.title AS recipe_title,
         (SELECT min(d.date) FROM menu_dishes d WHERE d.freezer_id = f.id AND d.date >= ?1) AS planned,
         (SELECT coalesce(sum(coalesce(d.amount, 1)), 0) FROM menu_dishes d
          WHERE d.freezer_id = f.id AND d.date >= ?1) AS planned_amount
       FROM freezer_items f LEFT JOIN recipes r ON r.id = f.recipe_id ORDER BY f.id`,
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
         RETURNING id, name, count, unit, for_whom, NULL AS planned, 0 AS planned_amount,
           NULL AS recipe_slug, NULL AS recipe_title, NULL AS source_date`,
      ).bind(item.name, item.count, orNull(item.unit), orNull(item.forWhom), by),
    ),
  );
  return results.flatMap((result) => result.results.map(toFreezerItem));
}

/**
 * A leftover of a recipe dish planned on a day, into the freezer (TASK-121): the recipe's title,
 * its portions, linked to the recipe and the day. Today is its date, as for any new item.
 */
export async function addLeftover(
  env: Env,
  body: { date: string; recipe: string; count: number },
  by: string,
): Promise<FreezerItem> {
  const planned = await env.DB.prepare(
    `SELECT r.id, r.slug, r.title FROM menu_dishes d JOIN recipes r ON r.id = d.recipe_id
     WHERE d.date = ? AND r.slug = ? LIMIT 1`,
  )
    .bind(body.date, body.recipe)
    .first<{ id: number; slug: string; title: string }>();
  if (!planned) throw new InputError("Dit gerecht staat niet op die dag.");
  const row = await env.DB.prepare(
    `INSERT INTO freezer_items (name, count, unit, created_by, recipe_id, recipe_slug, source_date)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     RETURNING id, name, count, unit, for_whom, NULL AS planned, 0 AS planned_amount,
       ? AS recipe_slug, ? AS recipe_title, source_date`,
  )
    .bind(
      planned.title,
      body.count,
      body.count === 1 ? "portie" : "porties",
      by,
      planned.id,
      planned.slug,
      body.date,
      planned.slug,
      planned.title,
    )
    .first<FreezerRow>();
  if (!row) throw new Error("Insert returned no row");
  return toFreezerItem(row);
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
