import { fixtureRecipes } from "../fixtures/recipes.ts";
import { insertRecipe } from "../worker/db/recipes.ts";

// Prints the made-up fixtures as plain SQL, for `wrangler d1 execute --file` on a remote database.
// It runs insertRecipe against a recorder, so the SQL is exactly what the Worker would write.

type Value = string | number | null;

function literal(value: Value): string {
  if (value === null) return "NULL";
  if (typeof value === "number") return String(value);
  return `'${value.replaceAll("'", "''")}'`;
}

function inline(sql: string, values: Value[]): string {
  let index = 0;
  return sql.replace(/\?/g, () => literal(values[index++] ?? null));
}

const statements: string[] = [];

interface RecordedStatement {
  sql: string;
  values: Value[];
  bind: (...values: Value[]) => RecordedStatement;
}

function record(sql: string, values: Value[] = []): RecordedStatement {
  return { sql, values, bind: (...bound) => record(sql, bound) };
}

const recorder = {
  prepare: (sql: string) => record(sql),
  batch: async (batch: RecordedStatement[]) => {
    for (const statement of batch) {
      if (!statement.sql.trimStart().startsWith("SELECT")) {
        statements.push(`${inline(statement.sql, statement.values).replace(/\s+/g, " ").trim()};`);
      }
    }
    return batch.map(() => ({ results: [{ id: 0 }] }));
  },
} as unknown as D1Database;

for (const recipe of fixtureRecipes) {
  await insertRecipe(recorder, recipe);
}

console.log(["DELETE FROM recipes;", ...statements].join("\n"));
