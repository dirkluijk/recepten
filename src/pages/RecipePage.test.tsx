import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { chapters, labels, linkedRecipes, recipes, renderApp, units } from "../test/render.tsx";

const ingredientRows = () =>
  screen
    .getAllByRole("listitem")
    .filter((item) => item.querySelector(".amount"))
    .map((item) => item.textContent?.trim());

describe("RecipePage", () => {
  it("shows the recipe with groups, labels, steps and note", () => {
    renderApp("/recept/appeltaartje");

    expect(screen.getByRole("heading", { level: 1, name: "Appeltaartje" })).toBeDefined();
    expect(screen.getByText("Desserts")).toBeDefined();
    expect(screen.getByText("Nederland")).toBeDefined();
    expect(screen.getByRole("heading", { name: "Voor het deeg" })).toBeDefined();
    expect(screen.getByRole("heading", { name: "Voor de vulling" })).toBeDefined();
    expect(screen.getByText("Bak 45 minuten.")).toBeDefined();
    expect(screen.getByText("Kan een dag van tevoren gemaakt worden.")).toBeDefined();
    expect(ingredientRows()).toContain("2-4 el water ijskoud");
  });

  it("names the source site and links to it, only when there is one", () => {
    const withSource = recipes.map((recipe) =>
      recipe.slug === "linzencurry"
        ? { ...recipe, sourceUrl: "https://www.recepten.example.test/linzen?x=1" }
        : recipe,
    );
    renderApp("/recept/linzencurry", {
      status: "ready",
      chapters,
      labels,
      units,
      recipes: withSource,
    });
    const source = screen.getByRole("link", { name: "recepten.example.test" });
    expect(source.getAttribute("href")).toBe("https://www.recepten.example.test/linzen?x=1");
    expect(source.getAttribute("rel")).toBe("noreferrer");
    expect(source.closest("p")?.textContent).toBe("Bron: recepten.example.test");
  });

  it("links an ingredient that has its own recipe to that recipe", async () => {
    renderApp("/recept/linzencurry", {
      status: "ready",
      chapters,
      labels,
      units,
      recipes: linkedRecipes,
    });
    const link = screen.getByRole("link", { name: "rode linzen" });
    expect(link.getAttribute("href")).toBe("/recept/kruidenyoghurtsaus");
    expect(screen.queryByRole("link", { name: "kokosmelk" })).toBeNull();
    await userEvent.click(link);
    expect(screen.getByRole("heading", { level: 1, name: "Kruidenyoghurtsaus" })).toBeDefined();
  });

  it("shows a link to a recipe that is not in the book as plain text", () => {
    const gone = linkedRecipes.filter((recipe) => recipe.slug !== "kruidenyoghurtsaus");
    renderApp("/recept/linzencurry", { status: "ready", chapters, labels, units, recipes: gone });
    expect(screen.queryByRole("link", { name: "rode linzen" })).toBeNull();
    expect(screen.getByText("rode linzen")).toBeDefined();
  });

  it("shows no source line without a source", () => {
    renderApp("/recept/linzencurry");
    expect(screen.queryByText(/^Bron:/)).toBeNull();
  });

  it("links the chapter to the overview of that chapter", async () => {
    renderApp("/recept/gemberlimonade");

    const chapter = screen.getByRole("link", { name: "Dranken" });
    expect(chapter.getAttribute("href")).toBe("/?hoofdstuk=dranken");
    await userEvent.click(chapter);

    expect(screen.getByRole("heading", { level: 2, name: "Dranken" })).toBeDefined();
    expect(screen.getAllByRole("link", { name: /Gemberlimonade|Winterpunch/ })).toHaveLength(2);
  });

  it("marks possible labels", () => {
    renderApp("/recept/linzencurry");

    expect(screen.getByText("Vegan").closest("li")?.textContent).toBe("Vegan mogelijk");
  });

  it("scales amounts and ranges from a range recipe, but not free text", async () => {
    renderApp("/recept/kip-uit-de-oven");
    expect(screen.getByRole("button", { name: "Voor 3-4 personen" })).toHaveProperty(
      "ariaPressed",
      "true",
    );

    await userEvent.click(screen.getByRole("button", { name: "Voor 6 personen" }));

    expect(screen.getByText(/Omgerekend. Het recept is voor 3-4./)).toBeDefined();
    expect(ingredientRows()).toContain("1030 g kippendijen");
    expect(ingredientRows()).toContain("855-1285 g krieltjes gehalveerd");
    expect(ingredientRows()).toContain("1¾ rode ui");

    await userEvent.click(screen.getByRole("button", { name: "Terug naar origineel" }));
    expect(ingredientRows()).toContain("600 g kippendijen");
  });

  it("reads the servings from the link", () => {
    renderApp("/recept/tomatenpasta-met-basilicum?p=4");

    expect(screen.getByText("4 personen")).toBeDefined();
    expect(ingredientRows()).toContain("400 g spaghetti");
    expect(ingredientRows()).toContain("zout en peper naar smaak");
  });

  it("shows the unit in singular or plural for the scaled amount", () => {
    renderApp("/recept/tomatenpasta-met-basilicum");
    expect(ingredientRows()).toContain("2 tenen knoflook");

    renderApp("/recept/tomatenpasta-met-basilicum?p=1");
    expect(ingredientRows()).toContain("1 teen knoflook");
  });

  it("steps servings up and down for a single number", async () => {
    renderApp("/recept/tomatenpasta-met-basilicum");
    expect(screen.getByText("2 personen")).toBeDefined();

    await userEvent.click(screen.getByRole("button", { name: "Meer personen" }));
    expect(screen.getByText("3 personen")).toBeDefined();
    expect(ingredientRows()).toContain("300 g spaghetti");

    await userEvent.click(screen.getByRole("button", { name: "Minder personen" }));
    expect(screen.getByText("2 personen")).toBeDefined();
    expect(screen.queryByText(/Omgerekend/)).toBeNull();
  });

  it("does not go below one person", async () => {
    renderApp("/recept/kruidenyoghurtsaus");
    expect(screen.queryByRole("button", { name: "Minder personen" })).toBeNull();

    renderApp("/recept/tomatenpasta-met-basilicum?p=1");
    expect(screen.getByRole("button", { name: "Minder personen" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("puts the history link for editors at the bottom, after the steps and the note", () => {
    renderApp("/recept/tomatenpasta-met-basilicum", undefined, { editor: "editor" });

    const link = screen.getByRole("link", { name: "Geschiedenis" });
    expect(link.getAttribute("href")).toBe("/recept/tomatenpasta-met-basilicum/geschiedenis");
    expect(link.closest("header")).toBeNull();
    const steps = screen.getByRole("heading", { level: 2, name: "Bereiding" });
    const note = screen.getByText("Lekker met een groene salade.");
    for (const before of [steps, note]) {
      expect(before.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it("shows no history link to visitors", () => {
    renderApp("/recept/kip-uit-de-oven");

    expect(screen.queryByRole("link", { name: "Geschiedenis" })).toBeNull();
  });

  it("shows not found for an unknown recipe", () => {
    renderApp("/recept/bestaat-niet");

    expect(screen.getByRole("heading", { name: "Recept niet gevonden" })).toBeDefined();
  });

  describe("share", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("copies a link with the scaled servings", async () => {
      const user = userEvent.setup();
      renderApp("/recept/tomatenpasta-met-basilicum?p=4");

      await user.click(screen.getByRole("button", { name: "Delen" }));
      const sheet = screen.getByRole("dialog", { name: "Delen" });
      const url = `${window.location.origin}/recept/tomatenpasta-met-basilicum`;
      expect(within(sheet).getByText(`${url.replace(/^https?:\/\//, "")}?p=4`)).toBeDefined();

      await user.click(within(sheet).getByRole("button", { name: "Kopieer link" }));
      expect(await navigator.clipboard.readText()).toBe(`${url}?p=4`);
      expect(screen.getByRole("status").textContent).toContain("Link gekopieerd");

      await user.click(within(sheet).getByRole("switch", { name: /Voor 4 personen/ }));
      await user.click(within(sheet).getByRole("button", { name: "Kopieer link" }));
      expect(await navigator.clipboard.readText()).toBe(url);
    });

    it("offers the system share sheet only where the Web Share API exists", async () => {
      const user = userEvent.setup();
      renderApp("/recept/appeltaartje");
      await user.click(screen.getByRole("button", { name: "Delen" }));
      expect(screen.queryByRole("button", { name: "Meer opties" })).toBeNull();
      await user.keyboard("{Escape}");
      expect(screen.queryByRole("dialog")).toBeNull();

      const share = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { share }));
      await user.click(screen.getByRole("button", { name: "Delen" }));
      await user.click(screen.getByRole("button", { name: "Meer opties" }));
      expect(share).toHaveBeenCalledWith({
        title: "Appeltaartje",
        url: `${window.location.origin}/recept/appeltaartje`,
      });
    });

    it("links to WhatsApp with the title and link", async () => {
      renderApp("/recept/appeltaartje");
      await userEvent.click(screen.getByRole("button", { name: "Delen" }));

      expect(screen.getByRole("link", { name: "Stuur via WhatsApp" }).getAttribute("href")).toMatch(
        /^https:\/\/wa\.me\/\?text=Appeltaartje%20http/,
      );
    });
  });

  it("offers the recipe as PDF with the scaled servings", async () => {
    const fetch = vi.fn(async () => Response.json({ error: "Even niet." }, { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    renderApp("/recept/kip-uit-de-oven?p=6");

    await userEvent.click(screen.getByRole("button", { name: "Download PDF" }));

    expect(fetch).toHaveBeenCalledWith("/api/pdf/recept/kip-uit-de-oven?p=6");
    vi.unstubAllGlobals();
  });

  describe("print", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("prints the recipe in the print layout", async () => {
      const print = vi.fn();
      vi.stubGlobal("print", print);
      renderApp("/recept/kip-uit-de-oven?p=6");
      expect(screen.queryByRole("region", { name: "Afdrukversie" })).toBeNull();

      await userEvent.click(screen.getByRole("button", { name: "Afdrukken" }));

      expect(print).toHaveBeenCalledOnce();
      const sheet = screen.getByRole("region", { name: "Afdrukversie" });
      expect(within(sheet).getByRole("heading", { name: "Kip uit de oven" })).toBeDefined();
      expect(within(sheet).getAllByText("1·2")).toHaveLength(2);
      expect(within(sheet).getByText("6 personen")).toBeDefined();
      expect(within(sheet).getByText("1030 g")).toBeDefined();
      expect(
        within(sheet).getByText(`${window.location.host}/recept/kip-uit-de-oven?p=6`),
      ).toBeDefined();
    });

    it("refers to the page of a linked recipe", async () => {
      vi.stubGlobal("print", vi.fn());
      renderApp("/recept/linzencurry", {
        status: "ready",
        chapters,
        labels,
        units,
        recipes: linkedRecipes,
      });
      await userEvent.click(screen.getByRole("button", { name: "Afdrukken" }));
      const sheet = screen.getByRole("region", { name: "Afdrukversie" });
      expect(within(sheet).getByText("rode linzen").closest("li")?.textContent).toBe(
        "250 grode linzen zie 3·1",
      );
    });
  });
});
