import { eaters, effectiveServings } from "../../shared/plan.ts";
import type { FixedGroceryBody, ShoppingCategory, ShoppingMarkBody } from "../../shared/schema.ts";
import { pantryKey, shoppingName } from "../../shared/shopping.ts";
import type {
  CartState,
  FixedGrocery,
  Ingredient,
  PicnicChoice,
  Recipe,
  ShoppingLine,
  ShoppingLink,
  ShoppingList,
  ShoppingSource,
  StockName,
} from "../../shared/types.ts";
import { parseIsoWeek, weekDates } from "../../shared/week.ts";
import { servingsFactor } from "../../src/lib/amount.ts";
import { listChoices } from "../picnic/products.ts";
import { InputError } from "./editing.ts";
import { household } from "./menu.ts";
import { getRecipe } from "./recipes.ts";

// The shopping list of a week (TASK-72). Only reached through /api/menu, which requires an editor
// session. The list follows from the week menu; stored are the pantry flags, the fixed groceries
// and per week what editors did with a line.

function checkWeek(week: string) {
  if (!parseIsoWeek(week)) {
    throw new InputError(`Onbekende week: ${week}`);
  }
}

interface Sum {
  line: ShoppingLine;
  min: number;
  max: number;
  ranged: boolean;
  measured: boolean;
}

/** The ingredients of the recipes planned in the week, summed per name and unit. */
async function recipeLines(env: Env, week: string): Promise<ShoppingLine[]> {
  const dates = weekDates(week);
  // Freezer dishes are already made, and free text has no ingredients.
  const [dishes, modes] = await env.DB.batch<unknown>([
    env.DB.prepare(
      `SELECT r.slug, d.servings, m.away, m.guests FROM menu_dishes d
       JOIN recipes r ON r.id = d.recipe_id LEFT JOIN menu_days m ON m.date = d.date
       WHERE d.date BETWEEN ? AND ? AND (d.source IS NULL OR d.source <> 'freezer')
       ORDER BY d.date, d.position`,
    ).bind(dates[0] ?? "", dates[6] ?? ""),
    env.DB.prepare(
      "SELECT key, mode FROM shopping_marks WHERE week = ? AND key LIKE 'r:%' AND mode IS NOT NULL",
    ).bind(week),
  ]);
  const results = (dishes?.results ?? []) as {
    slug: string;
    servings: number | null;
    away: string | null;
    guests: number | null;
  }[];
  const members = await household(env);
  const weekMode = new Map(
    ((modes?.results ?? []) as { key: string; mode: "make" | "buy" }[]).map((row) => [
      row.key,
      row.mode,
    ]),
  );
  const recipes = new Map<string, Recipe | null>();
  const load = async (slug: string) => {
    if (!recipes.has(slug)) recipes.set(slug, await getRecipe(env.DB, slug));
    return recipes.get(slug) ?? null;
  };
  const planned = new Set<string>();
  for (const { slug } of results) if (await load(slug)) planned.add(slug);

  const sums = new Map<string, Sum>();
  const add = (
    ingredient: Ingredient,
    source: ShoppingSource,
    links: ShoppingLink[],
    factor: number,
  ) => {
    const name = ingredient.name.trim();
    const unit = ingredient.unit?.trim() || null;
    const key = `n:${shoppingName(name)}|${unit ? shoppingName(unit) : ""}`;
    const sum = sums.get(key) ?? {
      line: {
        key,
        name,
        amount: null,
        unit,
        recipes: [],
        links: [],
        needs: [],
        weekCount: null,
        fixedCount: null,
        fixed: false,
        pantry: false,
        never: false,
        removed: false,
        category: "other",
        product: null,
        inCart: false,
        cart: null,
      },
      min: 0,
      max: 0,
      ranged: false,
      measured: false,
    };
    if (ingredient.amount) {
      sum.measured = true;
      sum.min += ingredient.amount.min * factor;
      sum.max += (ingredient.amount.max ?? ingredient.amount.min) * factor;
      sum.ranged ||= ingredient.amount.max !== null;
    }
    const same = (known: ShoppingSource) =>
      known.slug === source.slug && known.via?.slug === source.via?.slug;
    if (!sum.line.recipes.some(same)) sum.line.recipes.push(source);
    for (const link of links) {
      if (!sum.line.links.some((known) => known.key === link.key)) sum.line.links.push(link);
    }
    sums.set(key, sum);
  };

  for (const { slug, servings: own, away, guests } of results) {
    const recipe = recipes.get(slug);
    if (!recipe) continue;
    // TASK-119: without its own number, the day's eaters when they are more than the recipe's.
    const servings = effectiveServings(
      recipe.servings,
      own,
      eaters({ away: JSON.parse(away ?? "[]") as string[], guests: guests ?? 0 }, members),
    );
    // TASK-114: the dish for its own number of eaters; a range in the recipe counts from its
    // middle, as on the cook page. A recipe without servings is not scaled.
    const factor = servingsFactor(recipe.servings, servings);
    const source: ShoppingSource = {
      slug: recipe.slug,
      title: recipe.title,
      // Only when it changes the amounts: not for the recipe's own number, or a recipe without.
      ...(servings === null || factor === 1 ? {} : { servings }),
    };
    // Per linked recipe of this dish one link and one switch for the week, however many rows
    // link to it: made (once) when any of those rows makes it, unless the week says otherwise.
    const linked = new Map<
      string,
      { target: Recipe; rows: Ingredient[]; standard: "make" | "buy" }
    >();
    for (const ingredient of recipe.ingredientGroups.flatMap((group) => group.ingredients)) {
      const target = ingredient.recipe ? await load(ingredient.recipe) : null;
      if (!target) {
        add(ingredient, source, [], factor);
        continue;
      }
      const entry = linked.get(target.slug) ?? { target, rows: [], standard: "buy" };
      entry.rows.push(ingredient);
      if (ingredient.recipeMode !== "buy") entry.standard = "make";
      linked.set(target.slug, entry);
    }
    const made: { target: Recipe; links: ShoppingLink[] }[] = [];
    for (const { target, rows, standard } of linked.values()) {
      const key = `r:${recipe.slug}:${target.slug}`;
      const link: ShoppingLink = {
        key,
        dish: { slug: recipe.slug, title: recipe.title },
        recipe: { slug: target.slug, title: target.title },
        mode: weekMode.get(key) ?? standard,
        standard,
      };
      if (link.mode === "buy") {
        for (const row of rows) add(row, source, [link], factor);
      } else {
        made.push({ target, links: [link] });
      }
    }
    for (const { target, links } of made) {
      // Made: its own dish this week already brings the ingredients, so not twice.
      if (planned.has(target.slug)) continue;
      // One batch of the linked recipe, scaled along with the dish; its own links stay rows (no
      // deeper expansion).
      const via = { ...source, via: { slug: target.slug, title: target.title } };
      for (const part of target.ingredientGroups.flatMap((group) => group.ingredients)) {
        add(part, via, links, factor);
      }
    }
  }
  const round = (value: number) => Math.round(value * 1000) / 1000;
  return [...sums.values()]
    .map(({ line, min, max, ranged, measured }) => ({
      ...line,
      amount: measured ? { min: round(min), max: ranged ? round(max) : null } : null,
    }))
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, "nl", { sensitivity: "base" }) ||
        (a.unit ?? "").localeCompare(b.unit ?? "", "nl"),
    );
}

