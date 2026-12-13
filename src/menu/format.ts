import type { HouseholdMember, MenuDay, MenuDish, MenuWeek } from "../../shared/types.ts";

const shortDays = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];

const parse = (date: string) => new Date(`${date}T12:00:00Z`);

export function weekdayIndex(date: string): number {
  return (parse(date).getUTCDay() + 6) % 7;
}

export function shortDay(date: string): string {
  return shortDays[weekdayIndex(date)] ?? "";
}

/** "14 dec" */
export function dayMonth(date: string): string {
  return new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "short", timeZone: "UTC" })
    .format(parse(date))
    .replace(".", "");
}

/** "Zaterdag 12 december" */
export function fullDate(date: string): string {
  const text = new Intl.DateTimeFormat("nl-NL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(parse(date));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "14 t/m 20 december", or "28 december t/m 3 januari" across months. */
export function weekRange(dates: string[]): string {
  const first = parse(dates[0] ?? "");
  const last = parse(dates[dates.length - 1] ?? "");
  const month = (date: Date) =>
    new Intl.DateTimeFormat("nl-NL", { month: "long", timeZone: "UTC" }).format(date);
  return first.getUTCMonth() === last.getUTCMonth()
    ? `${first.getUTCDate()} t/m ${last.getUTCDate()} ${month(last)}`
    : `${first.getUTCDate()} ${month(first)} t/m ${last.getUTCDate()} ${month(last)}`;
}

/** Today on this device, as "2026-12-12". */
export function today(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function eaters(
  day: Pick<MenuDay, "away" | "guests">,
  household: HouseholdMember[],
): number {
  const home = household.filter((member) => !day.away.includes(member.id)).length;
  return home + day.guests;
}

export function nobodyHome(day: Pick<MenuDay, "away" | "guests">, household: HouseholdMember[]) {
  return eaters(day, household) === 0;
}

/** "Dirk weg", "Beiden weg", "1 gast · 3 personen", or null for the usual household. */
export function presenceLabel(day: MenuDay, household: HouseholdMember[]): string | null {
  const away = household.filter((member) => day.away.includes(member.id));
  const parts: string[] = [];
  if (away.length > 0 && away.length === household.length) {
    parts.push(household.length === 2 ? "Beiden weg" : "Iedereen weg");
  } else if (away.length > 0) {
    parts.push(`${away.map((member) => member.name).join(" en ")} weg`);
  }
  if (day.guests > 0) {
    const total = eaters(day, household);
    parts.push(
      `${day.guests} ${day.guests === 1 ? "gast" : "gasten"} · ${total} ${total === 1 ? "persoon" : "personen"}`,
    );
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** The recipe link from the menu, with the number of eaters when the recipe is for another number. */
export function recipeHref(dish: MenuDish, people: number): string | null {
  if (!dish.recipe) return null;
  const base = `/recept/${encodeURIComponent(dish.recipe.slug)}`;
  const servings = dish.recipe.servings;
  const same = servings && servings.max === null && servings.min === people;
  return !servings || same || people === 0 ? base : `${base}?p=${people}`;
}

export function domain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** "🧩 Vergeten of makkelijk" for the day's weekday, or null. */
export function themeLabel(menu: Pick<MenuWeek, "themes">, date: string): string | null {
  const theme = menu.themes[weekdayIndex(date)];
  return theme ? [theme.emoji, theme.name].filter(Boolean).join(" ") : null;
}

/** Whether the day's theme is the easy one ("Vergeten of makkelijk"), to suggest easy dishes first. */
export function isEasyDay(menu: Pick<MenuWeek, "themes">, date: string): boolean {
  return /makkelijk/i.test(menu.themes[weekdayIndex(date)]?.name ?? "");
}

/** How long ago a recipe was eaten, for the dish picker: "gisteren", "5 dagen geleden", "6 weken geleden". */
export function eatenAgo(date: string, now: string): string {
  const days = Math.round((parse(now).getTime() - parse(date).getTime()) / 86_400_000);
  if (days <= 1) return "gisteren";
  if (days < 14) return `${days} dagen geleden`;
  return `${Math.floor(days / 7)} weken geleden`;
}
