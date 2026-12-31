import type { ChapterMode, ChapterMoment } from "../../shared/schema.ts";
import type {
  Chapter,
  Ingredient,
  IngredientGroup,
  Label,
  Recipe,
  RecipeInput,
  StepLink,
} from "../../shared/types.ts";

interface ChapterRow {
  id: number;
  slug: string;
  name: string;
  color: string;
  position: number;
  recipe_count: number;
  mode: ChapterMode;
  moment: ChapterMoment;
}

interface RecipeRow {
  id: number;
  slug: string;
  title: string;
  chapter: string;
  number: number | null;
  position: number;
  country_code: string | null;
  source_url: string | null;
  servings_min: number | null;
  servings_max: number | null;
  note: string | null;
  photo_key: string | null;
  photo_source: string | null;
  updated_at: string;
}

interface RecipeLabelRow {
  recipe_id: number;
  slug: string;
  possible: number;
}

interface GroupRow {
  id: number;
  recipe_id: number;
  name: string | null;
}

interface IngredientRow {
  id: number;
  group_id: number;
  amount_min: number | null;
  amount_max: number | null;
  unit: string | null;
  name: string;
  note: string | null;
  /** The linked recipe's slug, also while that recipe is gone (it links again when it is back). */
  recipe: string | null;
  recipe_mode: "make" | "buy";
}

interface StepRow {
  recipe_id: number;
  text: string;
}

interface LinkRow {
  recipe_id: number;
  step: number;
  ingredient_id: number;
  source: StepLink["source"];
}

const linkQuery = `SELECT s.recipe_id, s.position AS step, si.ingredient_id, si.source
  FROM step_ingredients si JOIN steps s ON s.id = si.step_id`;

export async function listChapters(db: D1Database): Promise<Chapter[]> {
  const { results } = await db
    .prepare(
      `SELECT c.id, c.slug, c.name, c.color, c.position, c.mode, c.moment, count(r.id) AS recipe_count
       FROM chapters c LEFT JOIN recipes r ON r.chapter_id = c.id
       GROUP BY c.id ORDER BY c.position`,
    )
    .all<ChapterRow>();
  return results.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    color: row.color,
    position: row.position,
    recipeCount: row.recipe_count,
    mode: row.mode,
    moment: row.moment,
  }));
}

interface LabelRow {
  id: number;
  slug: string;
  name: string;
  icon: string;
  position: number;
  allows_possible: number;
}

export async function listLabels(db: D1Database): Promise<Label[]> {
  const { results } = await db
    .prepare("SELECT id, slug, name, icon, position, allows_possible FROM labels ORDER BY position")
    .all<LabelRow>();
  return results.map(({ allows_possible, ...label }) => ({
    ...label,
    allowsPossible: allows_possible === 1,
  }));
}

const recipeColumns = `r.id, r.slug, r.title, c.slug AS chapter, r.number, r.position, r.country_code,
  r.source_url, r.servings_min, r.servings_max, r.note, r.photo_key, r.photo_source, r.updated_at`;

export async function listRecipes(db: D1Database): Promise<Recipe[]> {
  const [recipes, labels, groups, ingredients, steps, links] = await db.batch<unknown>([
    db.prepare(
      `SELECT ${recipeColumns} FROM recipes r JOIN chapters c ON c.id = r.chapter_id
       ORDER BY c.position, r.position, r.title`,
    ),
    db.prepare(
      `SELECT rl.recipe_id, l.slug, rl.possible FROM recipe_labels rl
       JOIN labels l ON l.id = rl.label_id ORDER BY l.position`,
    ),
    db.prepare("SELECT id, recipe_id, name FROM ingredient_groups ORDER BY position"),
    db.prepare(
      `SELECT i.id, i.group_id, i.amount_min, i.amount_max, i.unit, i.name, i.note, coalesce(t.slug, i.recipe_slug) AS recipe,
         i.recipe_mode
       FROM ingredients i LEFT JOIN recipes t ON t.id = i.recipe_id ORDER BY i.position`,
    ),
    db.prepare("SELECT recipe_id, text FROM steps ORDER BY position"),
    db.prepare(`${linkQuery} ORDER BY s.position`),
  ]);
  return assemble(
    rows<RecipeRow>(recipes),
    rows<RecipeLabelRow>(labels),
    rows<GroupRow>(groups),
    rows<IngredientRow>(ingredients),
    rows<StepRow>(steps),
    rows<LinkRow>(links),
  );
}

