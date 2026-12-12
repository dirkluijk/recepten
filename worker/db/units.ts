import type { UnitBody } from "../../shared/schema.ts";
import type { Unit } from "../../shared/types.ts";
import { InputError } from "./editing.ts";

interface UnitRow {
  id: number;
  name: string;
  plural: string;
  kind: Unit["kind"];
  position: number;
  usage: number;
}

export async function listUnits(db: D1Database): Promise<Unit[]> {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.name, u.plural, u.kind, u.position, count(i.id) AS usage
       FROM units u LEFT JOIN ingredients i ON i.unit = u.name
       GROUP BY u.id ORDER BY u.position, u.id`,
    )
    .all<UnitRow>();
  return results;
}

async function nameTaken(db: D1Database, name: string, except: number | null = null) {
  const row = await db
    .prepare("SELECT id FROM units WHERE name = ? AND id IS NOT ?")
    .bind(name, except)
    .first();
  return row !== null;
}

export async function createUnit(db: D1Database, body: UnitBody): Promise<number> {
  if (await nameTaken(db, body.name)) {
    throw new InputError(`De eenheid ${body.name} bestaat al.`, 409);
  }
  const row = await db
    .prepare(
      `INSERT INTO units (name, plural, kind, position)
       VALUES (?, ?, ?, (SELECT coalesce(max(position), 0) + 1 FROM units))
       RETURNING id`,
    )
    .bind(body.name, body.plural, body.kind)
    .first<{ id: number }>();
  return row?.id ?? 0;
}

/** A new name also goes into every ingredient that uses the unit, in the same batch. */
export async function updateUnit(db: D1Database, id: number, body: UnitBody) {
  const existing = await db
    .prepare("SELECT name FROM units WHERE id = ?")
    .bind(id)
    .first<{ name: string }>();
  if (!existing) {
    throw new InputError("Deze eenheid bestaat niet (meer).", 404);
  }
  if (await nameTaken(db, body.name, id)) {
    throw new InputError(`De eenheid ${body.name} bestaat al.`, 409);
  }
  await db.batch([
    db
      .prepare("UPDATE units SET name = ?, plural = ?, kind = ? WHERE id = ?")
      .bind(body.name, body.plural, body.kind, id),
    db.prepare("UPDATE ingredients SET unit = ? WHERE unit = ?").bind(body.name, existing.name),
  ]);
}

export async function reorderUnits(db: D1Database, ids: number[]) {
  const { results } = await db.prepare("SELECT id FROM units").all<{ id: number }>();
  const known = new Set(results.map((row) => row.id));
  if (
    ids.length !== known.size ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !known.has(id))
  ) {
    throw new InputError("De volgorde moet elke eenheid één keer bevatten.");
  }
  await db.batch(
    ids.map((id, index) =>
      db.prepare("UPDATE units SET position = ? WHERE id = ?").bind(index + 1, id),
    ),
  );
}

/** Only an unused unit can go, so no ingredient ever points at a missing unit. */
export async function deleteUnit(db: D1Database, id: number) {
  const unit = await db
    .prepare(
      `SELECT u.name, count(DISTINCT g.recipe_id) AS recipes
       FROM units u
       LEFT JOIN ingredients i ON i.unit = u.name
       LEFT JOIN ingredient_groups g ON g.id = i.group_id
       WHERE u.id = ? GROUP BY u.id`,
    )
    .bind(id)
    .first<{ name: string; recipes: number }>();
  if (!unit) {
    throw new InputError("Deze eenheid bestaat niet (meer).", 404);
  }
  if (unit.recipes > 0) {
    throw new InputError(
      `De eenheid ${unit.name} staat nog in ${unit.recipes === 1 ? "1 recept" : `${unit.recipes} recepten`}.`,
      409,
    );
  }
  // Checked again in the statement, in case a recipe started using it in between.
  await db
    .prepare(
      "DELETE FROM units WHERE id = ? AND NOT EXISTS (SELECT 1 FROM ingredients WHERE unit = units.name)",
    )
    .bind(id)
    .run();
}

/** Throws for an ingredient unit that is not in the list. */
export async function checkUnits(db: D1Database, used: (string | null)[]) {
  const wanted = [...new Set(used.filter((unit): unit is string => unit !== null))];
  if (wanted.length === 0) return;
  const { results } = await db.prepare("SELECT name FROM units").all<{ name: string }>();
  const known = new Set(results.map((row) => row.name));
  const unknown = wanted.filter((unit) => !known.has(unit));
  if (unknown.length > 0) {
    throw new InputError(`Onbekende eenheid: ${unknown.join(", ")}. Voeg die toe in Beheer.`);
  }
}
