import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Recipe } from "../../shared/types.ts";
import { chapters, labels, recipes, renderApp, units } from "../test/render.tsx";
import { looseRows, recipesWithLoose } from "./ManageLinks.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Two recipes with a loose row, one with an AI link. */
const book: Recipe[] = recipes.map((recipe, index) =>
  index === 0
    ? { ...recipe, steps: ["Verwarm de oven."] }
    : index === 1
      ? {
          ...recipe,
          steps: ["Snijd de groente klein.", "Bak het."],
          stepLinks: [{ step: 1, ingredient: 0, source: "ai" }],
        }
      : recipe,
);

function serve() {
  const calls: { method: string; url: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    calls.push({
      method: init.method ?? "GET",
      url,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (url.endsWith("/links/ai") && init.method === "POST") return Response.json({ added: 2 });
    if (url === "/api/edit/links/ai") return Response.json({ recipes: 1, links: 1 });
    return Response.json({});
  });
  return calls;
}

const render = (reload = async () => {}) =>
  renderApp(
    "/beheer/koppelingen",
    { status: "ready", chapters, labels, units, recipes: book },
    { editor: "editor", reload },
  );

describe("Koppelingen in Mijn", () => {
  it("finds the rows no step uses", () => {
    expect(looseRows(book[0] as Recipe).length).toBeGreaterThan(0);
    expect(recipesWithLoose(book).length).toBeGreaterThanOrEqual(1);
  });

  it("links the loose rows of every recipe with AI, one recipe after the other", async () => {
    const calls = serve();
    render();
    const count = recipesWithLoose(book).length;

    await userEvent.click(
      screen.getByRole("button", { name: `AI-koppelingen voor ${count} recepten` }),
    );
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.textContent).toContain(`ongeveer ${count * 8}`);
    await userEvent.click(within(dialog).getByRole("button", { name: "Koppel" }));

    await waitFor(() =>
      expect(calls.filter((call) => call.url.endsWith("/links/ai"))).toHaveLength(count),
    );
    const first = calls.find((call) => call.url === `/api/edit/recipes/${book[0]?.slug}/links/ai`);
    expect(first?.body).toEqual({ loose: looseRows(book[0] as Recipe) });
    expect(
      await screen.findByText(`${count * 2} AI-koppelingen toegevoegd in ${count} recepten.`),
    ).toBeDefined();
  });

  it("stops at an error and says how far it got", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(url);
      if (calls.filter((item) => item.endsWith("/links/ai")).length === 2) {
        return Response.json({ error: "Het gratis dagbudget voor AI is op." }, { status: 429 });
      }
      return Response.json({ added: 1 });
    });
    const reload = vi.fn(async () => {});
    render(reload);
    await userEvent.click(screen.getByRole("button", { name: /^AI-koppelingen voor/ }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Koppel" }),
    );

    expect((await screen.findByRole("alert")).textContent).toBe(
      `Het gratis dagbudget voor AI is op. Klaar: 1 van ${recipesWithLoose(book).length} recepten, 1 koppeling toegevoegd. Opnieuw starten gaat verder met de rest.`,
    );
    // The counts on the page follow what did get saved.
    expect(reload).toHaveBeenCalled();
  });

  it("says so when AI found nothing to link", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ added: 0 }));
    render();
    await userEvent.click(screen.getByRole("button", { name: /^AI-koppelingen voor/ }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Koppel" }),
    );

    expect(await screen.findByText("AI vond geen koppelingen.")).toBeDefined();
  });

  it("removes all AI links after asking", async () => {
    const calls = serve();
    render();

    await userEvent.click(screen.getByRole("button", { name: "Alle AI-koppelingen verwijderen" }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.textContent).toContain("1 koppeling van AI");
    await userEvent.click(within(dialog).getByRole("button", { name: "Verwijder" }));

    await waitFor(() =>
      expect(
        calls.some((call) => call.method === "DELETE" && call.url === "/api/edit/links/ai"),
      ).toBe(true),
    );
    expect(await screen.findByText("Alle AI-koppelingen zijn verwijderd.")).toBeDefined();
  });
});
