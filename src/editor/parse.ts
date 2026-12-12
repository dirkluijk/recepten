import type { Amount, Ingredient, Servings } from "../../shared/types.ts";

const vulgar: Record<string, number> = { "¼": 0.25, "½": 0.5, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };

function parseNumber(text: string): number {
  const value = text.trim();
  const mixed = /^(\d+)?\s*([¼½¾⅓⅔])$/.exec(value);
  if (mixed) {
    return Number(mixed[1] ?? 0) + (vulgar[mixed[2] ?? ""] ?? 0);
  }
  const fraction = /^(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(value);
  if (fraction) {
    const denominator = Number(fraction[3]);
    if (denominator === 0) throw new Error(`Geen geldige hoeveelheid: ${text}`);
    return Number(fraction[1] ?? 0) + Number(fraction[2]) / denominator;
  }
  if (/^\d+(?:[.,]\d+)?$/.test(value)) {
    return Number(value.replace(",", "."));
  }
  throw new Error(`Geen geldige hoeveelheid: ${text}`);
}

/** Reads "200", "1,5", "½", "1 1/2" or a range like "2-4" or "2 tot 4". Empty means no amount. */
export function parseAmount(text: string): Amount | null {
  const value = text.trim();
  if (!value) return null;
  const parts = value.split(/\s*(?:-|–|tot)\s*/);
  if (parts.length > 2 || parts.some((part) => !part)) {
    throw new Error(`Geen geldige hoeveelheid: ${text}`);
  }
  const min = parseNumber(parts[0] ?? "");
  const max = parts[1] === undefined ? null : parseNumber(parts[1]);
  if (max !== null && max < min) {
    throw new Error(`Het bereik ${text} loopt terug.`);
  }
  return { min, max };
}

const quarterSigns = ["", "¼", "½", "¾"];

function formatNumberInput(value: number): string {
  const quarters = Math.round(value * 4);
  if (Math.abs(quarters / 4 - value) < 1e-9) {
    const whole = Math.floor(quarters / 4);
    const sign = quarterSigns[quarters % 4] ?? "";
    return whole === 0 && sign ? sign : `${whole}${sign}`;
  }
  return String(value).replace(".", ",");
}

export function formatAmountInput(amount: Amount | null): string {
  if (!amount) return "";
  const min = formatNumberInput(amount.min);
  return amount.max === null ? min : `${min}-${formatNumberInput(amount.max)}`;
}

/** Reads "8" or "6-8". Empty means the recipe has no number of servings. */
export function parseServings(text: string): Servings | null {
  const value = text.trim();
  if (!value) return null;
  const match = /^(\d+)(?:\s*(?:-|–|tot)\s*(\d+))?$/.exec(value);
  if (!match) throw new Error("Vul een aantal personen in, zoals 8 of 6-8.");
  const min = Number(match[1]);
  const max = match[2] === undefined ? null : Number(match[2]);
  if (min < 1 || (max !== null && max < min)) {
    throw new Error("Vul een aantal personen in, zoals 8 of 6-8.");
  }
  return { min, max };
}

export function formatServingsInput(servings: Servings | null): string {
  if (!servings) return "";
  return servings.max === null ? String(servings.min) : `${servings.min}-${servings.max}`;
}

const units = new Set([
  "g",
  "gr",
  "gram",
  "kg",
  "ml",
  "cl",
  "dl",
  "l",
  "liter",
  "el",
  "eetlepel",
  "eetlepels",
  "tl",
  "theelepel",
  "theelepels",
  "kopje",
  "kopjes",
  "teen",
  "tenen",
  "bol",
  "bollen",
  "blik",
  "blikken",
  "pak",
  "pakje",
  "zakje",
  "zakjes",
  "plak",
  "plakjes",
  "stengel",
  "stengels",
  "takje",
  "takjes",
  "snufje",
  "mespunt",
  "bos",
  "bosje",
  "cm",
  "stuk",
  "stuks",
]);

const amountPattern =
  /^((?:\d+\s+)?\d+\/\d+|\d*[¼½¾⅓⅔]|\d+(?:[.,]\d+)?)(?:\s*(?:-|–|tot)\s*((?:\d+\s+)?\d+\/\d+|\d*[¼½¾⅓⅔]|\d+(?:[.,]\d+)?))?/;

/** Reads a pasted line such as "2-4 el water, ijskoud" into a structured ingredient. */
export function parseIngredientLine(line: string): Ingredient | null {
  const text = line.trim().replace(/^[-•*]\s*/, "");
  if (!text) return null;

  const match = amountPattern.exec(text);
  if (!match) {
    return { amount: null, unit: null, name: text, note: null };
  }
  const amount = parseAmount(match[0]);
  let rest = text.slice(match[0].length).trim();
  let unit: string | null = null;
  const firstWord = /^([a-zA-Z]+)\.?(?:\s+|$)/.exec(rest);
  if (
    firstWord?.[1] &&
    units.has(firstWord[1].toLowerCase()) &&
    rest.length > firstWord[0].length
  ) {
    unit = firstWord[1].toLowerCase();
    rest = rest.slice(firstWord[0].length).trim();
  }
  const [name = "", ...noteParts] = rest.split(",");
  const note = noteParts.join(",").trim();
  return { amount, unit, name: name.trim() || text, note: note || null };
}
