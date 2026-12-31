import type { RecipeBody } from "../../shared/schema.ts";
import type { ImportedRecipe, Label, Recipe, StepLink, Unit } from "../../shared/types.ts";
import { type IngredientRef, ingredientsForSteps } from "../cook/match.ts";
import { resolveUnit } from "../lib/units.ts";
import { formatAmountInput, formatServingsInput, parseAmount, parseServings } from "./parse.ts";

export type LabelChoice = "no" | "yes" | "possible";

export interface DraftIngredient {
  key: string;
  amount: string;
  unit: string;
  name: string;
  note: string;
  /** From a link: the page's line, when the unit or amount needs the editor's eye. */
  check?: string;
  /** The slug of another recipe this row is (TASK-90). */
  recipe?: string;
  /** "buy" when that recipe is bought ready-made (TASK-99); absent means made. */
  recipeMode?: "buy";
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
  sourceUrl: string;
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
    sourceUrl: "",
  };
}

/** A recipe read from a link: one group of rows, its steps, and the page as its source. */
export function importedToDraft(imported: ImportedRecipe, chapter: string): Draft {
  return {
    ...newDraft(chapter),
    title: imported.title,
    servings: formatServingsInput(imported.servings),
    groups: [
      {
        key: newKey(),
        name: "",
        ingredients: imported.ingredients.map((ingredient) => ({
          key: newKey(),
          amount: formatAmountInput(ingredient.amount),
          unit: ingredient.unit ?? "",
          name: ingredient.name,
          note: ingredient.note ?? "",
          ...(ingredient.check ? { check: ingredient.check } : {}),
        })),
      },
    ],
    steps: imported.steps.map((text) => ({ key: newKey(), text })),
    sourceUrl: imported.sourceUrl,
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
      ...(ingredient.recipe ? { recipe: ingredient.recipe } : {}),
      ...(ingredient.recipe && ingredient.recipeMode === "buy"
        ? { recipeMode: "buy" as const }
        : {}),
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
    sourceUrl: recipe.sourceUrl ?? "",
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
            ...(row.recipe ? { recipe: row.recipe } : {}),
            ...(row.recipe && row.recipeMode === "buy" ? { recipeMode: "buy" as const } : {}),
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
    sourceUrl: orNull(draft.sourceUrl),
  };
}

/** How a row is in a step: linked by hand, by AI, or automatically by the cook mode matcher. */
export type LinkKind = StepLink["source"] | "auto";

/** The named rows of the draft, as the cook mode matcher takes them. */
function draftRefs(draft: Draft): IngredientRef[] {
  return draft.groups.flatMap((group) =>
    group.ingredients
      .filter((row) => row.name.trim())
      .map((row) => ({
        key: row.key,
        ingredient: { amount: null, unit: null, name: row.name.trim(), note: null },
        group: group.name.trim() || null,
      })),
  );
}

/**
 * What cook mode will show per step, as the draft stands: by step key, the row keys with how they
 * are linked. Also the named rows that no step uses.
 */
export function stepIngredients(draft: Draft): {
  perStep: Map<string, Map<string, LinkKind>>;
  unused: string[];
} {
  const refs = draftRefs(draft);
  const steps = draft.steps.filter((step) => step.text.trim());
  const stepIndex = new Map(steps.map((step, index) => [step.key, index]));
  const refIndex = new Map(refs.map((ref, index) => [ref.key, index]));
  const sources = new Map(
    draft.links.map((link) => [`${link.step} ${link.ingredient}`, link.source]),
  );
  const links = draft.links.flatMap((link) => {
    const step = stepIndex.get(link.step);
    const ingredient = refIndex.get(link.ingredient);
    return step === undefined || ingredient === undefined
      ? []
      : [{ step, ingredient, source: link.source }];
  });
  const linked = ingredientsForSteps(
    steps.map((step) => step.text),
    refs,
    links,
  );
  const perStep = new Map<string, Map<string, LinkKind>>();
  const used = new Set<string>();
  steps.forEach((step, index) => {
    const rows = new Map<string, LinkKind>();
    for (const ref of linked[index] ?? []) {
      rows.set(ref.key, sources.get(`${step.key} ${ref.key}`) ?? "auto");
      used.add(ref.key);
    }
    perStep.set(step.key, rows);
  });
  return { perStep, unused: refs.filter((ref) => !used.has(ref.key)).map((ref) => ref.key) };
}

