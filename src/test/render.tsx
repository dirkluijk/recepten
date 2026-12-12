import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { fixtureRecipes } from "../../fixtures/recipes.ts";
import type { Chapter, Label, Recipe } from "../../shared/types.ts";
import { App } from "../App.tsx";
import { EditorContext, type EditorStatus } from "../auth/editor.tsx";
import { BookContext, BookReloadContext, type BookState } from "../data/book.tsx";

const chapterNames = ["Hoofdgerechten", "Soepen", "Sauzen", "Desserts", "Dranken"];
const colors = ["terracotta", "saffron", "herb", "plum", "teal"];

export const recipes: Recipe[] = fixtureRecipes.map((recipe, index) => ({
  ...recipe,
  id: index + 1,
  updatedAt: "2026-12-12T00:00:00.000Z",
}));

export const chapters: Chapter[] = chapterNames.map((name, index) => {
  const slug = name.toLowerCase();
  return {
    id: index + 1,
    slug,
    name,
    color: colors[index] ?? "terracotta",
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
}

export function renderApp(
  path = "/",
  state: BookState = { status: "ready", chapters, labels, recipes },
  { editor = "anonymous", requestEdit = () => {}, reload = async () => {} }: RenderOptions = {},
) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <BookContext value={state}>
        <BookReloadContext value={reload}>
          <EditorContext value={{ status: editor, requestEdit }}>
            <App />
          </EditorContext>
        </BookReloadContext>
      </BookContext>
    </MemoryRouter>,
  );
}
