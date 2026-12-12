import type { Amount, Unit } from "../../shared/types.ts";

// Other ways the book and pasted text write a unit, mapped to the singular name in the list.
const aliases: Record<string, string> = {
  gr: "g",
  gram: "g",
  kilo: "kg",
  liter: "l",
  eetlepel: "el",
  eetlepels: "el",
  theelepel: "tl",
  theelepels: "tl",
  teentje: "teen",
  teentjes: "teen",
  bolletje: "bol",
  bolletjes: "bol",
  st: "stuk",
  zakje: "zak",
  zakjes: "zak",
  potje: "pot",
  potjes: "pot",
  plakje: "plak",
  plakjes: "plak",
  blaadje: "blad",
  snufje: "snuf",
  snufjes: "snuf",
  scheutje: "scheut",
  scheutjes: "scheut",
  bos: "bosje",
};

/**
 * The unit in the list that `text` means, by name, plural or a common alias. Null for no unit
 * (empty or "geen"), undefined when it is not a unit in the list.
 */
export function resolveUnit(text: string, units: Unit[]): string | null | undefined {
  const word = text.trim().toLowerCase().replace(/\.$/, "");
  if (!word || word === "geen") return null;
  const direct = units.find(
    (unit) => unit.name.toLowerCase() === word || unit.plural.toLowerCase() === word,
  );
  if (direct) return direct.name;
  const alias = aliases[word];
  return alias && units.some((unit) => unit.name === alias) ? alias : undefined;
}

/** Singular or plural for the amount as shown, which is rounded to quarters. */
export function unitLabel(name: string, amount: Amount | null, units: Unit[]): string {
  const unit = units.find((candidate) => candidate.name === name);
  if (!unit || !amount) return name;
  const shown = Math.round((amount.max ?? amount.min) * 4) / 4;
  return shown > 1 ? unit.plural : unit.name;
}

/** Units for the editor's list: most used first, then in the managed order. */
export function pickerUnits(units: Unit[]): Unit[] {
  return [...units].sort((a, b) => b.usage - a.usage || a.position - b.position);
}
