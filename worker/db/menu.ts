import { eaters, effectiveServings } from "../../shared/plan.ts";
import type { DayThemeBody, MenuDayBody } from "../../shared/schema.ts";
import type { DayTheme, HouseholdMember, MenuDay, MenuDish, MenuWeek } from "../../shared/types.ts";
import {
  addDays,
  amsterdamToday,
  isDate,
  isoWeekOf,
  parseIsoWeek,
  weekDates,
} from "../../shared/week.ts";
import { editorEmails } from "../auth/editors.ts";
import { InputError } from "./editing.ts";

// The private week menu. Only reached through /api/menu, which requires an editor session.

/** The household is the editors, named after their account or else their e-mail address. */
export async function household(env: Env): Promise<HouseholdMember[]> {
  const emails = [...editorEmails(env)];
  if (emails.length === 0) return [];
  const { results } = await env.DB.prepare(
    `SELECT lower(email) AS email, name FROM "user" WHERE lower(email) IN (${emails.map(() => "?").join(", ")})`,
  )
    .bind(...emails)
    .all<{ email: string; name: string | null }>();
  const names = new Map(results.map((row) => [row.email, row.name?.trim()]));
  return emails.map((email) => {
    const local = email.split("@")[0] ?? email;
    return { id: email, name: names.get(email) || local.charAt(0).toUpperCase() + local.slice(1) };
  });
}

interface DayRow {
  date: string;
  away: string;
  guests: number;
}

interface DishRow {
  date: string;
  text: string;
  url: string | null;
  source: "idea" | "easy" | "freezer" | null;
  idea_id: number | null;
  freezer_id: number | null;
  amount: number | null;
  slug: string | null;
  title: string | null;
  photo_key: string | null;
  servings_min: number | null;
  servings_max: number | null;
  servings: number | null;
}

async function daysBetween(env: Env, first: string, last: string): Promise<MenuDay[]> {
  const [days, dishes] = await env.DB.batch<unknown>([
    env.DB.prepare(
      "SELECT date, away, guests FROM menu_days WHERE date BETWEEN ? AND ? ORDER BY date",
    ).bind(first, last),
    env.DB.prepare(
      `SELECT d.date, d.text, d.url, d.source, d.idea_id, d.freezer_id, d.amount, d.servings, r.slug, r.title, r.photo_key, r.servings_min, r.servings_max
       FROM menu_dishes d LEFT JOIN recipes r ON r.id = d.recipe_id
       WHERE d.date BETWEEN ? AND ? ORDER BY d.date, d.position`,
    ).bind(first, last),
  ]);
  const dishRows = (dishes?.results ?? []) as DishRow[];
  const members = await household(env);
  return ((days?.results ?? []) as DayRow[]).map((row) => {
    const away = JSON.parse(row.away) as string[];
    const dayEaters = eaters({ away, guests: row.guests }, members);
    return {
      date: row.date,
      away,
      guests: row.guests,
      dishes: dishRows
        .filter((dish) => dish.date === row.date)
        .map((dish) => {
          const made = toDish(dish);
          return {
            ...made,
            effectiveServings: made.recipe
              ? effectiveServings(made.recipe.servings, made.servings ?? null, dayEaters)
              : null,
          };
        }),
    };
  });
}

export async function getThemes(env: Env): Promise<(DayTheme | null)[]> {
  const { results } = await env.DB.prepare("SELECT weekday, emoji, name FROM day_themes").all<{
    weekday: number;
    emoji: string | null;
    name: string;
  }>();
  return Array.from({ length: 7 }, (_, index) => {
    const row = results.find((theme) => theme.weekday === index + 1);
    return row ? { emoji: row.emoji, name: row.name } : null;
  });
}

/** Sets or, with an empty name, removes the theme of an ISO weekday (1 = Monday). */
export async function putTheme(env: Env, weekday: number, body: DayThemeBody) {
  if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) {
    throw new InputError(`Onbekende dag: ${weekday}`);
  }
  const emoji = body.emoji || null;
  if (emoji && [...new Intl.Segmenter().segment(emoji)].length > 1) {
    throw new InputError("Kies één emoji.");
  }
  if (!body.name) {
    await env.DB.prepare("DELETE FROM day_themes WHERE weekday = ?").bind(weekday).run();
    return;
  }
  await env.DB.prepare(
    `INSERT INTO day_themes (weekday, emoji, name) VALUES (?, ?, ?)
     ON CONFLICT (weekday) DO UPDATE SET emoji = excluded.emoji, name = excluded.name`,
  )
    .bind(weekday, emoji, body.name)
    .run();
}