/**
 * Turns a row on or off in a step. A row that only had automatic links first gets those as links
 * by hand, so what the editor sees stays the same apart from this change. A link that is turned
 * on again is a link by hand, also when it came from AI before. A row without links left goes back
 * to the matcher.
 */
export function toggleLink(draft: Draft, stepKey: string, rowKey: string): DraftLink[] {
  // Links to a step that was removed or emptied no longer count, as in cook mode.
  const live = new Set(draft.steps.filter((step) => step.text.trim()).map((step) => step.key));
  const others = draft.links.filter((link) => link.ingredient !== rowKey);
  let own = draft.links.filter((link) => link.ingredient === rowKey && live.has(link.step));
  if (own.length === 0) {
    const { perStep } = stepIngredients(draft);
    own = draft.steps.flatMap((step) =>
      perStep.get(step.key)?.has(rowKey)
        ? [{ step: step.key, ingredient: rowKey, source: "manual" as const }]
        : [],
    );
  }
  const on = own.some((link) => link.step === stepKey);
  const next = on
    ? own.filter((link) => link.step !== stepKey)
    : [...own, { step: stepKey, ingredient: rowKey, source: "manual" as const }];
  const order = new Map(draft.steps.map((step, index) => [step.key, index]));
  next.sort((a, b) => (order.get(a.step) ?? 0) - (order.get(b.step) ?? 0));
  return [...others, ...next];
}

/**
 * Whether toggling a row in a step changes what that step shows. Turning off the last link of a
 * row that the step text names changes nothing: the row goes back to the matcher, which finds it
 * there again.
 */
export function toggleChanges(draft: Draft, stepKey: string, rowKey: string): boolean {
  const before = stepIngredients(draft).perStep.get(stepKey)?.has(rowKey) ?? false;
  const after = stepIngredients({ ...draft, links: toggleLink(draft, stepKey, rowKey) })
    .perStep.get(stepKey)
    ?.has(rowKey);
  return before !== (after ?? false);
}

/** What the suggest endpoint takes: named rows and steps with text, and the loose rows. */
export function suggestRequest(draft: Draft) {
  const refs = draftRefs(draft);
  const steps = draft.steps.filter((step) => step.text.trim());
  const { unused } = stepIngredients(draft);
  return {
    body: {
      ingredients: refs.map((ref) => ({ name: ref.ingredient.name, group: ref.group })),
      steps: steps.map((step) => step.text.trim()),
      loose: unused.map((key) => refs.findIndex((ref) => ref.key === key)),
    },
    rowKeys: refs.map((ref) => ref.key),
    stepKeys: steps.map((step) => step.key),
  };
}

/** Adds the suggested links as AI links, for rows that still have no link of their own. */
export function addSuggestions(
  draft: Draft,
  request: ReturnType<typeof suggestRequest>,
  links: { step: number; ingredient: number }[],
): DraftLink[] {
  const live = new Set(draft.steps.filter((step) => step.text.trim()).map((step) => step.key));
  const taken = new Set(
    draft.links.filter((link) => live.has(link.step)).map((link) => link.ingredient),
  );
  // The draft may have changed while the suggestions were on their way: only steps with text
  // and named rows that are still there count, and a pair that exists is not added again.
  const rows = new Set(
    draft.groups.flatMap((group) =>
      group.ingredients.filter((row) => row.name.trim()).map((row) => row.key),
    ),
  );
  const pairs = new Set(draft.links.map((link) => `${link.step} ${link.ingredient}`));
  const added = links.flatMap((link) => {
    const step = request.stepKeys[link.step];
    const ingredient = request.rowKeys[link.ingredient];
    if (!step || !ingredient || !live.has(step) || !rows.has(ingredient)) return [];
    if (taken.has(ingredient) || pairs.has(`${step} ${ingredient}`)) return [];
    pairs.add(`${step} ${ingredient}`);
    return [{ step, ingredient, source: "ai" as const }];
  });
  return [...draft.links, ...added];
}
