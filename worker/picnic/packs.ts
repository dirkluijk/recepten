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

/** The pieces in a pack sold per piece ("Per stuk", "6 stuks", "1 stuk (ca. 450 gram)"), else null. */
export function piecesPerPack(text: string): number | null {
  const clean = text.trim().toLowerCase();
  if (/^per stuk\b/.test(clean)) return 1;
  const match = /^(\d+)\s*stuks?\b/.exec(clean);
  const pieces = Number(match?.[1] ?? 0);
  return pieces > 0 ? pieces : null;
}

// TASK-113: the usual weight of one piece, for vegetables and fruit Picnic sells per piece. A
// name matches on whole words, the longest first ("rode ui" before "ui").
const pieceGrams: Record<string, number> = {
  broccoli: 450,
  bloemkool: 700,
  courgette: 300,
  courgettes: 300,
  aubergine: 300,
  aubergines: 300,
  paprika: 150,
  "paprika's": 150,
  puntpaprika: 100,
  "puntpaprika's": 100,
  ui: 120,
  uien: 120,
  "rode ui": 100,
  "rode uien": 100,
  komkommer: 350,
  komkommers: 350,
  avocado: 180,
  "avocado's": 180,
  citroen: 100,
  citroenen: 100,
  limoen: 70,
  limoenen: 70,
  prei: 250,
  preien: 250,
  knolselderij: 700,
  venkel: 300,
  venkelknol: 300,
  spitskool: 800,
  sla: 400,
  kropsla: 400,
  ijsbergsla: 400,
  appel: 180,
  appels: 180,
  peer: 180,
  peren: 180,
  banaan: 120,
  bananen: 120,
  mango: 350,
  "mango's": 350,
  tomaat: 100,
  tomaten: 100,
  sinaasappel: 200,
  sinaasappels: 200,
  kiwi: 80,
  "kiwi's": 80,
  "zoete aardappel": 300,
  "zoete aardappelen": 300,
  butternut: 1200,
  pompoen: 1500,
  "rode kool": 1000,
  "witte kool": 1000,
  savooiekool: 800,
  ananas: 1200,
  meloen: 1200,
  granaatappel: 300,
};

const byLength = Object.keys(pieceGrams).sort((a, b) => b.length - a.length);

function fromTable(name: string): number | null {
  const clean = name.toLowerCase();
  const hit = byLength.find((word) =>
    new RegExp(
      `(^|[^\\p{L}'])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}'])`,
      "u",
    ).test(clean),
  );
  return hit ? (pieceGrams[hit] ?? null) : null;
}

/**
 * A starting weight per piece for a product sold per piece: a weight in the pack text (shared by
 * its pieces), else the table by ingredient name, then by product name; null when not known or
 * the product is not sold per piece.
 */
export function guessPieceGrams(key: string, name: string, pack: string): number | null {
  const pieces = piecesPerPack(pack);
  if (!pieces) return null;
  const weight = /(\d+(?:[.,]\d+)?)\s*(g|gr|gram|kg|kilo)\b/.exec(pack.toLowerCase());
  if (weight) {
    const grams = number(weight[1] ?? "") * (units[weight[2] ?? ""]?.factor ?? 1);
    const each = Math.round(grams / pieces);
    return each >= 1 && each <= 5000 ? each : null;
  }
  return fromTable(key) ?? fromTable(name);
}

/**
 * The packs an amount needs, rounded up; null when it cannot be counted in this pack. Grams against
 * a product sold per piece count with its weight per piece (TASK-113), when known.
 */
export function packsFor(
  amount: Amount | null,
  unit: string | null,
  pack: string,
  gramsPerPiece?: number | null,
): number | null {
  if (!amount) return null;
  const line = unit ? units[unit.trim().toLowerCase()] : { base: "piece" as const, factor: 1 };
  const pieces = piecesPerPack(pack);
  const size =
    line?.base === "g" && pieces && gramsPerPiece
      ? { amount: pieces * gramsPerPiece, base: "g" as const }
      : packSize(pack);
  if (!size || !line || line.base !== size.base) return null;
  const need = (amount.max ?? amount.min) * line.factor;
  return Math.max(1, Math.ceil(need / size.amount - 1e-9));
}

/** An amount in its base (grams, millilitres or pieces; no unit is pieces), or null. */
export function inBase(
  amount: Amount | null,
  unit: string | null,
): { base: Base; value: number } | null {
  const line = unit ? units[unit.trim().toLowerCase()] : { base: "piece" as const, factor: 1 };
  if (!amount || !line) return null;
  return { base: line.base, value: (amount.max ?? amount.min) * line.factor };
}

/** A unit name for a base, as packsFor reads it. */
export const baseUnit = (base: Base): string | null =>
  base === "g" ? "g" : base === "ml" ? "ml" : null;

/** The grams an amount in g or kg needs, the most of a range; null in other units. */
export function gramsOf(amount: Amount | null, unit: string | null): number | null {
  const line = units[unit?.trim().toLowerCase() ?? ""];
  if (!amount || line?.base !== "g") return null;
  return (amount.max ?? amount.min) * line.factor;
}

/** A line in grams and a product sold per piece: its packs need a weight per piece. */
export function needsPieceWeight(unit: string | null, pack: string): boolean {
  return units[unit?.trim().toLowerCase() ?? ""]?.base === "g" && piecesPerPack(pack) !== null;
}

/** The packs to add, rounded up; one when the line has no amount or the units do not match. */
export function packCount(amount: Amount | null, unit: string | null, pack: string): number {
  return packsFor(amount, unit, pack) ?? 1;
}
