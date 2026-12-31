// Matching products the household bought on Picnic to the ingredient names of the book (TASK-98).
// Plain text first: every word of the name must be a whole word of the product name, or its Dutch
// plural ("ui" and "uien", "ei" and "eieren"). One candidate, or one bought at least twice as often
// as the next, is sure; several close candidates are doubtful and can go to the model.

export interface BoughtProduct {
  id: string;
  name: string;
  quantity: string;
}

export interface Match {
  /** The ingredient name's pantryKey. */
  key: string;
  confidence: "sure" | "doubt";
  /** The most bought candidate. */
  product: BoughtProduct;
  /** In how many deliveries it was. */
  times: number;
  /** For a doubtful name: the candidates, most bought first (at most three). */
  alternatives: BoughtProduct[];
}

const words = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

const forms = (word: string) => [word, `${word}en`, `${word}s`, `${word}eren`, `${word}n`];

function fits(name: string[], product: Set<string>): boolean {
  return name.every((word) => forms(word).some((form) => product.has(form)));
}

export function matchBought(
  keys: string[],
  bought: { product: BoughtProduct; times: number }[],
): Match[] {
  const products = bought.map((entry) => ({ ...entry, words: new Set(words(entry.product.name)) }));
  const matches: Match[] = [];
  for (const key of keys) {
    const name = words(key);
    if (name.length === 0) continue;
    const candidates = products
      .filter((entry) => fits(name, entry.words))
      .sort((a, b) => b.times - a.times || a.product.name.localeCompare(b.product.name, "nl"));
    const [top, next] = candidates;
    if (!top) continue;
    const sure = !next || (top.times >= 2 && top.times >= 2 * next.times);
    matches.push({
      key,
      confidence: sure ? "sure" : "doubt",
      product: top.product,
      times: top.times,
      alternatives: sure ? [] : candidates.slice(0, 3).map((entry) => entry.product),
    });
  }
  return matches;
}
