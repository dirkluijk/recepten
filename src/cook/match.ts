import type { Ingredient, Recipe } from "../../shared/types.ts";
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

/** Forms of an ingredient name to look for in a step: the name, and without a plural ending. */
function candidates(name: string): string[] {
  const full = normalize(name);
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
  return [...forms];
}

const mentions = (text: string, form: string) =>
  new RegExp(`(^|[^a-z])${escapeRegExp(form)}(en|n|s|e)?([^a-z]|$)`).test(text);

/** The word a group is known by: "marinade" for "Voor de marinade". */
function groupWord(name: string | null): string | null {
  const last =
    normalize(name ?? "")
      .split(/\s+/)
      .at(-1) ?? "";
  return last.length >= 4 ? last : null;
}

/**
 * Ingredients that a step mentions by name, such as "kikkererwten" in "Voeg de kikkererwten toe".
 * Plural and singular count as the same word ("ui" and "uien"). A step that names a group
 * ("de marinade") needs everything in that group.
 */
export function ingredientsForStep(step: string, refs: IngredientRef[]): IngredientRef[] {
  const text = normalize(step);
  return refs.filter((ref) => {
    const word = groupWord(ref.group);
    return (
      (word !== null && mentions(text, word)) ||
      candidates(ref.ingredient.name).some((form) => mentions(text, form))
    );
  });
}