/**
 * The Picnic cart state per line and product for the week. An add that ran two minutes without an
 * outcome is as uncertain as one that got no answer.
 */
export async function cartStates(
  env: Env,
  week: string,
): Promise<Map<string, Map<string, Exclude<CartState, null>>>> {
  const { results } = await env.DB.prepare(
    `SELECT line_key, product_id,
       CASE WHEN state = 'adding' AND added_at < ? THEN 'uncertain'
            WHEN state IN ('unknown', 'removing') THEN 'uncertain' ELSE state END AS cart
     FROM picnic_cart WHERE week = ? AND state NOT IN ('removed', 'ordered', 'gone')`,
  )
    .bind(new Date(Date.now() - 2 * 60_000).toISOString(), week)
    .all<{ line_key: string; product_id: string; cart: Exclude<CartState, null> }>();
  const states = new Map<string, Map<string, Exclude<CartState, null>>>();
  for (const row of results) {
    const line = states.get(row.line_key) ?? new Map();
    line.set(row.product_id, row.cart);
    states.set(row.line_key, line);
  }
  return states;
}

export async function getShoppingList(env: Env, week: string): Promise<ShoppingList> {
  checkWeek(week);
  const [pantry, marks, fixed, categories] = await env.DB.batch<unknown>([
    env.DB.prepare("SELECT key, state FROM shopping_pantry"),
    env.DB.prepare("SELECT key, removed, added, count FROM shopping_marks WHERE week = ?").bind(
      week,
    ),
    env.DB.prepare("SELECT id, name, count, unit FROM shopping_fixed ORDER BY id"),
    env.DB.prepare("SELECT key, category FROM shopping_categories"),
  ]);
  // The chosen Picnic products are household data in D1: no call to Picnic here.
  const products = await listChoices(env);
  const carts = await cartStates(env, week);
  /** The line's cart state over its products: in the cart only when all chosen ones are. */
  const cartOf = (key: string, choice: PicnicChoice | null): CartState => {
    const states = carts.get(key);
    if (!states) return null;
    const wanted = choice
      ? choice.products.map((product) => states.get(product.id) ?? null)
      : [...states.values()];
    if (wanted.includes("uncertain")) return "uncertain";
    if (wanted.includes("adding")) return "adding";
    return wanted.length > 0 && wanted.every((state) => state === "added") ? "added" : null;
  };
  const categoryOf = new Map(
    ((categories?.results ?? []) as { key: string; category: ShoppingCategory }[]).map((row) => [
      row.key,
      row.category,
    ]),
  );
  const flags = (pantry?.results ?? []) as { key: string; state: "pantry" | "never" }[];
  const pantryKeys = new Set(flags.filter((row) => row.state === "pantry").map((row) => row.key));
  const neverKeys = new Set(flags.filter((row) => row.state === "never").map((row) => row.key));
  const markOf = new Map(
    (
      (marks?.results ?? []) as {
        key: string;
        removed: number;
        added: number;
        count: number | null;
      }[]
    ).map((row) => [row.key, row]),
  );
  const withMarks = (line: ShoppingLine): ShoppingLine => {
    const mark = markOf.get(line.key);
    return {
      ...line,
      removed: mark?.removed === 1,
      category: categoryOf.get(pantryKey(line.name)) ?? "other",
      product: products[pantryKey(line.name)] ?? null,
      inCart: cartOf(line.key, products[pantryKey(line.name)] ?? null) === "added",
      cart: cartOf(line.key, products[pantryKey(line.name)] ?? null),
      // Only said when true, so lines without a Picnic product look as before.
      ...((products[pantryKey(line.name)]?.products ?? []).some((product) => product.unavailable)
        ? { unavailable: true }
        : {}),
    };
  };
  const fixedLines = ((fixed?.results ?? []) as FixedGrocery[]).map((item): ShoppingLine => {
    // The fixed part: this week's count, else the count from Mijn.
    const weekCount = markOf.get(`f:${item.id}`)?.count ?? null;
    const count = weekCount ?? item.count;
    return withMarks({
      key: `f:${item.id}`,
      name: item.name,
      amount: count === null ? null : { min: count, max: null },
      unit: count === null ? null : (item.unit ?? null),
      recipes: [],
      links: [],
      needs: [],
      weekCount,
      fixedCount: item.count,
      fixed: true,
      pantry: false,
      never: false,
      removed: false,
      category: "other",
      product: null,
      inCart: false,
      cart: null,
    });
  });
  const fixedByKey = new Map(fixedLines.map((line) => [pantryKey(line.name), line]));
  const lines: ShoppingLine[] = [];
  const check: ShoppingLine[] = [];
  const never: ShoppingLine[] = [];
  for (const line of await recipeLines(env, week)) {
    // A fixed grocery the recipes need too is one line: the fixed part with their needs. It stays
    // on the list also when its name is never ordered: it was set on purpose.
    const fixedLine = fixedByKey.get(pantryKey(line.name));
    if (fixedLine) {
      fixedLine.needs.push({ amount: line.amount, unit: line.unit, recipes: line.recipes });
      for (const source of line.recipes) {
        const same = (known: ShoppingSource) =>
          known.slug === source.slug && known.via?.slug === source.via?.slug;
        if (!fixedLine.recipes.some(same)) fixedLine.recipes.push(source);
      }
      for (const link of line.links) {
        if (!fixedLine.links.some((known) => known.key === link.key)) fixedLine.links.push(link);
      }
      continue;
    }
    const key = pantryKey(line.name);
    const flagged = withMarks({ ...line, pantry: pantryKeys.has(key), never: neverKeys.has(key) });
    if (flagged.never) never.push(flagged);
    else if (flagged.pantry && markOf.get(line.key)?.added !== 1) check.push(flagged);
    else lines.push(flagged);
  }
  return { week, lines: [...fixedLines, ...lines], check, never };
}

