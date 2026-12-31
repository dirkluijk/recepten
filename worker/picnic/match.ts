// Matching products the household bought on Picnic to the ingredient names of the book (TASK-98).
// Plain text first: every word of the name must be a whole word of the product name, or its Dutch
// plural ("ui" and "uien", "tomaat" and "tomaten", "kip" and "kippen", "druif" and "druiven"), either
// way round. One candidate, or one bought at least twice as often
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
    .replace(/['’]s\b/g, "s")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

const vowels = "aeiou";

/** The word and its Dutch plurals: -en, -s, -n, -eren, and the spelling changes before -en. */
function forms(word: string): string[] {
  const all = [word, `${word}en`, `${word}s`, `${word}n`, `${word}eren`];
  const last = word.at(-1) ?? "";
  const stem = word.slice(0, -1);
  // f and s turn into v and z: druif, druiven; kaas, kazen.
  const voiced = last === "f" ? "v" : last === "s" ? "z" : last;
  // A long vowel before the last consonant loses a letter: tomaat, tomaten; boon, bonen.
  const long = /(aa|ee|oo|uu)$/.exec(stem);
  if (long && !vowels.includes(last)) {
    all.push(`${stem.slice(0, -1)}${voiced}en`);
  } else if (/[^aeiou][aeiou]$/.test(stem) && !vowels.includes(last)) {
    // A short vowel keeps its sound with a doubled consonant: kip, kippen; bes, bessen.
    all.push(`${word}${last}en`);
  }
  if (voiced !== last) all.push(`${stem}${voiced}en`);
  return all;
}

/** Whether two words are the same word or one is a plural of the other. */
const same = (a: string, b: string) => forms(a).includes(b) || forms(b).includes(a);

function fits(name: string[], product: Set<string>): boolean {
  return name.every((word) => [...product].some((other) => same(word, other)));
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
