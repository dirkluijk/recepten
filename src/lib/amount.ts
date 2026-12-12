import type { Amount, Servings } from "../../shared/types.ts";

const fractions: [number, string][] = [
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [1 / 2, "½"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
];

/** Kitchen rounding: fractions for small amounts, whole numbers above 10, steps of 5 above 100. */
export function formatNumber(value: number): string {
  if (value >= 100) {
    return String(Math.round(value / 5) * 5);
  }
  if (value >= 10) {
    return String(Math.round(value));
  }
  const whole = Math.floor(value);
  const rest = value - whole;
  if (rest < 0.1) {
    return String(whole);
  }
  if (rest > 0.9) {
    return String(whole + 1);
  }
  const fraction = fractions.find(([f]) => Math.abs(rest - f) < 0.04);
  if (fraction) {
    return `${whole === 0 ? "" : whole}${fraction[1]}`;
  }
  return (Math.round(value * 10) / 10).toLocaleString("nl-NL");
}

export function formatAmount(amount: Amount): string {
  const min = formatNumber(amount.min);
  if (amount.max === null) {
    return min;
  }
  const max = formatNumber(amount.max);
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
