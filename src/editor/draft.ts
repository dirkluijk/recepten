import type { RecipeBody } from "../../shared/schema.ts";
import type { Label, Recipe, Unit } from "../../shared/types.ts";
import { resolveUnit } from "../lib/units.ts";
import { formatAmountInput, formatServingsInput, parseAmount, parseServings } from "./parse.ts";

export type LabelChoice = "no" | "yes" | "possible";

export interface DraftIngredient {
  key: string;
  amount: string;
  unit: string;
  name: string;
  note: string;
}

export interface DraftGroup {
  key: string;
  name: string;
  ingredients: DraftIngredient[];
}

export interface DraftStep {
  key: string;
  text: string;
}

/** The editor's form state: everything as typed, converted to a RecipeBody on save. */
export interface Draft {
  title: string;
  chapter: string;
  countryCode: string;
  servings: string;
  groups: DraftGroup[];
  steps: DraftStep[];
  note: string;
  labels: Record<string, LabelChoice>;
}

let counter = 0;
export const newKey = () => `k${++counter}`;

export const emptyIngredient = (): DraftIngredient => ({
  key: newKey(),
  amount: "",
  unit: "",
  name: "",
  note: "",
});

export const emptyGroup = (): DraftGroup => ({
  key: newKey(),
  name: "",
  ingredients: [emptyIngredient(), emptyIngredient()],
});

export const emptyStep = (): DraftStep => ({ key: newKey(), text: "" });

export function newDraft(chapter: string): Draft {
  return {
    title: "",
    chapter,
    countryCode: "",
    servings: "",
    groups: [emptyGroup()],
    steps: [emptyStep()],
    note: "",
    labels: {},
  };
}

export function recipeToDraft(recipe: Recipe): Draft {
  return {
    title: recipe.title,
    chapter: recipe.chapter,
    countryCode: recipe.countryCode ?? "",
    servings: formatServingsInput(recipe.servings),
    groups: recipe.ingredientGroups.map((group) => ({
      key: newKey(),
      name: group.name ?? "",
      ingredients: group.ingredients.map((ingredient) => ({
        key: newKey(),
        amount: formatAmountInput(ingredient.amount),
        unit: ingredient.unit ?? "",
        name: ingredient.name,
        note: ingredient.note ?? "",
      })),
    })),
    steps: recipe.steps.map((text) => ({ key: newKey(), text })),
    note: recipe.note ?? "",
    labels: Object.fromEntries(
      recipe.labels.map((label) => [label.slug, label.possible ? "possible" : "yes"]),
    ),
  };
}

const orNull = (text: string) => text.trim() || null;

/**
 * Turns the form into what the API takes. Empty rows, steps and groups are dropped. Throws an
 * error with a Dutch message for input the editor should correct.
 */
export function draftToBody(draft: Draft, labels: Label[], units: Unit[]): RecipeBody {
  const title = draft.title.trim();
  if (!title) throw new Error("Geef het recept een naam.");

  const ingredientGroups = draft.groups
    .map((group) => ({
      name: orNull(group.name),
      ingredients: group.ingredients
        .filter((row) => row.name.trim() || row.amount.trim())
        .map((row) => {
          if (!row.name.trim()) {
            throw new Error(`Bij de hoeveelheid ${row.amount.trim()} ontbreekt het ingrediënt.`);
          }
          const amount = parseAmount(row.amount);
          const unit = amount ? resolveUnit(row.unit, units) : null;
          if (unit === undefined) {
            throw new Error(
              `Onbekende eenheid "${row.unit.trim()}" bij ${row.name.trim()}. Kies er een uit de lijst of voeg hem toe in Beheer.`,
            );
          }
          return {
            amount,
            unit,
            name: row.name.trim(),
            note: orNull(row.note),
          };
        }),
    }))
    .filter((group) => group.ingredients.length > 0);

  return {
    title,
    chapter: draft.chapter,
    countryCode: orNull(draft.countryCode),
    servings: parseServings(draft.servings),
    labels: labels.flatMap((label) => {
      const choice = draft.labels[label.slug] ?? "no";
      if (choice === "no") return [];
      return [{ slug: label.slug, possible: choice === "possible" && label.allowsPossible }];
    }),
    ingredientGroups:
      ingredientGroups.length > 0 ? ingredientGroups : [{ name: null, ingredients: [] }],
    steps: draft.steps.map((step) => step.text.trim()).filter(Boolean),
    note: orNull(draft.note),
  };
}
