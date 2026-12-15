import type { Ingredient, Recipe, StepLink } from "../../shared/types.ts";
import { normalize } from "../lib/filter.ts";

export interface IngredientRef {
  /** Stable within a recipe: group and row index. */
  key: string;
  ingredient: Ingredient;
  group: string | null;
}

export function ingredientRefs(recipe: Recipe): IngredientRef[] {
  return recipe.ingredientGroups.flatMap((group, groupIndex) =>
    group.ingredients.map((ingredient, index) => ({
      key: `${groupIndex}-${index}`,
      ingredient,
      group: group.name,
    })),
  );
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** How an ingredient is packed or prepared, after its name: "tomaten in blik". */
const packing = /\s+(in blik|uit blik|uit (de )?pot|zonder pit(ten)?|uitgelekt)$/;

/** The name as a step would say it: no brackets, no packing, no apostrophe plural. */
function core(name: string): string {
  return normalize(name)
    .replace(/[’']s\b/g, "")
    .replace(/\(.*?\)/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(packing, "");
}

/** Plurals that are not just an ending: tomaat and tomaten, noot and noten, ei and eieren. */
function irregular(word: string): string[] {
  if (word === "ei") return ["eieren"];
  if (word === "eieren") return ["ei"];
  const single = /^(.*[^aeiou])([aeou])([^aeiouwj])en$/.exec(word);
  if (single) return [`${single[1]}${single[2]}${single[2]}${single[3]}`];
  const double = /^(.*[^aeiou])([aeou])\2([^aeiouwj])$/.exec(word);
  if (double) return [`${double[1]}${double[2]}${double[3]}en`];
  return [];
}

/** Forms of an ingredient name to look for in a step: the name, and without a plural ending. */
function candidates(name: string): string[] {
  const full = core(name);
  const words = full.split(/\s+/).filter(Boolean);
  const last = words.at(-1) ?? "";
  const forms = new Set([full]);
  if (last.length >= 2) forms.add(last);
  for (const form of [...forms]) {
    for (const ending of ["en", "s", "n"]) {
      if (form.endsWith(ending) && form.length - ending.length >= 2) {
        forms.add(form.slice(0, -ending.length));
      }
    }
  }
  // After the endings, so "peren" never turns into "per".
  for (const form of [full, last]) {
    for (const other of irregular(form)) forms.add(other);
  }
  return [...forms];
}

const mentions = (text: string, form: string) =>
  new RegExp(`(^|[^a-z])${escapeRegExp(form)}(en|n|s|e)?([^a-z]|$)`).test(text);

/**
 * Head words that do not point at the ingredient: too general ("pasta" in "misopasta" is not the
 * pasta) or an ordinary word that a name happens to end in ("ander" in "koriander").
 */
const genericHeads = new Set([
  "pasta",
  "saus",
  "sap",
  "mix",
  "poeder",
  "water",
  "appel",
  "appels",
  "ander",
  "even",
  "over",
  "onder",
  "rest",
  "deel",
  "door",
]);

/** Three-letter heads are usually just letters ("ten" in "pistachenoten"); these few are food. */
const shortHeads = new Set(["vis", "kip", "ham"]);

const lastWord = (name: string) =>
  normalize(name)
    .replace(/\(.*?\)/g, " ")
    .split(/[^a-z]+/)
    .filter(Boolean)
    .at(-1) ?? "";

/**
 * Dutch compounds end in the word they are about: "roomboter" is butter, "witvis" is fish. These
 * are the possible head words of a name's last word, from long to short, each at least four
 * letters (or a known three-letter one) with at least three in front of it. Which one is a real word shows when a step uses it.
 */
function heads(name: string): string[] {
  const word = lastWord(name);
  const found: string[] = [];
  for (let start = 3; word.length - start >= 3; start++) {
    const head = word.slice(start);
    if (head.length === 3 ? shortHeads.has(head) : !genericHeads.has(head)) found.push(head);
  }
  return found;
}

/** Compounds in a step that end in the word: "tuinerwten" for "erwten". */
function compoundsWith(text: string, word: string): string[] {
  const pattern = new RegExp(
    `(?:^|[^a-z])([a-z]{3,}${escapeRegExp(word)}(?:en|n|s|e)?)(?=[^a-z]|$)`,
    "g",
  );
  return [...text.matchAll(pattern)].map((match) => match[1] ?? "");
}

/** The word a group is known by: "marinade" for "Voor de marinade". */
function groupWord(name: string | null): string | null {
  const last =
    normalize(name ?? "")
      .split(/\s+/)
      .at(-1) ?? "";
  return last.length >= 4 ? last : null;
}

/**
 * "Meng alles behalve de bacon", "zonder olie of boter", "(behalve kasuri methi)": what follows
 * behalve or zonder is not used in the step. The exception runs to the next punctuation mark or
 * "en", which starts the next part of the sentence ("zonder boter en bak de vis").
 */
const exception = /\b(?:behalve|zonder)\b.*?(?=[.,;:!?()]|\sen\s|$)/g;

/** The step without its exceptions, and the exceptions on their own. */
function splitExceptions(step: string): { text: string; excepted: string } {
  const text = normalize(step);
  return {
    text: text.replace(exception, " "),
    excepted: (text.match(exception) ?? []).join(" | "),
  };
}

/**
 * Ingredients that a step mentions by name, such as "kikkererwten" in "Voeg de kikkererwten toe".
 * Plural and singular count as the same word ("ui" and "uien"). A step that names a group
 * ("de marinade") needs everything in that group.
 * Whatever follows behalve or zonder does not count.
 */
export function ingredientsForStep(step: string, refs: IngredientRef[]): IngredientRef[] {
  return linkedIn(splitExceptions(step).text, refs);
}

function linkedIn(text: string, refs: IngredientRef[]): IngredientRef[] {
  const forms = refs.map((ref) => candidates(ref.ingredient.name));
  const direct = refs.map((_, index) => (forms[index] ?? []).some((form) => mentions(text, form)));
  // A compound only counts when it points at one ingredient: with both "olie" and "sesamolie",
  // "olie" in a step is the plain oil, and "sesamolie" in a step is the sesame oil.
  const named = (word: string, except: number) =>
    forms.some(
      (list, index) =>
        index !== except &&
        list.some((form) => form === word || `${form}en` === word || `${form}s` === word),
    );
  const headOwners = new Map<string, number>();
  for (const ref of refs) {
    for (const head of new Set(heads(ref.ingredient.name))) {
      headOwners.set(head, (headOwners.get(head) ?? 0) + 1);
    }
  }
  return refs.filter((ref, index) => {
    const word = groupWord(ref.group);
    if ((word !== null && mentions(text, word)) || direct[index]) return true;
    const byHead = heads(ref.ingredient.name).some(
      (head) => headOwners.get(head) === 1 && !named(head, index) && mentions(text, head),
    );
    if (byHead) return true;
    const last = lastWord(ref.ingredient.name);
    if (last.length < 4) return false;
    return compoundsWith(text, last).some((compound) => !named(compound, index));
  });
}

/**
 * A step that adds "the other ingredients", all of them or the rest, without naming them:
 * "Voeg de andere ingrediënten toe", "Meng alles", "Voeg de rest toe". "De rest van de room" is
 * about the room, and "de ingrediënten voor de vulling" is about a group (see groupWord).
 */
const collective =
  /\b(alle|andere|overige|resterende)\s+ingredienten\b|\bde rest van de ingredienten\b|\bde ingredienten\b(?!\s+voor\b)|\balles\b|\bde rest\b(?!\s+van\b)/;

const dryStep = /\bdroge\s+ingredienten\b/;
const wetStep = /\bnatte\s+ingredienten\b/;

/**
 * What counts as dry or wet in baking, by the last word of the name; a compound counts by its
 * end ("basterdsuiker", "roomboter"). Anything else is left out of a dry or wet step.
 */
const dryWords = [
  "bloem",
  "meel",
  "bakmeel",
  "suiker",
  "bakpoeder",
  "zout",
  "cacao",
  "cacaopoeder",
  "maizena",
  "havermout",
  "kaneel",
  "nootmuskaat",
  "gist",
  "baksoda",
  "kokosrasp",
];
const wetWords = [
  "melk",
  "ei",
  "eieren",
  "eidooiers",
  "boter",
  "olie",
  "water",
  "yoghurt",
  "room",
  "kwark",
  "honing",
  "extract",
];

function isKind(ref: IngredientRef, words: string[]): boolean {
  const word = lastWord(ref.ingredient.name);
  return words.some((kind) => word === kind || (kind.length >= 4 && word.endsWith(kind)));
}

/** The single step that matches, or undefined when none or more than one does. */
function onlyStep(steps: string[], pattern: RegExp): number | undefined {
  const found = steps.flatMap((step, index) => (pattern.test(normalize(step)) ? [index] : []));
  return found.length === 1 ? found[0] : undefined;
}

/**
 * The ingredients for every step of a recipe. A step about "the dry ingredients" gets the dry
 * ones that no step names, and one about "the wet ingredients" the wet ones. Then a step that
 * adds "the other ingredients" (or "alles", or "de rest") gets everything still unnamed. Each of
 * these only works when exactly one step says it: with more, it is unclear which gets what, so
 * none of them gets more.
 */
export function ingredientsForSteps(
  steps: string[],
  refs: IngredientRef[],
  links: StepLink[] = [],
): IngredientRef[][] {
  const perStep = steps.map((step) => ingredientsForStep(step, refs));
  // Links set by hand or by an AI suggestion go first: an ingredient with any of them is in
  // exactly those steps, and the steps about the other ingredients leave it alone.
  const explicit = new Map<string, Set<number>>();
  for (const link of links) {
    const ref = refs[link.ingredient];
    if (!ref || link.step >= steps.length) continue;
    explicit.set(ref.key, (explicit.get(ref.key) ?? new Set()).add(link.step));
  }
  if (explicit.size > 0) {
    steps.forEach((_, index) => {
      const own = new Set((perStep[index] ?? []).map((ref) => ref.key));
      perStep[index] = refs.filter((ref) => {
        const linked = explicit.get(ref.key);
        return linked ? linked.has(index) : own.has(ref.key);
      });
    });
  }
  const give = (index: number | undefined, wanted: (ref: IngredientRef) => boolean) => {
    if (index === undefined) return;
    const named = new Set(perStep.flat().map((ref) => ref.key));
    const own = new Set((perStep[index] ?? []).map((ref) => ref.key));
    const { excepted } = splitExceptions(steps[index] ?? "");
    const left = new Set(excepted ? linkedIn(excepted, refs).map((ref) => ref.key) : []);
    perStep[index] = refs.filter(
      (ref) => own.has(ref.key) || (!named.has(ref.key) && !left.has(ref.key) && wanted(ref)),
    );
  };
  give(onlyStep(steps, dryStep), (ref) => isKind(ref, dryWords));
  give(onlyStep(steps, wetStep), (ref) => isKind(ref, wetWords));
  give(onlyStep(steps, collective), () => true);
  return perStep;
}
