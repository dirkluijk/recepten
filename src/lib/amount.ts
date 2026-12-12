import type { Amount, Servings } from "../../shared/types.ts";

const quarters = ["", "¼", "½", "¾"];

const metricUnits = new Set(["g", "gr", "gram", "ml", "milliliter"]);

const countUnits = new Set([
  "el",
  "eetlepel",
  "eetlepels",
  "tl",
  "theelepel",
  "theelepels",
  "teen",
  "tenen",
  "bol",
  "bollen",
  "stuk",
  "stuks",
  "blik",
  "blikken",
  "plak",
  "plakjes",
  "zakje",
  "zakjes",
  "stengel",
  "stengels",
  "pot",
  "zak",
  "pak",
  "bosje",
  "takje",
  "blad",
  "stronk",
  "scheut",
  "snuf",
  "glas",
  "fles",
  "kom",
  "hand",
]);

function oneDecimal(value: number): string {
  return (Math.round(value * 10) / 10).toLocaleString("nl-NL");
}

function toQuarters(value: number): string {
  const rounded = Math.max(0.25, Math.round(value * 4) / 4);
  const whole = Math.floor(rounded);
  const fraction = quarters[Math.round((rounded - whole) * 4)] ?? "";
  return `${whole === 0 ? "" : whole}${fraction}`;
}

/**
 * Kitchen rounding from the design spec: g and ml above 100 to the nearest 5, otherwise whole;
 * pieces and spoons to quarters; anything else to one decimal.
 */
export function formatNumber(value: number, unit: string | null = null): string {
  const normalized = unit?.trim().toLowerCase() ?? null;
  if (normalized !== null && metricUnits.has(normalized)) {
    if (value > 100) return String(Math.round(value / 5) * 5);
    return value >= 1 ? String(Math.round(value)) : oneDecimal(value);
  }
  if (normalized === null || countUnits.has(normalized)) {
    return toQuarters(value);
  }
  return oneDecimal(value);
}

export function formatAmount(amount: Amount, unit: string | null = null): string {
  const min = formatNumber(amount.min, unit);
  if (amount.max === null) {
    return min;
  }
  const max = formatNumber(amount.max, unit);
  return min === max ? min : `${min}-${max}`;
}

export function servingsFactor(servings: Servings | null, target: number | null): number {
  if (!servings || target === null) {
    return 1;
  }
  const base = servings.max === null ? servings.min : (servings.min + servings.max) / 2;
  return target / base;
}

export function scaleAmount(amount: Amount | null, factor: number): Amount | null {
  if (!amount) {
    return null;
  }
  return { min: amount.min * factor, max: amount.max === null ? null : amount.max * factor };
}

export function formatServings(servings: Servings): string {
  const count = servings.max === null ? String(servings.min) : `${servings.min}-${servings.max}`;
  return `${count} ${servings.max === null && servings.min === 1 ? "persoon" : "personen"}`;
}
