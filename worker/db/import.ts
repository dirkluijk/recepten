import { z } from "zod";
import type { RecipeInput } from "../../shared/types.ts";
import { insertRecipe } from "./recipes.ts";

// Turns an import file (an array of RecipeInput, see docs/data-model.md) into plain SQL that
// `wrangler d1 execute --file` can run locally or remotely. The SQL comes from insertRecipe run
// against a recorder, so it is exactly what the Worker would write.

const amount = z
  .strictObject({ min: z.number().nonnegative(), max: z.number().nullable() })
  .refine((a) => a.max === null || a.max >= a.min, { error: "max is below min" });

const recipeInput = z.strictObject({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().min(1),
  chapter: z.string().min(1),
  number: z.number().int().positive().nullable(),
  countryCode: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .nullable(),
  servings: z
    .strictObject({ min: z.number().int().positive(), max: z.number().int().nullable() })
    .refine((s) => s.max === null || s.max >= s.min, { error: "max is below min" })
    .nullable(),
  labels: z.array(z.strictObject({ slug: z.string().min(1), possible: z.boolean() })),
  ingredientGroups: z
    .array(
      z.strictObject({
        name: z.string().min(1).nullable(),
        ingredients: z.array(
          z.strictObject({
            amount: amount.nullable(),
            unit: z.string().min(1).nullable(),
            name: z.string().min(1),
            note: z.string().min(1).nullable(),
          }),
        ),
      }),
    )
    .min(1),
  steps: z.array(z.string().min(1)),
  note: z.string().min(1).nullable(),
  photoKey: z.string().min(1).nullable(),
}) satisfies z.ZodType<RecipeInput>;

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
  return statements;
}