export async function getWeek(env: Env, week: string): Promise<MenuWeek> {
  if (!parseIsoWeek(week)) {
    throw new InputError(`Onbekende week: ${week}`);
  }
  const dates = weekDates(week);
  const stored = await daysBetween(env, dates[0] ?? "", dates[6] ?? "");
  return {
    week,
    themes: await getThemes(env),
    household: await household(env),
    days: dates.map(
      (date): MenuDay =>
        stored.find((day) => day.date === date) ?? { date, away: [], guests: 0, dishes: [] },
    ),
  };
}

export interface MenuHistory {
  household: HouseholdMember[];
  /** Newest first; only weeks and days with something on them. */
  weeks: { week: string; days: MenuDay[] }[];
  /** The Monday to ask for next ("before"), or null when nothing older exists. */
  next: string | null;
}

/** `count` weeks before the week that starts on or contains `before`, newest first. */
export async function getHistory(env: Env, before: string, count: number): Promise<MenuHistory> {
  if (!isDate(before)) {
    throw new InputError(`Onbekende datum: ${before}`);
  }
  const firstExcluded = weekDates(isoWeekOf(before))[0] ?? before;
  const start = addDays(firstExcluded, -7 * count);
  const days = await daysBetween(env, start, addDays(firstExcluded, -1));
  const weeks = new Map<string, MenuDay[]>();
  for (const day of days.reverse()) {
    const week = isoWeekOf(day.date);
    weeks.set(week, [...(weeks.get(week) ?? []), day]);
  }
  const older = await env.DB.prepare("SELECT 1 AS found FROM menu_days WHERE date < ? LIMIT 1")
    .bind(start)
    .first();
  return {
    household: await household(env),
    weeks: [...weeks].map(([week, weekDays]) => ({ week, days: weekDays.reverse() })),
    next: older ? start : null,
  };
}

/** Dates in a month ("2026-11") that have a dish, for the dots in the month sheet. */
export async function getMonthDates(env: Env, month: string): Promise<string[]> {
  if (!/^\d{4}-\d{2}$/.test(month)) {
    throw new InputError(`Onbekende maand: ${month}`);
  }
  const { results } = await env.DB.prepare(
    "SELECT DISTINCT date FROM menu_dishes WHERE date BETWEEN ? AND ? ORDER BY date",
  )
    .bind(`${month}-01`, `${month}-31`)
    .all<{ date: string }>();
  return results.map((row) => row.date);
}

export interface RecipeMenuInfo {
  lastEaten: string | null;
  timesThisYear: number;
  nextPlanned: string | null;
  /** The recipe's idea on Ideetjes, while it is on the list. */
  idea: number | null;
}

/** When a recipe was last eaten and when it is planned, as seen from `today` on the device. */
export async function getRecipeInfo(
  env: Env,
  slug: string,
  today: string,
): Promise<RecipeMenuInfo> {
  if (!isDate(today)) {
    throw new InputError(`Onbekende datum: ${today}`);
  }
  const row = await env.DB.prepare(
    `SELECT
       (SELECT max(d.date) FROM menu_dishes d WHERE d.recipe_id = r.id AND d.date < ?) AS last_eaten,
       (SELECT count(*) FROM menu_dishes d WHERE d.recipe_id = r.id AND d.date < ? AND d.date >= ?) AS times,
       (SELECT min(d.date) FROM menu_dishes d WHERE d.recipe_id = r.id AND d.date >= ?) AS next_planned,
       (SELECT i.id FROM menu_ideas i WHERE i.recipe_id = r.id
          AND (i.kind = 'easy'
            OR NOT EXISTS (SELECT 1 FROM menu_dishes d WHERE d.idea_id = i.id AND d.date < ?))
        LIMIT 1) AS idea
     FROM recipes r WHERE r.slug = ?`,
  )
    .bind(today, today, `${today.slice(0, 4)}-01-01`, today, today, slug)
    .first<{
      last_eaten: string | null;
      times: number;
      next_planned: string | null;
      idea: number | null;
    }>();
  if (!row) {
    throw new InputError("Dit recept bestaat niet (meer).", 404);
  }
  return {
    lastEaten: row.last_eaten,
    timesThisYear: row.times,
    nextPlanned: row.next_planned,
    idea: row.idea,
  };
}