export async function markLine(env: Env, week: string, mark: ShoppingMarkBody, editor: string) {
  checkWeek(week);
  if (mark.mode !== undefined && !mark.key.startsWith("r:")) {
    throw new InputError("Alleen een gekoppeld recept kun je zelf maken of kopen.");
  }
  if (mark.count !== undefined && !mark.key.startsWith("f:")) {
    throw new InputError("Alleen een vaste boodschap heeft een aantal per week.");
  }
  const flag = (value: boolean | undefined) => (value === undefined ? null : value ? 1 : 0);
  // A mode of null goes back to the recipe's own choice; undefined leaves it as it is.
  await env.DB.prepare(
    `INSERT INTO shopping_marks (week, key, removed, added, mode, count, updated_by)
     VALUES (?1, ?2, coalesce(?3, 0), coalesce(?4, 0), ?6, ?8, ?5)
     ON CONFLICT (week, key) DO UPDATE SET
       removed = coalesce(?3, removed), added = coalesce(?4, added),
       mode = CASE WHEN ?7 THEN ?6 ELSE mode END,
       count = CASE WHEN ?9 THEN ?8 ELSE count END,
       updated_by = ?5, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  )
    .bind(
      week,
      mark.key,
      flag(mark.removed),
      flag(mark.added),
      editor,
      mark.mode ?? null,
      mark.mode === undefined ? 0 : 1,
      mark.count ?? null,
      mark.count === undefined ? 0 : 1,
    )
    .run();
}

/** On the list (no row), in the pantry, or never ordered (TASK-116): one state per name. */
export async function setPantry(env: Env, name: string, state: "list" | "pantry" | "never") {
  const key = pantryKey(name);
  if (!key) throw new InputError("Vul een naam in.");
  await (state === "list"
    ? env.DB.prepare("DELETE FROM shopping_pantry WHERE key = ?").bind(key)
    : env.DB.prepare(
        `INSERT INTO shopping_pantry (key, state) VALUES (?, ?)
           ON CONFLICT (key) DO UPDATE SET state = excluded.state`,
      ).bind(key, state)
  ).run();
  return key;
}

export async function setCategory(env: Env, name: string, category: ShoppingCategory) {
  const key = pantryKey(name);
  if (!key) throw new InputError("Vul een naam in.");
  await env.DB.prepare(
    `INSERT INTO shopping_categories (key, category) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET category = excluded.category,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  )
    .bind(key, category)
    .run();
  return key;
}

