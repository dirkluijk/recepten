import { getPlatformProxy } from "wrangler";
import { fixtureRecipes } from "../fixtures/recipes.ts";
import { insertRecipe } from "../worker/db/recipes.ts";

// Replaces all recipes in the local D1 database with the made-up fixtures.
const { env, dispose } = await getPlatformProxy<Env>();
try {
  await env.DB.exec("DELETE FROM recipes");
  for (const recipe of fixtureRecipes) {
    await insertRecipe(env.DB, recipe);
  }
  console.log(`Seeded ${fixtureRecipes.length} fixture recipes into the local database.`);
} finally {
  await dispose();
}