/** The last day before today each recipe was on the menu, by slug. */
export async function getLastEaten(env: Env, today: string): Promise<Record<string, string>> {
  if (!isDate(today)) {
    throw new InputError(`Onbekende datum: ${today}`);
  }
  const { results } = await env.DB.prepare(
    `SELECT r.slug, max(d.date) AS date FROM menu_dishes d JOIN recipes r ON r.id = d.recipe_id
     WHERE d.date < ? GROUP BY r.slug`,
  )
    .bind(today)
    .all<{ slug: string; date: string }>();
  return Object.fromEntries(results.map((row) => [row.slug, row.date]));
}

/**
 * Adds a recipe as the last dish of a day ("Zet op het weekmenu"). A recipe that is on Ideetjes
 * plans that idea, as picking the idea would, so it gets its planned day and leaves once eaten.
 */
export async function addRecipeToDay(
  env: Env,
  date: string,
  slug: string,
  editor: string,
  today: string,
) {
  if (!isDate(date)) {
    throw new InputError(`Onbekende datum: ${date}`);
  }
  const recipe = await env.DB.prepare("SELECT id, title FROM recipes WHERE slug = ?")
    .bind(slug)
    .first<{ id: number; title: string }>();
  if (!recipe) {
    throw new InputError("Dit recept bestaat niet (meer).", 404);
  }
  const idea = await env.DB.prepare(
    `SELECT i.id, i.kind FROM menu_ideas i WHERE i.recipe_id = ?
       AND (i.kind = 'easy'
         OR NOT EXISTS (SELECT 1 FROM menu_dishes d WHERE d.idea_id = i.id AND d.date < ?))
     LIMIT 1`,
  )
    .bind(recipe.id, today)
    .first<{ id: number; kind: "idea" | "easy" }>();
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO menu_days (date, updated_by) VALUES (?, ?) ON CONFLICT (date) DO UPDATE SET updated_by = excluded.updated_by, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')",
    ).bind(date, editor),
    env.DB.prepare(
      `INSERT INTO menu_dishes (date, position, recipe_id, text, source, idea_id)
       VALUES (?, (SELECT coalesce(max(position), -1) + 1 FROM menu_dishes WHERE date = ?), ?, ?, ?, ?)`,
    ).bind(date, date, recipe.id, recipe.title, idea?.kind ?? null, idea?.id ?? null),
  ]);
}

function toDish(row: DishRow): MenuDish {
  return {
    recipe:
      row.slug && row.title
        ? {
            slug: row.slug,
            title: row.title,
            photoKey: row.photo_key,
            servings:
              row.servings_min === null ? null : { min: row.servings_min, max: row.servings_max },
          }
        : null,
    text: row.text,
    url: row.url,
    source: row.source
      ? {
          kind: row.source,
          id: row.source === "freezer" ? row.freezer_id : row.idea_id,
          amount: row.amount,
        }
      : null,
    // A deleted recipe leaves free text, which has no servings.
    servings: row.slug ? row.servings : null,
  };
}

type SourceKind = "idea" | "easy" | "freezer";

/**
 * Refuses to plan more of a freezer item with a count than there is. A dish counts from today on,
 * and on a day before today until the freezer list settles that day for the item (freezer_used).
 * A save that uses no more than before still goes through, also when the count went down since.
 */
