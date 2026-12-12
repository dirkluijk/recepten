import type { MenuDayBody } from "../../shared/schema.ts";
import type { HouseholdMember, MenuDay, MenuDish, MenuWeek } from "../../shared/types.ts";
import { isDate, parseIsoWeek, weekDates } from "../../shared/week.ts";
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
  slug: string | null;
  title: string | null;
  photo_key: string | null;
  servings_min: number | null;
  servings_max: number | null;
}

export async function getWeek(env: Env, week: string): Promise<MenuWeek> {
  if (!parseIsoWeek(week)) {
    throw new InputError(`Onbekende week: ${week}`);
  }
  const dates = weekDates(week);
  const first = dates[0] ?? "";
  const last = dates[6] ?? "";
  const [days, dishes] = await env.DB.batch<unknown>([
    env.DB.prepare("SELECT date, away, guests FROM menu_days WHERE date BETWEEN ? AND ?").bind(
      first,
      last,
    ),
    env.DB.prepare(
      `SELECT d.date, d.text, d.url, r.slug, r.title, r.photo_key, r.servings_min, r.servings_max
       FROM menu_dishes d LEFT JOIN recipes r ON r.id = d.recipe_id
       WHERE d.date BETWEEN ? AND ? ORDER BY d.date, d.position`,
    ).bind(first, last),
  ]);
  const dayRows = new Map(((days?.results ?? []) as DayRow[]).map((row) => [row.date, row]));
  const dishRows = (dishes?.results ?? []) as DishRow[];
  return {
    week,
    household: await household(env),
    days: dates.map((date): MenuDay => {
      const row = dayRows.get(date);
      return {
        date,
        away: row ? (JSON.parse(row.away) as string[]) : [],
        guests: row?.guests ?? 0,
        dishes: dishRows.filter((dish) => dish.date === date).map(toDish),
      };
    }),
  };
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
  };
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
        return env.DB.prepare(
          "INSERT INTO menu_dishes (date, position, recipe_id, text, url) VALUES (?, ?, ?, ?, ?)",
        ).bind(
          date,
          position,
          recipe?.id ?? null,
          recipe?.title ?? dish.text,
          recipe ? null : dish.url,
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
