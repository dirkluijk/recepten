import type { Recipe, RecipeInput } from "../../shared/types.ts";
import { getRecipe } from "./recipes.ts";

// The history of a recipe: a full snapshot per save. Only reached through /api/edit, which needs an
// editor session; nothing here is part of the public recipe responses.

export type VersionKind = "baseline" | "create" | "edit" | "restore";

/** What a version keeps: the recipe as the editor saved it, the photo only as its key. */
export function toSnapshot({
  id: _,
  updatedAt: __,
  photoSource: ___,
  ...recipe
}: Recipe): RecipeInput {
  return recipe;
}

export function insertVersion(
  db: D1Database,
  recipeId: number,
  kind: VersionKind,
  snapshot: RecipeInput,
  by: string | null,
): D1PreparedStatement {
  return db
    .prepare(
      "INSERT INTO recipe_versions (recipe_id, kind, snapshot, created_by) VALUES (?, ?, ?, ?)",
    )
    .bind(recipeId, kind, JSON.stringify(snapshot), by);
}

/**
 * The state before the first edit of a recipe that has no history yet (one that was imported or
 * existed before the history did), or null when the recipe already has versions.
 */
export async function baselineFor(db: D1Database, recipeId: number, slug: string) {
  const known = await db
    .prepare("SELECT 1 AS found FROM recipe_versions WHERE recipe_id = ? LIMIT 1")
    .bind(recipeId)
    .first();
  if (known) return null;
  const recipe = await getRecipe(db, slug);
  return recipe ? insertVersion(db, recipeId, "baseline", toSnapshot(recipe), null) : null;
}

/** Saves the recipe as it is now as a version. */
export async function saveVersion(db: D1Database, slug: string, kind: VersionKind, by: string) {
  const recipe = await getRecipe(db, slug);
  if (recipe) await insertVersion(db, recipe.id, kind, toSnapshot(recipe), by).run();
}