async function checkFreezerAmounts(
  env: Env,
  days: [string, MenuDayBody][],
  sources: Map<string, { kind: SourceKind; id: number }>,
) {
  const today = amsterdamToday();
  const uses: { id: number; date: string; amount: number }[] = [];
  for (const [date, body] of days) {
    for (const dish of body.dishes) {
      const source = dish.source ? sources.get(`${dish.source.kind}:${dish.source.id}`) : undefined;
      if (source?.kind !== "freezer") continue;
      uses.push({ id: source.id, date, amount: dish.source?.amount ?? 1 });
    }
  }
  if (uses.length === 0) return;
  const ids = [...new Set(uses.map((use) => use.id))];
  const past = [...new Set(uses.filter((use) => use.date < today).map((use) => use.date))];
  const settled = new Set<string>();
  if (past.length > 0) {
    const { results } = await env.DB.prepare(
      `SELECT freezer_id, date FROM freezer_used
       WHERE freezer_id IN (${ids.map(() => "?").join(", ")})
         AND date IN (${past.map(() => "?").join(", ")})`,
    )
      .bind(...ids, ...past)
      .all<{ freezer_id: number; date: string }>();
    for (const row of results) settled.add(`${row.freezer_id}:${row.date}`);
  }
  const used = new Map<number, number>();
  for (const use of uses) {
    if (settled.has(`${use.id}:${use.date}`)) continue;
    used.set(use.id, (used.get(use.id) ?? 0) + use.amount);
  }
  if (used.size === 0) return;
  const dates = days.map(([date]) => date);
  const sum = `SELECT coalesce(sum(coalesce(d.amount, 1)), 0) FROM menu_dishes d
    WHERE d.freezer_id = f.id AND (d.date >= ?
      OR NOT EXISTS (SELECT 1 FROM freezer_used u WHERE u.freezer_id = d.freezer_id AND u.date = d.date))`;
  const { results } = await env.DB.prepare(
    `SELECT f.id, f.name, f.count, (${sum}) AS planned,
       (${sum} AND d.date IN (${dates.map(() => "?").join(", ")})) AS replaced
     FROM freezer_items f
     WHERE f.count IS NOT NULL AND f.id IN (${[...used.keys()].map(() => "?").join(", ")})`,
  )
    .bind(today, today, ...dates, ...used.keys())
    .all<{ id: number; name: string; count: number; planned: number; replaced: number }>();
  for (const row of results) {
    const after = row.planned - row.replaced + (used.get(row.id) ?? 0);
    if (after > row.count && after > row.planned) {
      throw new InputError(`Er is niet genoeg ${row.name} in de vriezer.`);
    }
  }
}

/** The sources of dishes that still exist, by "kind:id". A source that is gone is dropped. */
async function knownSources(
  env: Env,
  dishes: MenuDayBody["dishes"],
): Promise<Map<string, { kind: SourceKind; id: number }>> {
  const known = new Map<string, { kind: SourceKind; id: number }>();
  const ideaIds = dishes.flatMap((dish) =>
    dish.source && dish.source.kind !== "freezer" ? [dish.source.id] : [],
  );
  const freezerIds = dishes.flatMap((dish) =>
    dish.source?.kind === "freezer" ? [dish.source.id] : [],
  );
  const marks = (ids: number[]) => ids.map(() => "?").join(", ");
  if (ideaIds.length > 0) {
    const { results } = await env.DB.prepare(
      `SELECT id, kind FROM menu_ideas WHERE id IN (${marks(ideaIds)})`,
    )
      .bind(...ideaIds)
      .all<{ id: number; kind: "idea" | "easy" }>();
    for (const row of results) known.set(`${row.kind}:${row.id}`, row);
  }
  if (freezerIds.length > 0) {
    const { results } = await env.DB.prepare(
      `SELECT id FROM freezer_items WHERE id IN (${marks(freezerIds)})`,
    )
      .bind(...freezerIds)
      .all<{ id: number }>();
    for (const row of results) known.set(`freezer:${row.id}`, { kind: "freezer", id: row.id });
  }
  return known;
}

