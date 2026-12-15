import type { RecipeBody } from "../../shared/schema.ts";
import type { Label, Recipe, StepLink, Unit } from "../../shared/types.ts";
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

/** A link between a step and an ingredient row, by their keys, so it moves along with them. */
export interface DraftLink {
  step: string;
  ingredient: string;
  source: StepLink["source"];
}

/** The editor's form state: everything as typed, converted to a RecipeBody on save. */
export interface Draft {
  title: string;
  chapter: string;
  countryCode: string;
  servings: string;
  groups: DraftGroup[];
  steps: DraftStep[];
  links: DraftLink[];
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
    links: [],
    note: "",
    labels: {},
  };
}

export function recipeToDraft(recipe: Recipe): Draft {
  const groups = recipe.ingredientGroups.map((group) => ({
    key: newKey(),
    name: group.name ?? "",
    ingredients: group.ingredients.map((ingredient) => ({
      key: newKey(),
      amount: formatAmountInput(ingredient.amount),
      unit: ingredient.unit ?? "",
      name: ingredient.name,
      note: ingredient.note ?? "",
    })),
  }));
  const steps = recipe.steps.map((text) => ({ key: newKey(), text }));
  const rows = groups.flatMap((group) => group.ingredients);
  return {
    title: recipe.title,
    chapter: recipe.chapter,
    countryCode: recipe.countryCode ?? "",
    servings: formatServingsInput(recipe.servings),
    groups,
    steps,
    links: recipe.stepLinks.flatMap((link) => {
      const step = steps[link.step];
      const row = rows[link.ingredient];
      return step && row ? [{ step: step.key, ingredient: row.key, source: link.source }] : [];
    }),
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

  const keptRows: string[] = [];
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
            key: row.key,
            amount,
            unit,
            name: row.name.trim(),
            note: orNull(row.note),
          };
        }),
    }))
    .filter((group) => group.ingredients.length > 0)
    .map((group) => ({
      name: group.name,
      ingredients: group.ingredients.map(({ key, ...ingredient }) => {
        keptRows.push(key);
        return ingredient;
      }),
    }));
  const keptSteps = draft.steps.filter((step) => step.text.trim());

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
    steps: keptSteps.map((step) => step.text.trim()),
    // Links to a row or step that is gone or empty go with it.
    stepLinks: draft.links
      .flatMap((link) => {
        const step = keptSteps.findIndex((candidate) => candidate.key === link.step);
        const ingredient = keptRows.indexOf(link.ingredient);
        return step >= 0 && ingredient >= 0 ? [{ step, ingredient, source: link.source }] : [];
      })
      .sort((a, b) => a.step - b.step || a.ingredient - b.ingredient),
    note: orNull(draft.note),
  };
}
