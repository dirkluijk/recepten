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
    reason: null,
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
    reason: null,
    recipe: snapshot,
  },
  {
    id: 1,
    kind: "baseline",
    createdAt: "2026-12-13T18:05:00.000Z",
    by: null,
    reason: null,
    recipe: snapshot,
  },
];

function serve(list: RecipeVersion[] | number) {
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    urls.push(`${init.method ?? "GET"} ${url}`);
    if (init.method === "POST") return Response.json({ slug: "linzencurry" });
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
    expect(urls).toEqual(["GET /api/edit/recipes/linzencurry/versions"]);
  });

  it("puts an older version back after a confirmation, not the newest", async () => {
    const urls = serve(versions);
    renderApp("/recept/linzencurry/geschiedenis", undefined, { editor: "editor" });
    const items = await screen.findAllByRole("listitem", { name: /Aangepast|Zo stond/ });

    expect(
      within(items[0] as HTMLElement).queryByRole("button", { name: "Zet deze versie terug" }),
    ).toBeNull();
    await userEvent.click(
      within(items[2] as HTMLElement).getByRole("button", { name: "Zet deze versie terug" }),
    );
    const dialog = screen.getByRole("alertdialog", { name: "Deze versie terugzetten?" });
    expect(dialog.textContent).toContain("Een foto gaat niet mee terug.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Zet terug" }));

    expect(await screen.findByText("Teruggezet")).toBeDefined();
    expect(urls).toEqual([
      "GET /api/edit/recipes/linzencurry/versions",
      "POST /api/edit/recipes/linzencurry/versions/1/restore",
      "GET /api/edit/recipes/linzencurry/versions",
    ]);
  });

  it("disables the restore buttons while a restore runs", async () => {
    let release = () => {};
    const posts: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      if (init.method !== "POST") return Response.json(versions);
      posts.push(url);
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return Response.json({ slug: "linzencurry" });
    });
    renderApp("/recept/linzencurry/geschiedenis", undefined, { editor: "editor" });
    const items = await screen.findAllByRole("listitem", { name: /Aangepast|Zo stond/ });

    await userEvent.click(
      within(items[2] as HTMLElement).getByRole("button", { name: "Zet deze versie terug" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Zet terug" }));
    for (const button of screen.getAllByRole("button", { name: "Zet deze versie terug" })) {
      expect(button).toHaveProperty("disabled", true);
    }
    release();
    expect(await screen.findByText("Teruggezet")).toBeDefined();
    expect(posts).toHaveLength(1);
    for (const button of screen.getAllByRole("button", { name: "Zet deze versie terug" })) {
      expect(button).toHaveProperty("disabled", false);
    }
  });

  it("explains a version that cannot go back", async () => {
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit = {}) =>
      init.method === "POST"
        ? Response.json({ error: "Onbekend hoofdstuk: weg" }, { status: 400 })
        : Response.json(versions),
    );
    renderApp("/recept/linzencurry/geschiedenis", undefined, { editor: "editor" });
    const items = await screen.findAllByRole("listitem", { name: /Aangepast|Zo stond/ });

    await userEvent.click(
      within(items[1] as HTMLElement).getByRole("button", { name: "Zet deze versie terug" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Zet terug" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Deze versie kan niet terug: hij past niet meer bij het receptenboek (Onbekend hoofdstuk: weg).",
    );
  });

  it("shows a later baseline, such as an import, as a change from outside the app", async () => {
    const imported: RecipeVersion = {
      id: 4,
      kind: "baseline",
      createdAt: "2026-12-14T10:00:00.000Z",
      by: null,
      reason: null,
      recipe: { ...snapshot, title: "Linzencurry uit het boek" },
    };
    serve([imported, ...versions]);
    renderApp("/recept/linzencurry/geschiedenis", undefined, { editor: "editor" });

    const items = await screen.findAllByRole("listitem", { name: /Bijgewerkt|Aangepast|Zo stond/ });
    expect(within(items[0] as HTMLElement).getByRole("heading").textContent).toBe(
      "Bijgewerkt buiten de app",
    );
    expect(items[0]?.textContent).toContain(
      "Titel: “Linzencurry met kokos” werd “Linzencurry uit het boek”",
    );
  });

  it("shows the reason of a change made in Beheer as its title", async () => {
    const beheer: RecipeVersion = {
      id: 5,
      kind: "edit",
      createdAt: "2026-12-14T11:00:00.000Z",
      by: "Mira",
      reason: "Via Beheer: label Vegan verwijderd",
      recipe: {
        ...snapshot,
        title: "Linzencurry met kokos",
        labels: [],
        steps: [...snapshot.steps, "Serveer met rijst."],
      },
    };
    serve([beheer, ...versions]);
    renderApp("/recept/linzencurry/geschiedenis", undefined, { editor: "editor" });

    const items = await screen.findAllByRole("listitem", { name: /Via Beheer|Aangepast|Zo stond/ });
    expect(within(items[0] as HTMLElement).getByRole("heading").textContent).toBe(
      "Via Beheer: label Vegan verwijderd",
    );
    expect(items[0]?.textContent).toContain("Label weg: Vegan");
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
