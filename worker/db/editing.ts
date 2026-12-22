import { type ChapterBody, type LabelBody, ownLink, type RecipeBody } from "../../shared/schema.ts";
import { childStatements, insertRecipe } from "./recipes.ts";
import { checkUnits } from "./units.ts";
import { baselineFor, beheerStatements, snapshotOfBody, versionStatement } from "./versions.ts";

/** A problem with the input that the editor can show next to the form. */
export class InputError extends Error {
  status: 400 | 403 | 404 | 409 | 429 | 502 | 504;

  constructor(message: string, status: 400 | 403 | 404 | 409 | 429 | 502 | 504 = 400) {
    super(message);
    this.status = status;
  }
}

export function slugify(text: string): string {
  const slug = text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/&/g, " en ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return slug || "recept";
}

async function uniqueSlug(db: D1Database, table: "recipes" | "chapters" | "labels", base: string) {
  const { results } = await db
    .prepare(`SELECT slug FROM ${table} WHERE slug = ? OR slug LIKE ?`)
    .bind(base, `${base}-%`)
    .all<{ slug: string }>();
  const taken = new Set(results.map((row) => row.slug));
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix++;
  return `${base}-${suffix}`;
}

/** Checks references the schema cannot: the chapter exists and "mogelijk" is allowed. */
async function checkReferences(db: D1Database, body: RecipeBody) {
  const chapter = await db
    .prepare("SELECT id FROM chapters WHERE slug = ?")
    .bind(body.chapter)
    .first<{ id: number }>();
  if (!chapter) {
    throw new InputError(`Onbekend hoofdstuk: ${body.chapter}`);
  }
  const { results } = await db
    .prepare("SELECT slug, allows_possible FROM labels")
    .all<{ slug: string; allows_possible: number }>();
  const labels = new Map(results.map((row) => [row.slug, row.allows_possible === 1]));
  const seen = new Set<string>();
  for (const label of body.labels) {
    if (!labels.has(label.slug)) {
      throw new InputError(`Onbekend label: ${label.slug}`);
    }
    if (label.possible && !labels.get(label.slug)) {
      throw new InputError(`Het label ${label.slug} kan niet 'mogelijk' zijn.`);
    }
    if (seen.has(label.slug)) {
      throw new InputError(`Het label ${label.slug} staat er twee keer in.`);
    }
    seen.add(label.slug);
  }
  await checkUnits(
    db,
    body.ingredientGroups.flatMap((group) =>
      group.ingredients.map((ingredient) => ingredient.unit),
    ),
  );
  return chapter.id;
}

const nextNumber = "(SELECT coalesce(max(number), 0) + 1 FROM recipes WHERE chapter_id = ?)";
const nextPosition = "(SELECT coalesce(max(position), 0) + 1 FROM recipes WHERE chapter_id = ?)";

export async function createRecipe(
  db: D1Database,
  body: RecipeBody,
  editor: string,
): Promise<string> {
  const chapterId = await checkReferences(db, body);
  const slug = await uniqueSlug(db, "recipes", slugify(body.title));
  const next = await db
    .prepare(`SELECT ${nextNumber} AS number`)
    .bind(chapterId)
    .first<{ number: number }>();
  const snapshot = await snapshotOfBody(db, slug, body);
  await insertRecipe(db, { ...body, slug, number: next?.number ?? 1, photoKey: null }, [
    versionStatement(db, slug, "create", snapshot, editor),
  ]);
  return slug;
}

/**
 * Replaces the recipe's content in one batch, and saves the result as a version. The slug stays, so
 * shared links keep working. A recipe without history first keeps its old state as a baseline.
 */
