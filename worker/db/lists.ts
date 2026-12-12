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
}

interface FreezerRow {
  id: number;
  name: string;
  count: number | null;
  unit: string | null;
  for_whom: string | null;
}

const toFreezerItem = (row: FreezerRow): FreezerItem => ({
  id: row.id,
  name: row.name,
  count: row.count,
  unit: row.unit,
  forWhom: row.for_whom,
});

const orNull = (value: string | null) => value || null;

export async function listIdeas(env: Env): Promise<MenuIdea[]> {
  const { results } = await env.DB.prepare(
    "SELECT id, kind, text, url FROM menu_ideas ORDER BY id",
  ).all<IdeaRow>();
  return results;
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
        "INSERT INTO menu_ideas (kind, text, url, created_by) VALUES (?, ?, ?, ?) RETURNING id, kind, text, url",
      ).bind(kind, item.text, orNull(item.url), by),
    ),
  );
  return results.flatMap((result) => result.results);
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

export async function listFreezer(env: Env): Promise<FreezerItem[]> {
  const { results } = await env.DB.prepare(
    "SELECT id, name, count, unit, for_whom FROM freezer_items ORDER BY id",
  ).all<FreezerRow>();
  return results.map(toFreezerItem);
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
         RETURNING id, name, count, unit, for_whom`,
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
