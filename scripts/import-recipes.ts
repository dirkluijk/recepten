import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import { importStatements, parseRecipeInputs } from "../worker/db/import.ts";

// Loads an import file (a JSON array of RecipeInput, see docs/data-model.md) into D1. The real
// recipes stay outside this public repo: pass the path of the file.
//
//   npm run db:import -- <recipes.json>               local database
//   npm run db:import:remote -- <recipes.json>        remote database (see the README warning first)
//
// Recipes with the same slug and the made-up fixtures are replaced; recipes made in the app keep
// their place. Running it again gives the same result. The SQL goes to a temporary file that is
// removed afterwards, so no recipe data lands in the repo folder.

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    remote: { type: "boolean", default: false },
    state: { type: "string" },
  },
});

const file = positionals[0];
if (!file) {
  console.error("Usage: npm run db:import -- <recipes.json> [--remote] [--state <dir>]");
  process.exit(1);
}

const recipes = parseRecipeInputs(JSON.parse(readFileSync(file, "utf8")));
const statements = await importStatements(recipes, {
  replace: fixtureRecipes.map((recipe) => recipe.slug),
});

const dir = mkdtempSync(path.join(tmpdir(), "recepten-import-"));
const sqlFile = path.join(dir, "import.sql");
try {
  writeFileSync(sqlFile, `${statements.map((s) => `${s};`).join("\n")}\n`);
  const target = values.remote
    ? ["--remote"]
    : ["--local", ...(values.state ? ["--persist-to", values.state] : [])];
  execFileSync("npx", ["wrangler", "d1", "execute", "DB", ...target, "--file", sqlFile, "--yes"], {
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...process.env, WRANGLER_HIDE_BANNER: "true" },
  });
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log(
  `Imported ${recipes.length} recipes into the ${values.remote ? "remote" : "local"} database.`,
);