export async function getRecipe(db: D1Database, slug: string): Promise<Recipe | null> {
  const recipe = await db
    .prepare(
      `SELECT ${recipeColumns} FROM recipes r JOIN chapters c ON c.id = r.chapter_id
       WHERE r.slug = ?`,
    )
    .bind(slug)
    .first<RecipeRow>();
  if (!recipe) {
    return null;
  }
  const [labels, groups, ingredients, steps, links] = await db.batch<unknown>([
    db
      .prepare(
        `SELECT rl.recipe_id, l.slug, rl.possible FROM recipe_labels rl
         JOIN labels l ON l.id = rl.label_id WHERE rl.recipe_id = ? ORDER BY l.position`,
      )
      .bind(recipe.id),
    db
      .prepare(
        "SELECT id, recipe_id, name FROM ingredient_groups WHERE recipe_id = ? ORDER BY position",
      )
      .bind(recipe.id),
    db
      .prepare(
        `SELECT i.id, i.group_id, i.amount_min, i.amount_max, i.unit, i.name, i.note, coalesce(t.slug, i.recipe_slug) AS recipe,
         i.recipe_mode
         FROM ingredients i JOIN ingredient_groups g ON g.id = i.group_id
         LEFT JOIN recipes t ON t.id = i.recipe_id
         WHERE g.recipe_id = ? ORDER BY i.position`,
      )
      .bind(recipe.id),
    db
      .prepare("SELECT recipe_id, text FROM steps WHERE recipe_id = ? ORDER BY position")
      .bind(recipe.id),
    db.prepare(`${linkQuery} WHERE s.recipe_id = ? ORDER BY s.position`).bind(recipe.id),
  ]);
  const [assembled] = assemble(
    [recipe],
    rows<RecipeLabelRow>(labels),
    rows<GroupRow>(groups),
    rows<IngredientRow>(ingredients),
    rows<StepRow>(steps),
    rows<LinkRow>(links),
  );
  return assembled ?? null;
}

function rows<T>(result: D1Result<unknown> | undefined): T[] {
  return (result?.results ?? []) as T[];
}

function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) {
      list.push(item);
    } else {
      map.set(k, [item]);
    }
  }
  return map;
}

function assemble(
  recipes: RecipeRow[],
  labels: RecipeLabelRow[],
  groups: GroupRow[],
  ingredients: IngredientRow[],
  steps: StepRow[],
  links: LinkRow[],
): Recipe[] {
  const labelsByRecipe = groupBy(labels, (row) => row.recipe_id);
  const groupsByRecipe = groupBy(groups, (row) => row.recipe_id);
  const ingredientsByGroup = groupBy(ingredients, (row) => row.group_id);
  const stepsByRecipe = groupBy(steps, (row) => row.recipe_id);
  const linksByRecipe = groupBy(links, (row) => row.recipe_id);

  /** Links with the ingredient as its row number across the recipe's groups, in order. */
  const stepLinks = (recipeId: number): StepLink[] => {
    const rowOf = new Map<number, number>();
    for (const group of groupsByRecipe.get(recipeId) ?? []) {
      for (const ingredient of ingredientsByGroup.get(group.id) ?? []) {
        rowOf.set(ingredient.id, rowOf.size);
      }
    }
    return (linksByRecipe.get(recipeId) ?? [])
      .flatMap((link) => {
        const ingredient = rowOf.get(link.ingredient_id);
        return ingredient === undefined
          ? []
          : [{ step: link.step, ingredient, source: link.source }];
      })
      .sort((a, b) => a.step - b.step || a.ingredient - b.ingredient);
  };

  return recipes.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    chapter: row.chapter,
    number: row.number,
    position: row.position,
    countryCode: row.country_code,
    sourceUrl: row.source_url,
    servings: row.servings_min === null ? null : { min: row.servings_min, max: row.servings_max },
    labels: (labelsByRecipe.get(row.id) ?? []).map((label) => ({
      slug: label.slug,
      possible: label.possible === 1,
    })),
    ingredientGroups: (groupsByRecipe.get(row.id) ?? []).map(
      (group): IngredientGroup => ({
        name: group.name,
        ingredients: (ingredientsByGroup.get(group.id) ?? []).map(toIngredient),
      }),
    ),
    steps: (stepsByRecipe.get(row.id) ?? []).map((step) => step.text),
    stepLinks: stepLinks(row.id),
    note: row.note,
    photoKey: row.photo_key,
    photoSource: row.photo_source,
    updatedAt: row.updated_at,
  }));
}

function toIngredient(row: IngredientRow): Ingredient {
  return {
    amount: row.amount_min === null ? null : { min: row.amount_min, max: row.amount_max },
    unit: row.unit,
    name: row.name,
    note: row.note,
    ...(row.recipe ? { recipe: row.recipe } : {}),
    ...(row.recipe && row.recipe_mode === "buy" ? { recipeMode: "buy" as const } : {}),
  };
}

/**
 * Inserts a recipe with its labels, ingredients and steps in one batch, so it lands completely or
 * not at all. Used by the dev seed and tests now, and by the editor and the import later. `extra`
 * statements run in the same batch, after the recipe (the editor's first version).
 */
