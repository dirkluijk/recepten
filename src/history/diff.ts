import type { Ingredient, RecipeInput, Servings } from "../../shared/types.ts";

export interface Names {
  chapter: (slug: string) => string;
  label: (slug: string) => string;
}

const quoted = (text: string) => `“${text}”`;

function servingsText(servings: Servings | null): string {
  if (!servings) return "geen";
  return servings.max === null ? String(servings.min) : `${servings.min}-${servings.max}`;
}

/** The exact amount, not rounded like the recipe page does, so every change shows. */
function exactAmount(min: number, max: number | null): string {
  const number = (value: number) => String(value).replace(".", ",");
  return max === null || max === min ? number(min) : `${number(min)}-${number(max)}`;
}

function ingredientText(ingredient: Ingredient): string {
  const amount = ingredient.amount
    ? exactAmount(ingredient.amount.min, ingredient.amount.max)
    : null;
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

type Edit = { type: "same" | "removed" | "added"; text: string; old: number; now: number };

/** A longest-common-subsequence diff of two lists, so an inserted step does not move the rest. */
function sequence(before: string[], after: string[]): Edit[] {
  const lengths = before.map(() => after.map(() => 0));
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      const row = lengths[i] as number[];
      row[j] =
        before[i] === after[j]
          ? (lengths[i + 1]?.[j + 1] ?? 0) + 1
          : Math.max(lengths[i + 1]?.[j] ?? 0, row[j + 1] ?? 0);
    }
  }
  const edits: Edit[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && before[i] === after[j]) {
      edits.push({ type: "same", text: before[i] ?? "", old: i++, now: j++ });
    } else if (
      j < after.length &&
      (i >= before.length || (lengths[i]?.[j + 1] ?? 0) >= (lengths[i + 1]?.[j] ?? 0))
    ) {
      edits.push({ type: "added", text: after[j] ?? "", old: i, now: j++ });
    } else {
      edits.push({ type: "removed", text: before[i] ?? "", old: i++, now: j });
    }
  }
  return edits;
}

/** Steps that came, went or changed: a removed step right next to an added one is a change. */
function stepLines(before: string[], after: string[]): string[] {
  const lines: string[] = [];
  const edits = sequence(before, after);
  let index = 0;
  while (index < edits.length) {
    const removed: Edit[] = [];
    const added: Edit[] = [];
    while (index < edits.length && edits[index]?.type !== "same") {
      const edit = edits[index++] as Edit;
      (edit.type === "removed" ? removed : added).push(edit);
    }
    const changed = Math.min(removed.length, added.length);
    for (let k = 0; k < changed; k++) {
      const was = removed[k] as Edit;
      const now = added[k] as Edit;
      lines.push(`Stap ${now.now + 1} aangepast: ${quoted(was.text)} werd ${quoted(now.text)}`);
    }
    for (const edit of added.slice(changed)) lines.push(`Stap ${edit.now + 1} erbij: ${edit.text}`);
    for (const edit of removed.slice(changed)) lines.push(`Stap ${edit.old + 1} weg: ${edit.text}`);
    if (index < edits.length) index++;
  }
  return lines;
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
/** Links from steps to ingredients, by step number and ingredient name, so moved rows match. */
function linkLines(before: RecipeInput, after: RecipeInput): string[] {
  const described = (recipe: RecipeInput) => {
    const names = recipe.ingredientGroups.flatMap((group) =>
      group.ingredients.map((row) => row.name),
    );
    return new Map(
      (recipe.stepLinks ?? []).map((link) => [
        `stap ${link.step + 1} gebruikt ${names[link.ingredient] ?? "?"}`,
        link.source,
      ]),
    );
  };
  const was = described(before);
  const now = described(after);
  return [
    ...[...now]
      .filter(([text]) => !was.has(text))
      .map(([text, source]) => `Koppeling erbij: ${text}${source === "ai" ? " (AI)" : ""}`),
    ...[...was].filter(([text]) => !now.has(text)).map(([text]) => `Koppeling weg: ${text}`),
  ];
}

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

  lines.push(...stepLines(before.steps, after.steps));

  lines.push(...linkLines(before, after));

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
