import { z } from "zod";
import { recipeInput } from "../../shared/schema.ts";
import type { RecipeInput } from "../../shared/types.ts";
import { insertRecipe } from "./recipes.ts";

// Turns an import file (an array of RecipeInput, see docs/data-model.md) into plain SQL that
// `wrangler d1 execute --file` can run locally or remotely. The SQL comes from insertRecipe run
// against a recorder, so it is exactly what the Worker would write.

/** Validates an import file. Throws with the slug (or index) of the first invalid recipe. */
export function parseRecipeInputs(value: unknown): RecipeInput[] {
  if (!Array.isArray(value)) {
    throw new Error("The import file must be a JSON array of recipes.");
  }
  const seen = new Set<string>();
  return value.map((item: unknown, index) => {
    const result = recipeInput.safeParse(item);
    const slug = (item as { slug?: unknown } | null)?.slug;
    const name = typeof slug === "string" ? slug : `#${index}`;
    if (!result.success) {
      throw new Error(`Recipe ${name} is invalid:\n${z.prettifyError(result.error)}`);
    }
    if (seen.has(result.data.slug)) {
      throw new Error(`Duplicate slug ${result.data.slug}`);
    }
    seen.add(result.data.slug);
    return result.data;
  });
}

type Value = string | number | null;

const literal = (value: Value): string => {
  if (value === null) return "NULL";
  if (typeof value === "number") return String(value);
  return `'${value.replaceAll("'", "''")}'`;
};

const inline = (sql: string, values: Value[]): string => {
  let index = 0;
  return sql
    .replace(/\?/g, () => literal(values[index++] ?? null))
    .replace(/\s+/g, " ")
    .trim();
};

interface RecordedStatement {
  sql: string;
  values: Value[];
  bind: (...values: Value[]) => RecordedStatement;
}

const record = (sql: string, values: Value[] = []): RecordedStatement => ({
  sql,
  values,
  bind: (...bound) => record(sql, bound),
});

/**
 * SQL statements that delete the imported slugs plus `replace` (for example the made-up fixtures),
 * then insert the recipes. Running them twice gives the same result; recipes with other slugs stay.
 */
export async function importStatements(
  recipes: RecipeInput[],
  { replace }: { replace: string[] },
): Promise<string[]> {
  const slugs = [...new Set([...replace, ...recipes.map((r) => r.slug)])];
  const statements = slugs.length
    ? [`DELETE FROM recipes WHERE slug IN (${slugs.map(literal).join(", ")})`]
    : [];
  const recorder = {
    prepare: (sql: string) => record(sql),
    batch: async (batch: RecordedStatement[]) => {
      for (const statement of batch) {
        if (!statement.sql.trimStart().startsWith("SELECT")) {
          statements.push(inline(statement.sql, statement.values));
        }
      }
      return batch.map(() => ({ results: [{ id: 0 }] }));
    },
  } as unknown as D1Database;
  for (const recipe of recipes) {
    await insertRecipe(recorder, recipe);
  }
  statements.push(...historyStatements(recipes));
  return statements;
}

/**
 * The history survives an import: versions, comments, ideas and freezer leftovers of a replaced recipe were kept with
 * recipe_id null and their slug, so they are linked to the new row again. A recipe that has a
 * history then gets the imported state as a 'baseline' version, so the next edit does not seem to
 * make the import's changes. Running the same import twice adds that baseline once.
 */
function historyStatements(recipes: RecipeInput[]): string[] {
  if (recipes.length === 0) return [];
  const slugs = recipes.map((recipe) => literal(recipe.slug)).join(", ");
  return [
    `UPDATE recipe_versions SET recipe_id = (SELECT id FROM recipes WHERE recipes.slug = recipe_versions.slug)
     WHERE recipe_id IS NULL AND slug IN (${slugs})`,
    `UPDATE recipe_comments SET recipe_id = (SELECT id FROM recipes WHERE recipes.slug = recipe_comments.slug)
     WHERE recipe_id IS NULL AND slug IN (${slugs})`,
    `UPDATE menu_ideas SET recipe_id = (SELECT id FROM recipes WHERE recipes.slug = menu_ideas.recipe_slug)
     WHERE recipe_id IS NULL AND recipe_slug IN (${slugs})`,
    `UPDATE freezer_items SET recipe_id = (SELECT id FROM recipes WHERE recipes.slug = freezer_items.recipe_slug)
     WHERE recipe_id IS NULL AND recipe_slug IN (${slugs})`,
    ...recipes.map((recipe) => {
      const snapshot = literal(JSON.stringify(recipe));
      return `INSERT INTO recipe_versions (recipe_id, slug, kind, snapshot, created_by)
        SELECT id, slug, 'baseline', ${snapshot}, NULL FROM recipes
        WHERE slug = ${literal(recipe.slug)}
          AND EXISTS (SELECT 1 FROM recipe_versions WHERE recipe_id = recipes.id)
          AND NOT EXISTS (SELECT 1 FROM recipe_versions WHERE recipe_id = recipes.id
            AND id = (SELECT max(id) FROM recipe_versions WHERE recipe_id = recipes.id)
            AND snapshot = ${snapshot})`;
    }),
  ].map((sql) => sql.replace(/\s+/g, " ").trim());
}
