import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { fixtureRecipes } from "../../fixtures/recipes.ts";
import type { Chapter, Label, Recipe, Unit } from "../../shared/types.ts";
import { App } from "../App.tsx";
import { EditorContext, type EditorStatus } from "../auth/editor.tsx";
import { BookContext, BookReloadContext, type BookState } from "../data/book.tsx";

const chapterNames = ["Hoofdgerechten", "Soepen", "Sauzen", "Desserts", "Dranken"];
const colors = ["terracotta", "saffron", "herb", "plum", "teal"];
const modes = ["koken", "koken", "koken", "bereiden", "mixen"] as const;
const moments = ["maaltijd", "maaltijd", "erbij", "toetje", "drankje"] as const;

export const recipes: Recipe[] = fixtureRecipes.map((recipe, index) => ({
  ...recipe,
  stepLinks: recipe.stepLinks ?? [],
  sourceUrl: recipe.sourceUrl ?? null,
  position: recipe.number ?? index + 1,
  id: index + 1,
  photoSource: null,
  updatedAt: "2026-12-12T00:00:00.000Z",
}));

export const chapters: Chapter[] = chapterNames.map((name, index) => {
  const slug = name.toLowerCase();
  return {
    id: index + 1,
    slug,
    name,
    color: colors[index] ?? "terracotta",
    mode: modes[index] ?? "bereiden",
    moment: moments[index] ?? "maaltijd",
    position: index + 1,
    recipeCount: recipes.filter((recipe) => recipe.chapter === slug).length,
  };
});

export const labels: Label[] = [
  ["groenten", "Groenten", "leaf"],
  ["vlees", "Vlees", "beef"],
  ["vegan", "Vegan", "sprout"],
  ["mager", "Mager", "feather"],
  ["tijdrovend", "Tijdrovend", "timer"],
  ["alcoholvrij", "Alcoholvrij", "wine-off"],
].map(([slug = "", name = "", icon = ""], index) => ({
  id: index + 1,
  slug,
  name,
  icon,
  position: index + 1,
  allowsPossible: slug === "vegan" || slug === "alcoholvrij",
}));

export interface RenderOptions {
  editor?: EditorStatus;
  requestEdit?: (path: string) => void;
  reload?: () => Promise<void>;
  firstName?: string | null;
}

// The seed of migration 0007, with usage counted from the fixtures.
const seed: [string, string, Unit["kind"]][] = [
  ["g", "g", "gewicht"],
  ["el", "el", "volume"],
  ["tl", "tl", "volume"],
  ["ml", "ml", "volume"],
  ["stuk", "stuks", "stuk"],
  ["bol", "bollen", "stuk"],
  ["teen", "tenen", "stuk"],
  ["kg", "kg", "gewicht"],
  ["l", "l", "volume"],
  ["cm", "cm", null],
  ["blik", "blikken", "stuk"],
  ["pot", "potten", "stuk"],
  ["zak", "zakken", "stuk"],
  ["pak", "pakken", "stuk"],
  ["plak", "plakken", "stuk"],
  ["bosje", "bosjes", "stuk"],
  ["stengel", "stengels", "stuk"],
  ["takje", "takjes", "stuk"],
  ["blad", "blaadjes", "stuk"],
  ["stronk", "stronken", "stuk"],
  ["scheut", "scheuten", null],
  ["snuf", "snuf", null],
  ["glas", "glazen", null],
  ["fles", "flessen", null],
  ["kom", "kommen", null],
  ["hand", "handen", null],
];

export const units: Unit[] = seed.map(([name, plural, kind], index) => ({
  id: index + 1,
  name,
  plural,
  kind,
  position: index + 1,
  usage: recipes
    .flatMap((recipe) => recipe.ingredientGroups.flatMap((group) => group.ingredients))
    .filter((ingredient) => ingredient.unit === name).length,
}));

export function renderApp(
  path = "/",
  state: BookState = { status: "ready", chapters, labels, units, recipes },
  {
    editor = "anonymous",
    requestEdit = () => {},
    reload = async () => {},
    firstName = null,
  }: RenderOptions = {},
) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <BookContext value={state}>
        <BookReloadContext value={reload}>
          <EditorContext value={{ status: editor, requestEdit, firstName }}>
            <App />
          </EditorContext>
        </BookReloadContext>
      </BookContext>
    </MemoryRouter>,
  );
}

/** The fixtures with the linzencurry's spinach row linked to the kruidenyoghurtsaus (TASK-90). */
export const linkedRecipes: Recipe[] = recipes.map((recipe) =>
  recipe.slug === "linzencurry"
    ? {
        ...recipe,
        ingredientGroups: recipe.ingredientGroups.map((group, index) =>
          index === 0
            ? {
                ...group,
                ingredients: group.ingredients.map((row, rowIndex) =>
                  rowIndex === 0 ? { ...row, recipe: "kruidenyoghurtsaus" } : row,
                ),
              }
            : group,
        ),
      }
    : recipe,
);
