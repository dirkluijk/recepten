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

/** Where each old step went: kept steps, and a changed step at the place of its new text. */
function stepMoves(before: string[], after: string[]): Map<number, number> {
  const moves = new Map<number, number>();
  const edits = sequence(before, after);
  let index = 0;
  while (index < edits.length) {
    const edit = edits[index] as Edit;
    if (edit.type === "same") {
      moves.set(edit.old, edit.now);
      index++;
      continue;
    }
    const removed: Edit[] = [];
    const added: Edit[] = [];
    while (index < edits.length && edits[index]?.type !== "same") {
      const next = edits[index++] as Edit;
      (next.type === "removed" ? removed : added).push(next);
    }
    for (let k = 0; k < Math.min(removed.length, added.length); k++) {
      moves.set((removed[k] as Edit).old, (added[k] as Edit).now);
    }
  }
  return moves;
}

/**
 * Links from steps to ingredients that came and went. A link of a step that moved because another
 * step came or went is the same link; rows are matched by name and group.
 */
function linkLines(before: RecipeInput, after: RecipeInput): string[] {
  const rows = (recipe: RecipeInput) =>
    recipe.ingredientGroups.flatMap((group) =>
      group.ingredients.map((row) => (group.name ? `${row.name} (${group.name})` : row.name)),
    );
  const moves = stepMoves(before.steps, after.steps);
  const keyed = (recipe: RecipeInput, step: (index: number) => string) => {
    const names = rows(recipe);
    return new Map(
      (recipe.stepLinks ?? []).map((link) => [
        `${step(link.step)} ${names[link.ingredient] ?? "?"}`,
        { link, name: names[link.ingredient] ?? "?" },
      ]),
    );
  };
  const was = keyed(before, (index) => {
    const now = moves.get(index);
    return now === undefined ? `gone-${index}` : String(now);
  });
  const now = keyed(after, String);
  return [
    ...[...now]
      .filter(([key]) => !was.has(key))
      .map(
        ([, { link, name }]) =>
          `Koppeling erbij: stap ${link.step + 1} gebruikt ${name}${link.source === "ai" ? " (AI)" : ""}`,
      ),
    ...[...was]
      .filter(([key]) => !now.has(key))
      .map(([, { link, name }]) => `Koppeling weg: stap ${link.step + 1} gebruikt ${name}`),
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
