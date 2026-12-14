import type { Ingredient, RecipeInput, Servings } from "../../shared/types.ts";
import { formatAmount } from "../lib/amount.ts";

export interface Names {
  chapter: (slug: string) => string;
  label: (slug: string) => string;
}

const quoted = (text: string) => `“${text}”`;

function servingsText(servings: Servings | null): string {
  if (!servings) return "geen";
  return servings.max === null ? String(servings.min) : `${servings.min}-${servings.max}`;
}

function ingredientText(ingredient: Ingredient): string {
  const amount = ingredient.amount ? formatAmount(ingredient.amount, ingredient.unit) : null;
  const words = [amount, ingredient.unit, ingredient.name].filter(Boolean).join(" ");
  return ingredient.note ? `${words}, ${ingredient.note}` : words;
}

function ingredientLines(recipe: RecipeInput): string[] {
  return recipe.ingredientGroups.flatMap((group) =>
    group.ingredients.map((ingredient) => {
      const text = ingredientText(ingredient);
      return group.name ? `${text} (${group.name})` : text;
    }),
  );
}

/** "Label erbij: Vegan" or "Label weg: Vlees"; a label that became "mogelijk" or stopped being so. */
function labelLines(before: RecipeInput, after: RecipeInput, names: Names): string[] {
  const text = (label: { slug: string; possible: boolean }) =>
    `${names.label(label.slug)}${label.possible ? " (mogelijk)" : ""}`;
  const was = new Set(before.labels.map(text));
  const now = new Set(after.labels.map(text));
  return [
    ...[...now].filter((label) => !was.has(label)).map((label) => `Label erbij: ${label}`),
    ...[...was].filter((label) => !now.has(label)).map((label) => `Label weg: ${label}`),
  ];
}

/** What changed between two versions of a recipe, one line per change, in plain Dutch. */
export function describeChanges(before: RecipeInput, after: RecipeInput, names: Names): string[] {
  const lines: string[] = [];
  if (before.title !== after.title) {
    lines.push(`Titel: ${quoted(before.title)} werd ${quoted(after.title)}`);
  }
  if (before.chapter !== after.chapter) {
    lines.push(`Hoofdstuk: ${names.chapter(before.chapter)} werd ${names.chapter(after.chapter)}`);
  }
  if (before.countryCode !== after.countryCode) {
    lines.push(
      !after.countryCode
        ? `Land: ${before.countryCode} weg`
        : !before.countryCode
          ? `Land erbij: ${after.countryCode}`
          : `Land: ${before.countryCode} werd ${after.countryCode}`,
    );
  }
  if (servingsText(before.servings) !== servingsText(after.servings)) {
    lines.push(`Personen: ${servingsText(before.servings)} werd ${servingsText(after.servings)}`);
  }
  lines.push(...labelLines(before, after, names));

  const was = ingredientLines(before);
  const now = ingredientLines(after);
  const remaining = [...was];
  const added: string[] = [];
  for (const line of now) {
    const index = remaining.indexOf(line);
    if (index >= 0) remaining.splice(index, 1);
    else added.push(line);
  }
  lines.push(...added.map((line) => `Ingrediënt erbij: ${line}`));
  lines.push(...remaining.map((line) => `Ingrediënt weg: ${line}`));

  const steps = Math.max(before.steps.length, after.steps.length);
  for (let index = 0; index < steps; index++) {
    const old = before.steps[index];
    const step = after.steps[index];
    if (old === step) continue;
    if (old === undefined) lines.push(`Stap ${index + 1} erbij: ${step}`);
    else if (step === undefined) lines.push(`Stap ${index + 1} weg: ${old}`);
    else lines.push(`Stap ${index + 1} aangepast: ${step}`);
  }

  if (before.note !== after.note) {
    lines.push(
      !after.note
        ? "Tip weg"
        : !before.note
          ? `Tip erbij: ${after.note}`
          : `Tip aangepast: ${after.note}`,
    );
  }
  if (before.photoKey !== after.photoKey) {
    lines.push(!after.photoKey ? "Foto weg" : !before.photoKey ? "Foto erbij" : "Andere foto");
  }
  return lines;
}
