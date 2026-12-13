// ISO weeks (Monday to Sunday) as "2026-W51", dates as "2026-12-14". Calculated in UTC, so the
// result does not depend on the time zone of the device or the Worker.

const day = 24 * 60 * 60 * 1000;

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  return toIso(new Date(toDate(date).getTime() + days * day));
}

export function isoWeekOf(date: string): string {
  const d = toDate(date);
  const thursday = new Date(d.getTime() + (4 - (d.getUTCDay() || 7)) * day);
  const year = thursday.getUTCFullYear();
  const week = 1 + Math.floor((thursday.getTime() - toDate(`${year}-01-01`).getTime()) / day / 7);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** The Monday of a week, or null when the week does not exist. */
export function parseIsoWeek(week: string): string | null {
  const match = /^(\d{4})-W(\d{2})$/.exec(week);
  if (!match) return null;
  const jan4 = toDate(`${match[1]}-01-04`);
  const monday = new Date(jan4.getTime() - ((jan4.getUTCDay() || 7) - 1) * day);
  const date = toIso(new Date(monday.getTime() + (Number(match[2]) - 1) * 7 * day));
  return isoWeekOf(date) === week ? date : null;
}

export function weekDates(week: string): string[] {
  const monday = parseIsoWeek(week);
  if (!monday) throw new Error(`Unknown week ${week}`);
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

export function addWeeks(week: string, weeks: number): string {
  const monday = parseIsoWeek(week);
  if (!monday) throw new Error(`Unknown week ${week}`);
  return isoWeekOf(addDays(monday, weeks * 7));
}

export function weekNumber(week: string): number {
  return Number(week.slice(6));
}

export function isDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && toIso(toDate(value)) === value;
}

/** Today in the Netherlands, where the household lives: "2026-12-16". */
export function amsterdamToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(now);
}