export async function updateRecipe(
  db: D1Database,
  slug: string,
  sent: RecipeBody,
  editor: string,
  kind: "edit" | "restore" = "edit",
) {
  const chapterId = await checkReferences(db, sent);
  const existing = await db
    .prepare("SELECT id, chapter_id, source_url FROM recipes WHERE slug = ?")
    .bind(slug)
    .first<{ id: number; chapter_id: number; source_url: string | null }>();
  if (!existing) {
    throw new InputError("Dit recept bestaat niet (meer).", 404);
  }
  if (
    sent.ingredientGroups.some((group) =>
      group.ingredients.some((ingredient) => ingredient.recipe === slug),
    )
  ) {
    throw new InputError(ownLink);
  }
  // Without a source link in the body (an older app, an older version) the stored one stays.
  const body = {
    ...sent,
    sourceUrl: sent.sourceUrl === undefined ? existing.source_url : sent.sourceUrl,
  };
  const moved = existing.chapter_id !== chapterId;
  const baseline = await baselineFor(db, existing.id, slug);
  const snapshot = await snapshotOfBody(db, slug, body);
  await db.batch([
    ...(baseline ? [baseline] : []),
    db
      .prepare(
        `UPDATE recipes SET title = ?, chapter_id = ?, number = ${moved ? nextNumber : "number"},
           position = ${moved ? nextPosition : "position"},
           country_code = ?, source_url = ?, servings_min = ?, servings_max = ?, note = ?,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .bind(
        body.title,
        chapterId,
        ...(moved ? [chapterId, chapterId] : []),
        body.countryCode,
        body.sourceUrl,
        body.servings?.min ?? null,
        body.servings?.max ?? null,
        body.note,
        existing.id,
      ),
    db.prepare("DELETE FROM recipe_labels WHERE recipe_id = ?").bind(existing.id),
    db.prepare("DELETE FROM ingredient_groups WHERE recipe_id = ?").bind(existing.id),
    db.prepare("DELETE FROM steps WHERE recipe_id = ?").bind(existing.id),
    ...childStatements(db, slug, body),
    versionStatement(db, slug, kind, snapshot, editor),
  ]);
}

/** Deletes the recipe and returns the key of its photo, if any, for the caller to remove. */
export async function deleteRecipe(db: D1Database, slug: string): Promise<string | null> {
  const deleted = await db
    .prepare("DELETE FROM recipes WHERE slug = ? RETURNING photo_key")
    .bind(slug)
    .first<{ photo_key: string | null }>();
  if (!deleted) {
    throw new InputError("Dit recept bestaat niet (meer).", 404);
  }
  return deleted.photo_key;
}

export async function createChapter(db: D1Database, body: ChapterBody): Promise<string> {
  const slug = await uniqueSlug(db, "chapters", slugify(body.name));
  await db
    .prepare(
      `INSERT INTO chapters (slug, name, color, mode, moment, position)
       VALUES (?, ?, ?, ?, ?, (SELECT coalesce(max(position), 0) + 1 FROM chapters))`,
    )
    .bind(slug, body.name, body.color, body.mode ?? "bereiden", body.moment ?? "maaltijd")
    .run();
  return slug;
}

export async function updateChapter(db: D1Database, slug: string, body: ChapterBody) {
  const result = await db
    .prepare(
      "UPDATE chapters SET name = ?, color = ?, mode = coalesce(?, mode), moment = coalesce(?, moment) WHERE slug = ?",
    )
    .bind(body.name, body.color, body.mode ?? null, body.moment ?? null, slug)
    .run();
  if (result.meta.changes === 0) {
    throw new InputError("Dit hoofdstuk bestaat niet (meer).", 404);
  }
}

/** Only an empty chapter can go, so no recipe ever loses its chapter. */
export async function deleteChapter(db: D1Database, slug: string) {
  const result = await db
    .prepare(
      `DELETE FROM chapters WHERE slug = ?
         AND NOT EXISTS (SELECT 1 FROM recipes WHERE chapter_id = chapters.id)`,
    )
    .bind(slug)
    .run();
  if (result.meta.changes === 0) {
    const exists = await db.prepare("SELECT 1 FROM chapters WHERE slug = ?").bind(slug).first();
    throw exists
      ? new InputError("Er staan nog recepten in dit hoofdstuk.", 409)
      : new InputError("Dit hoofdstuk bestaat niet (meer).", 404);
  }
}

export async function createLabel(db: D1Database, body: LabelBody): Promise<string> {
  const slug = await uniqueSlug(db, "labels", slugify(body.name));
  await db
    .prepare(
      `INSERT INTO labels (slug, name, icon, allows_possible, position)
       VALUES (?, ?, ?, ?, (SELECT coalesce(max(position), 0) + 1 FROM labels))`,
    )
    .bind(slug, body.name, body.icon, body.allowsPossible ? 1 : 0)
    .run();
  return slug;
}

export async function updateLabel(db: D1Database, slug: string, body: LabelBody) {
  // Turning "mogelijk" off would silently change "vegan mogelijk" into "vegan".
  const result = await db
    .prepare(
      `UPDATE labels SET name = ?, icon = ?, allows_possible = ?
       WHERE slug = ?
         AND (? = 1 OR NOT EXISTS (
           SELECT 1 FROM recipe_labels WHERE label_id = labels.id AND possible = 1
         ))`,
    )
    .bind(body.name, body.icon, body.allowsPossible ? 1 : 0, slug, body.allowsPossible ? 1 : 0)
    .run();
  if (result.meta.changes === 0) {
    const exists = await db.prepare("SELECT 1 FROM labels WHERE slug = ?").bind(slug).first();
    throw exists
      ? new InputError("Er zijn nog recepten met dit label als 'mogelijk'.", 409)
      : new InputError("Dit label bestaat niet (meer).", 404);
  }
}

/** Deleting a label takes it off its recipes; each of them gets a version with the reason. */
export async function deleteLabel(db: D1Database, slug: string, editor: string) {
  const label = await db
    .prepare("SELECT name FROM labels WHERE slug = ?")
    .bind(slug)
    .first<{ name: string }>();
  if (!label) {
    throw new InputError("Dit label bestaat niet (meer).", 404);
  }
  const { results } = await db
    .prepare(
      `SELECT r.slug FROM recipes r JOIN recipe_labels rl ON rl.recipe_id = r.id
       JOIN labels l ON l.id = rl.label_id WHERE l.slug = ? ORDER BY r.slug`,
    )
    .bind(slug)
    .all<{ slug: string }>();
  const versions = await beheerStatements(
    db,
    results.map((row) => row.slug),
    (recipe) => ({ ...recipe, labels: recipe.labels.filter((other) => other.slug !== slug) }),
    `Via Beheer: label ${label.name} verwijderd`,
    editor,
  );
  await db.batch([
    ...versions.before,
    db.prepare("DELETE FROM labels WHERE slug = ?").bind(slug),
    ...versions.after,
  ]);
}

/**
 * Sets the order of one chapter's recipes: the ids must be exactly the chapter's recipes, each
 * once. All positions change in one batch.
 */
export async function orderChapter(db: D1Database, slug: string, ids: number[]) {
  const chapter = await db
    .prepare("SELECT id FROM chapters WHERE slug = ?")
    .bind(slug)
    .first<{ id: number }>();
  if (!chapter) throw new InputError("Dit hoofdstuk bestaat niet (meer).", 404);
  const { results } = await db
    .prepare("SELECT id FROM recipes WHERE chapter_id = ?")
    .bind(chapter.id)
    .all<{ id: number }>();
  const current = new Set(results.map((row) => row.id));
  if (
    ids.length !== current.size ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !current.has(id))
  ) {
    throw new InputError(
      "De volgorde past niet meer bij de recepten in dit hoofdstuk. Herlaad de pagina.",
    );
  }
  if (ids.length === 0) return;
  await db.batch(
    ids.map((id, index) =>
      db
        .prepare("UPDATE recipes SET position = ? WHERE id = ? AND chapter_id = ?")
        .bind(index + 1, id, chapter.id),
    ),
  );
}
