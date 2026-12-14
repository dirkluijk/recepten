import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RecipeVersion } from "../../shared/types.ts";
import { recipes, renderApp } from "../test/render.tsx";

const current = recipes.find((recipe) => recipe.slug === "linzencurry");
if (!current) throw new Error("fixture linzencurry missing");
const { id: _, updatedAt: __, photoSource: ___, ...snapshot } = current;

const versions: RecipeVersion[] = [
  {
    id: 3,
    kind: "edit",
    createdAt: "2026-12-14T09:31:00.000Z",
    by: "Mira",
    recipe: {
      ...snapshot,
      title: "Linzencurry met kokos",
      steps: [...snapshot.steps, "Serveer met rijst."],
    },
  },
  {
    id: 2,
    kind: "edit",
    createdAt: "2026-12-13T18:05:00.000Z",
    by: "Sam",
    recipe: snapshot,
  },
  { id: 1, kind: "baseline", createdAt: "2026-12-13T18:05:00.000Z", by: null, recipe: snapshot },
];

function serve(list: RecipeVersion[] | number) {
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    urls.push(url);
    if (typeof list === "number") return Response.json({ error: "x" }, { status: list });
    return Response.json(list);
  });
  return urls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("RecipeHistoryPage", () => {
  it("lists the versions newest first with who and what changed", async () => {
    const urls = serve(versions);
    renderApp("/recept/linzencurry/geschiedenis", undefined, { editor: "editor" });

    expect(await screen.findByRole("heading", { level: 1, name: "Geschiedenis" })).toBeDefined();
    const items = await screen.findAllByRole("listitem", { name: /Aangepast|Zo stond/ });
    expect(items).toHaveLength(3);
    expect(items[0]?.textContent).toContain("ma 14 dec, 10:31");
    expect(items[0]?.textContent).toContain("Mira");
    expect(
      within(items[0] as HTMLElement)
        .getAllByRole("listitem")
        .map((line) => line.textContent),
    ).toEqual([
      "Titel: “Linzencurry” werd “Linzencurry met kokos”",
      `Stap ${snapshot.steps.length + 1} erbij: Serveer met rijst.`,
    ]);
    expect(items[1]?.textContent).toContain("Geen zichtbare wijziging");
    expect(items[2]?.textContent).toContain("Zo stond het recept er voor de eerste wijziging");
    expect(urls).toEqual(["/api/edit/recipes/linzencurry/versions"]);
  });

  it("says when there is no history yet", async () => {
    serve([]);
    renderApp("/recept/linzencurry/geschiedenis", undefined, { editor: "editor" });

    expect(await screen.findByText(/Nog geen geschiedenis/)).toBeDefined();
  });

  it("asks visitors to log in and loads nothing", async () => {
    const urls = serve(versions);
    const requestEdit = vi.fn();
    renderApp("/recept/linzencurry/geschiedenis", undefined, { editor: "anonymous", requestEdit });

    await userEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(requestEdit).toHaveBeenCalledWith("/recept/linzencurry/geschiedenis");
    expect(urls).toEqual([]);
  });

  it("links to the history from the recipe page for editors only", () => {
    serve([]);
    const view = renderApp("/recept/linzencurry", undefined, { editor: "editor" });
    expect(screen.getByRole("link", { name: "Geschiedenis" }).getAttribute("href")).toBe(
      "/recept/linzencurry/geschiedenis",
    );
    view.unmount();

    renderApp("/recept/linzencurry");
    expect(screen.queryByRole("link", { name: "Geschiedenis" })).toBeNull();
  });
});