/** The names in a state with their kind, so Mijn can group them like the list. */
async function namesIn(env: Env, state: "pantry" | "never"): Promise<StockName[]> {
  const { results } = await env.DB.prepare(
    `SELECT p.key AS name, COALESCE(c.category, 'other') AS category
       FROM shopping_pantry p LEFT JOIN shopping_categories c ON c.key = p.key
      WHERE p.state = ?`,
  )
    .bind(state)
    .all<StockName>();
  return results.sort((a, b) => a.name.localeCompare(b.name, "nl"));
}

export const listPantry = (env: Env) => namesIn(env, "pantry");

export const listNever = (env: Env) => namesIn(env, "never");

export async function listFixed(env: Env): Promise<FixedGrocery[]> {
  const { results } = await env.DB.prepare(
    "SELECT id, name, count, unit FROM shopping_fixed ORDER BY id",
  ).all<FixedGrocery>();
  return results;
}

/** The unit to store: a known unit name with a count, none without one. */
async function fixedUnit(env: Env, body: FixedGroceryBody, stored: string | null) {
  if (body.count === null) return null;
  // A unit left out stays as it is, also one no longer in the list.
  if (body.unit === undefined) return stored;
  const unit = body.unit;
  if (unit === null) return null;
  const known = await env.DB.prepare("SELECT name FROM units WHERE name = ? COLLATE NOCASE")
    .bind(unit)
    .first<{ name: string }>();
  if (!known) throw new InputError(`Onbekende eenheid: ${unit}`);
  return known.name;
}

export async function addFixed(env: Env, body: FixedGroceryBody): Promise<FixedGrocery> {
  const row = await env.DB.prepare(
    "INSERT INTO shopping_fixed (name, count, unit) VALUES (?, ?, ?) RETURNING id, name, count, unit",
  )
    .bind(body.name, body.count, await fixedUnit(env, body, null))
    .first<FixedGrocery>();
  if (!row) throw new Error("Insert returned no row");
  return row;
}

export async function updateFixed(env: Env, id: number, body: FixedGroceryBody) {
  const current = await env.DB.prepare("SELECT unit FROM shopping_fixed WHERE id = ?")
    .bind(id)
    .first<{ unit: string | null }>();
  if (!current) throw new InputError("Deze vaste boodschap bestaat niet (meer).", 404);
  const { meta } = await env.DB.prepare(
    "UPDATE shopping_fixed SET name = ?, count = ?, unit = ? WHERE id = ?",
  )
    .bind(body.name, body.count, await fixedUnit(env, body, current.unit), id)
    .run();
  if (meta.changes === 0) {
    throw new InputError("Deze vaste boodschap bestaat niet (meer).", 404);
  }
}

export async function deleteFixed(env: Env, id: number) {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM shopping_fixed WHERE id = ?").bind(id),
    // Its marks and proposals go with it. Its Picnic cart claims stay, so a replace still knows
    // the packs the app put in the basket; ids are never given again (TASK-107).
    env.DB.prepare("DELETE FROM shopping_marks WHERE key = ?").bind(`f:${id}`),
    env.DB.prepare("DELETE FROM picnic_proposals WHERE line_key = ?").bind(`f:${id}`),
  ]);
}
