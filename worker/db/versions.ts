import { type RecipeBody, recipeBody } from "../../shared/schema.ts";
import type { Recipe, RecipeInput, RecipeVersion } from "../../shared/types.ts";
import { InputError, updateRecipe } from "./editing.ts";
import { household } from "./menu.ts";
import { getRecipe, listRecipes } from "./recipes.ts";

// The history of a recipe: a full snapshot per save. Only reached through /api/edit, which needs an
// editor session; nothing here is part of the public recipe responses.

export type VersionKind = "baseline" | "create" | "edit" | "restore";

/** What a version keeps: the recipe as it was saved, the photo only as its key. */
export function toSnapshot({
  id: _,
  updatedAt: __,
  photoSource: ___,
  position: ____,
  ...recipe
}: Recipe): RecipeInput {
  return recipe;
}

/**
 * The snapshot of a save, built from what the editor sent, in the shape getRecipe returns (labels in
 * label order). The number and the photo key come from the recipe row in the same batch.
 */
export async function snapshotOfBody(
  db: D1Database,
  slug: string,
  body: RecipeBody,
): Promise<RecipeInput> {
  const { results } = await db
    .prepare("SELECT slug, position FROM labels")
    .all<{ slug: string; position: number }>();
  const position = new Map(results.map((label) => [label.slug, label.position]));
  return {
    slug,
    title: body.title,
    chapter: body.chapter,
    number: null,
    countryCode: body.countryCode,
    sourceUrl: body.sourceUrl ?? null,
    servings: body.servings,
    labels: [...body.labels].sort(
      (a, b) => (position.get(a.slug) ?? 0) - (position.get(b.slug) ?? 0),
    ),
    ingredientGroups: body.ingredientGroups,
    steps: body.steps,
    stepLinks: body.stepLinks,
    note: body.note,
    photoKey: null,
  };
}

/**
 * Saves a snapshot as a version of the recipe with this slug, as a statement for the batch of the
 * save itself, after the recipe row is written: so a save never lands without its version.
 */
export function versionStatement(
  db: D1Database,
  slug: string,
  kind: VersionKind,
  snapshot: RecipeInput,
  by: string | null,
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO recipe_versions (recipe_id, slug, kind, snapshot, created_by)
       SELECT id, slug, ?, json_set(?, '$.number', number, '$.photoKey', photo_key), ?
       FROM recipes WHERE slug = ?`,
    )
    .bind(kind, JSON.stringify(snapshot), by, slug);
}

/**
 * The state before the first edit of a recipe that has no history yet (one that was imported or
 * existed before the history did), as a statement for the batch of that edit; null when the recipe
 * already has versions.
 */
export async function baselineFor(db: D1Database, recipeId: number, slug: string) {
  const known = await db
    .prepare("SELECT 1 AS found FROM recipe_versions WHERE recipe_id = ? LIMIT 1")
    .bind(recipeId)
    .first();
  if (known) return null;
  const recipe = await getRecipe(db, slug);
  return recipe ? baselineStatement(db, slug, toSnapshot(recipe)) : null;
}

/** A baseline that only lands when the recipe has no version yet, also when two saves race. */
function baselineStatement(db: D1Database, slug: string, snapshot: RecipeInput) {
  return db
    .prepare(
      `INSERT INTO recipe_versions (recipe_id, slug, kind, snapshot, created_by)
       SELECT id, slug, 'baseline', ?, NULL FROM recipes
       WHERE slug = ? AND NOT EXISTS (SELECT 1 FROM recipe_versions WHERE recipe_id = recipes.id)`,
    )
    .bind(JSON.stringify(snapshot), slug);
}

/**
 * For a change made in Beheer that changes recipes (a unit renamed, a label deleted): per recipe a
 * baseline when it has no history yet (to run before the change), and a version of the result with
 * the reason (to run after it), all in the batch of the change itself. `change` turns a recipe into
 * what the change makes of it.
 */
export async function beheerStatements(
  db: D1Database,
  slugs: string[],
  change: (recipe: RecipeInput) => RecipeInput,
  reason: string,
  editor: string,
): Promise<{ before: D1PreparedStatement[]; after: D1PreparedStatement[] }> {
  const statements = { before: [] as D1PreparedStatement[], after: [] as D1PreparedStatement[] };
  if (slugs.length === 0) return statements;
  // One batch for all recipes, so a label on half the book stays far below D1's query limit.
  const wanted = new Set(slugs);
  const recipes = (await listRecipes(db)).filter((recipe) => wanted.has(recipe.slug));
  for (const recipe of recipes) {
    const slug = recipe.slug;
    const before = toSnapshot(recipe);
    statements.before.push(baselineStatement(db, slug, before));
    statements.after.push(
      db
        .prepare(
          `INSERT INTO recipe_versions (recipe_id, slug, kind, snapshot, created_by, reason)
           SELECT id, slug, 'edit', ?, ?, ? FROM recipes WHERE slug = ?`,
        )
        .bind(JSON.stringify(change(before)), editor, reason, slug),
    );
  }
  return statements;
}

/** The versions of a recipe, newest first, with the editor's name as on the week menu. */
export async function listVersions(env: Env, slug: string): Promise<RecipeVersion[]> {
  const recipe = await env.DB.prepare("SELECT id FROM recipes WHERE slug = ?")
    .bind(slug)
    .first<{ id: number }>();
  if (!recipe) throw new InputError("Dit recept bestaat niet (meer).", 404);
  const { results } = await env.DB.prepare(
    `SELECT id, kind, snapshot, created_at, created_by, reason FROM recipe_versions
     WHERE recipe_id = ? ORDER BY id DESC`,
  )
    .bind(recipe.id)
    .all<{
      id: number;
      kind: VersionKind;
      snapshot: string;
      created_at: string;
      created_by: string | null;
      reason: string | null;
    }>();
  const names = new Map((await household(env)).map((member) => [member.id, member.name]));
  return results.map((row) => ({
    id: row.id,
    kind: row.kind,
    createdAt: row.created_at,
    by: row.created_by ? (names.get(row.created_by.toLowerCase()) ?? row.created_by) : null,
    reason: row.reason,
    recipe: JSON.parse(row.snapshot) as RecipeInput,
  }));
}

/**
 * Puts an older version back: its content is saved like an edit, as a new 'restore' version, so the
 * current state stays in the history. The photo is not part of it: the recipe keeps its photo.
 */
export async function restoreVersion(env: Env, slug: string, id: number, editor: string) {
  const version = await env.DB.prepare(
    `SELECT v.snapshot FROM recipe_versions v JOIN recipes r ON r.id = v.recipe_id
     WHERE v.id = ? AND r.slug = ?`,
  )
    .bind(id, slug)
    .first<{ snapshot: string }>();
  if (!version) throw new InputError("Deze versie bestaat niet (meer).", 404);
  const {
    slug: _,
    number: __,
    photoKey: ___,
    ...content
  } = JSON.parse(version.snapshot) as RecipeInput;
  const parsed = recipeBody.safeParse({ ...content, stepLinks: content.stepLinks ?? [] });
  if (!parsed.success) {
    throw new InputError("Deze versie past niet meer bij het receptenboek en kan niet terug.");
  }
  await updateRecipe(env.DB, slug, parsed.data, editor, "restore");
}