export async function insertRecipe(
  db: D1Database,
  input: RecipeInput,
  extra: D1PreparedStatement[] = [],
): Promise<number> {
  const recipeId = "(SELECT id FROM recipes WHERE slug = ?)";
  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO recipes (slug, title, chapter_id, number, position, country_code, servings_min, servings_max, note, photo_key, source_url)
         VALUES (?, ?, (SELECT id FROM chapters WHERE slug = ?), ?,
           (SELECT coalesce(max(r.position), 0) + 1 FROM recipes r
            JOIN chapters c ON c.id = r.chapter_id WHERE c.slug = ?),
           ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        input.slug,
        input.title,
        input.chapter,
        input.number,
        input.chapter,
        input.countryCode,
        input.servings?.min ?? null,
        input.servings?.max ?? null,
        input.note,
        input.photoKey,
        input.sourceUrl ?? null,
      ),
  ];
  statements.push(...childStatements(db, input.slug, input));
  // Rows of other recipes that kept this slug while it was gone link to it again.
  statements.push(
    db
      .prepare(
        `UPDATE ingredients SET recipe_id = ${recipeId}
         WHERE recipe_id IS NULL AND recipe_slug = ?
           AND group_id NOT IN (SELECT id FROM ingredient_groups WHERE recipe_id = ${recipeId})`,
      )
      .bind(input.slug, input.slug, input.slug),
  );
  statements.push(...extra);
  statements.push(db.prepare(`SELECT ${recipeId} AS id`).bind(input.slug));

  const results = await db.batch<{ id: number }>(statements);
  const id = results.at(-1)?.results[0]?.id;
  if (id === undefined) {
    throw new Error(`Could not insert recipe ${input.slug}`);
  }
  return id;
}

const recipeIdBySlug = "(SELECT id FROM recipes WHERE slug = ?)";

/** Inserts for the labels, steps and ingredient groups of the recipe with this slug. */
export function childStatements(
  db: D1Database,
  slug: string,
  input: Pick<RecipeInput, "labels" | "steps" | "ingredientGroups" | "stepLinks">,
): D1PreparedStatement[] {
  const recipeId = recipeIdBySlug;
  const statements: D1PreparedStatement[] = [];
  for (const label of input.labels) {
    statements.push(
      db
        .prepare(
          `INSERT INTO recipe_labels (recipe_id, label_id, possible)
           VALUES (${recipeId}, (SELECT id FROM labels WHERE slug = ?), ?)`,
        )
        .bind(slug, label.slug, label.possible ? 1 : 0),
    );
  }
  input.steps.forEach((text, index) => {
    statements.push(
      db
        .prepare(`INSERT INTO steps (recipe_id, position, text) VALUES (${recipeId}, ?, ?)`)
        .bind(slug, index, text),
    );
  });
  input.ingredientGroups.forEach((group, groupIndex) => {
    statements.push(
      db
        .prepare(
          `INSERT INTO ingredient_groups (recipe_id, position, name) VALUES (${recipeId}, ?, ?)`,
        )
        .bind(slug, groupIndex, group.name),
    );
    group.ingredients.forEach((ingredient, index) => {
      statements.push(
        db
          .prepare(
            `INSERT INTO ingredients
               (group_id, position, amount_min, amount_max, unit, name, note, recipe_id, recipe_slug,
                recipe_mode)
             VALUES ((SELECT id FROM ingredient_groups WHERE recipe_id = ${recipeId} AND position = ?),
               ?, ?, ?, ?, ?, ?, (SELECT id FROM recipes WHERE slug = ?), ?, ?)`,
          )
          .bind(
            slug,
            groupIndex,
            index,
            ingredient.amount?.min ?? null,
            ingredient.amount?.max ?? null,
            ingredient.unit,
            ingredient.name,
            ingredient.note,
            // A link to the recipe itself is never stored (a new recipe can get the linked slug).
            ...Array(2).fill(
              ingredient.recipe && ingredient.recipe !== slug ? ingredient.recipe : null,
            ),
            ingredient.recipe && ingredient.recipeMode === "buy" ? "buy" : "make",
          ),
      );
    });
  });
  const links = stepLinkStatement(db, slug, input);
  if (links) statements.push(links);
  return statements;
}

/**
 * Inserts the links of the recipe with this slug, in one statement so a recipe with many of them
 * stays within D1's query limit. Null when there are none.
 */
export function stepLinkStatement(
  db: D1Database,
  slug: string,
  input: Pick<RecipeInput, "ingredientGroups" | "stepLinks">,
): D1PreparedStatement | null {
  const recipeId = recipeIdBySlug;
  const links = stepLinkRows(input);
  if (links.length === 0) return null;
  return db
    .prepare(
      `INSERT INTO step_ingredients (step_id, ingredient_id, source)
           SELECT s.id, i.id, j.value ->> 'source'
           FROM json_each(?) j
           JOIN steps s ON s.recipe_id = ${recipeId} AND s.position = j.value ->> 'step'
           JOIN ingredient_groups g ON g.recipe_id = ${recipeId} AND g.position = j.value ->> 'group'
           JOIN ingredients i ON i.group_id = g.id AND i.position = j.value ->> 'row'`,
    )
    .bind(JSON.stringify(links), slug, slug);
}

/** The links with the ingredient as group and row position, as the tables store it. */
function stepLinkRows(input: Pick<RecipeInput, "ingredientGroups" | "stepLinks">) {
  const positions = input.ingredientGroups.flatMap((group, groupIndex) =>
    group.ingredients.map((_, row) => ({ group: groupIndex, row })),
  );
  return (input.stepLinks ?? []).flatMap((link) => {
    const position = positions[link.ingredient];
    return position ? [{ step: link.step, ...position, source: link.source }] : [];
  });
}
