import type { Amount } from "../../shared/types.ts";

// How many packs of a Picnic product a shopping line needs (TASK-97). Only when the line's unit
// and the pack text are both weight, volume or pieces; anything else is one pack, and the editor
// sees the count in the preview, which caps the total (worker/picnic/cart.ts).

type Base = "g" | "ml" | "piece";

const units: Record<string, { base: Base; factor: number }> = {
  g: { base: "g", factor: 1 },
  gr: { base: "g", factor: 1 },
  gram: { base: "g", factor: 1 },
  kg: { base: "g", factor: 1000 },
  kilo: { base: "g", factor: 1000 },
  ml: { base: "ml", factor: 1 },
  cl: { base: "ml", factor: 10 },
  dl: { base: "ml", factor: 100 },
  l: { base: "ml", factor: 1000 },
  liter: { base: "ml", factor: 1000 },
  stuk: { base: "piece", factor: 1 },
  stuks: { base: "piece", factor: 1 },
};

const number = (text: string) => Number(text.replace(",", "."));

/** "2 x 125 gram" is 250 g; "Per stuk" is one piece; null when the text says no size. */
export function packSize(text: string): { amount: number; base: Base } | null {
  const clean = text.trim().toLowerCase();
  if (/^per stuk$/.test(clean)) return { amount: 1, base: "piece" };
  const match = /^(?:(\d+)\s*x\s*)?(\d+(?:[.,]\d+)?)\s*([a-z]+)$/.exec(clean);
  const unit = match?.[3] ? units[match[3]] : undefined;
  if (!match || !unit) return null;
  const amount = number(match[2] ?? "") * unit.factor * Number(match[1] ?? 1);
  return amount > 0 ? { amount, base: unit.base } : null;
}

/** The packs an amount needs, rounded up; null when it cannot be counted in this pack. */
export function packsFor(amount: Amount | null, unit: string | null, pack: string): number | null {
  if (!amount) return null;
  const size = packSize(pack);
  const line = unit ? units[unit.trim().toLowerCase()] : { base: "piece" as const, factor: 1 };
  if (!size || !line || line.base !== size.base) return null;
  const need = (amount.max ?? amount.min) * line.factor;
  return Math.max(1, Math.ceil(need / size.amount - 1e-9));
}

/** The packs to add, rounded up; one when the line has no amount or the units do not match. */
export function packCount(amount: Amount | null, unit: string | null, pack: string): number {
  return packsFor(amount, unit, pack) ?? 1;
}