/** Replaces days in one batch. A day with everyone home and nothing planned is removed. */
async function putDays(env: Env, days: [string, MenuDayBody][], editor: string) {
  for (const [date] of days) {
    if (!isDate(date)) {
      throw new InputError(`Onbekende datum: ${date}`);
    }
  }
  const members = new Set((await household(env)).map((member) => member.id));
  const slugs = [
    ...new Set(
      days.flatMap(([, body]) => body.dishes.flatMap((dish) => (dish.recipe ? [dish.recipe] : []))),
    ),
  ];
  const recipes = new Map<string, { id: number; title: string }>();
  if (slugs.length > 0) {
    const { results } = await env.DB.prepare(
      `SELECT id, slug, title FROM recipes WHERE slug IN (${slugs.map(() => "?").join(", ")})`,
    )
      .bind(...slugs)
      .all<{ id: number; slug: string; title: string }>();
    for (const row of results) recipes.set(row.slug, row);
    const missing = slugs.find((slug) => !recipes.has(slug));
    if (missing) {
      throw new InputError(`Dit recept bestaat niet (meer): ${missing}`);
    }
  }

  const sources = await knownSources(
    env,
    days.flatMap(([, body]) => body.dishes),
  );
  await checkFreezerAmounts(env, days, sources);

  // A dish saved without servings keeps what the same recipe had on that day (TASK-114): the
  // first such dish the first one's, the second the second one's.
  const dates = days.map(([date]) => date);
  const { results: keptRows } = await env.DB.prepare(
    `SELECT date, recipe_id, servings FROM menu_dishes
     WHERE date IN (${dates.map(() => "?").join(", ")}) AND recipe_id IS NOT NULL
     ORDER BY date, position`,
  )
    .bind(...dates)
    .all<{ date: string; recipe_id: number; servings: number | null }>();
  const nth = () => {
    const seen = new Map<string, number>();
    return (date: string, recipeId: number) => {
      const key = `${date}:${recipeId}`;
      const index = seen.get(key) ?? 0;
      seen.set(key, index + 1);
      return `${key}:${index}`;
    };
  };
  const before = nth();
  const kept = new Map(keptRows.map((row) => [before(row.date, row.recipe_id), row.servings]));
  const after = nth();

  const statements: D1PreparedStatement[] = [];
  for (const [date, body] of days) {
    const away = [...new Set(body.away.map((id) => id.toLowerCase()))];
    const stranger = away.find((id) => !members.has(id));
    if (stranger) {
      throw new InputError(`${stranger} hoort niet bij het huishouden.`);
    }
    statements.push(env.DB.prepare("DELETE FROM menu_days WHERE date = ?").bind(date));
    if (away.length === 0 && body.guests === 0 && body.dishes.length === 0) continue;
    statements.push(
      env.DB.prepare(
        "INSERT INTO menu_days (date, away, guests, updated_by) VALUES (?, ?, ?, ?)",
      ).bind(date, JSON.stringify(away), body.guests, editor),
      ...body.dishes.map((dish, position) => {
        const recipe = dish.recipe ? recipes.get(dish.recipe) : undefined;
        const source = dish.source
          ? sources.get(`${dish.source.kind}:${dish.source.id}`)
          : undefined;
        return env.DB.prepare(
          `INSERT INTO menu_dishes
             (date, position, recipe_id, text, url, source, idea_id, freezer_id, amount, servings)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          date,
          position,
          recipe?.id ?? null,
          recipe?.title ?? dish.text,
          recipe ? null : dish.url,
          source?.kind ?? null,
          source && source.kind !== "freezer" ? source.id : null,
          source?.kind === "freezer" ? source.id : null,
          source?.kind === "freezer" ? (dish.source?.amount ?? null) : null,
          !recipe
            ? null
            : dish.servings === undefined
              ? (kept.get(after(date, recipe.id)) ?? null)
              : dish.servings,
        );
      }),
    );
  }
  await env.DB.batch(statements);
}

/** Replaces one day (the day sheet). */
export async function putDay(env: Env, date: string, body: MenuDayBody, editor: string) {
  await putDays(env, [[date, body]], editor);
}

/** Replaces a whole week at once (the plan screen), Monday to Sunday. */
export async function putWeek(env: Env, week: string, days: MenuDayBody[], editor: string) {
  if (!parseIsoWeek(week)) {
    throw new InputError(`Onbekende week: ${week}`);
  }
  const dates = weekDates(week);
  await putDays(
    env,
    days.map((body, index): [string, MenuDayBody] => [dates[index] ?? "", body]),
    editor,
  );
}
