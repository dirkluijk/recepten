import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { chapters, labels, linkedRecipes, renderApp, units } from "../test/render.tsx";

function mockFetch(response: unknown = { slug: "nieuwe-soep" }, status = 201) {
  const calls: { method: string; url: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    calls.push({
      method: init.method ?? "GET",
      url,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    return new Response(status === 204 ? null : JSON.stringify(response), { status });
  });
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("EditRecipePage", () => {
  it("asks anonymous visitors to log in", async () => {
    const requestEdit = vi.fn();
    renderApp("/nieuw", undefined, { requestEdit });

    await userEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(requestEdit).toHaveBeenCalledWith("/nieuw");
  });

  it("starts a recipe from an eaten idea with its title and link", () => {
    renderApp(
      "/nieuw?titel=Khoresh%20fesenjan&link=https%3A%2F%2Fexample.test%2Ffesenjan",
      undefined,
      {
        editor: "editor",
      },
    );

    expect(screen.getByLabelText("Naam")).toHaveProperty("value", "Khoresh fesenjan");
    expect(screen.getByLabelText("Tip of variatie")).toHaveProperty(
      "value",
      "https://example.test/fesenjan",
    );
  });

  it("creates a recipe with groups, pasted ingredients, steps and labels", async () => {
    const calls = mockFetch();
    const reload = vi.fn(async () => {});
    renderApp("/nieuw", undefined, { editor: "editor", reload });

    await userEvent.type(screen.getByLabelText("Naam"), "Nieuwe soep");
    await userEvent.selectOptions(screen.getByLabelText("Hoofdstuk"), "soepen");
    await userEvent.selectOptions(screen.getByLabelText("Land"), "IT");
    await userEvent.type(screen.getByLabelText("Personen"), "4-6");
    await userEvent.type(screen.getByLabelText("Hoeveelheid 1"), "1");
    await userEvent.type(screen.getByLabelText("Ingrediënt 1"), "ui");
    await userEvent.click(screen.getByRole("button", { name: "Plak als tekst" }));
    await userEvent.type(
      screen.getByLabelText("Ingrediënten als tekst"),
      "2-4 el water, ijskoud{enter}zout naar smaak",
    );
    await userEvent.click(screen.getByRole("button", { name: "Voeg toe" }));
    await userEvent.type(screen.getByLabelText("Stap 1"), "Kook alles.");
    const vegan = screen.getByRole("group", { name: "Vegan" });
    await userEvent.click(within(vegan).getByRole("button", { name: "Mogelijk" }));
    await userEvent.click(screen.getByRole("switch", { name: "Mager" }));

    await userEvent.click(screen.getByRole("button", { name: "Bewaar" }));

    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(calls[0]).toEqual({
      method: "POST",
      url: "/api/edit/recipes",
      body: {
        title: "Nieuwe soep",
        chapter: "soepen",
        countryCode: "IT",
        servings: { min: 4, max: 6 },
        labels: [
          { slug: "vegan", possible: true },
          { slug: "mager", possible: false },
        ],
        ingredientGroups: [
          {
            name: null,
            ingredients: [
              { amount: { min: 1, max: null }, unit: null, name: "ui", note: null },
              { amount: { min: 2, max: 4 }, unit: "el", name: "water", note: "ijskoud" },
              { amount: null, unit: null, name: "zout naar smaak", note: null },
            ],
          },
        ],
        steps: ["Kook alles."],
        stepLinks: [],
        note: null,
        sourceUrl: null,
      },
    });
  });

  it("fills a new recipe from a link, unsaved, with its source", async () => {
    const calls: { method: string; url: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      calls.push({
        method: init.method ?? "GET",
        url,
        body: init.body && JSON.parse(String(init.body)),
      });
      if (url === "/api/edit/import/link")
        return Response.json({
          title: "Bonenstoof",
          servings: null,
          servingsUnclear: true,
          ingredients: [
            { amount: { min: 400, max: null }, unit: "g", name: "bonen", note: null, check: null },
            {
              amount: { min: 2, max: null },
              unit: "cups",
              name: "bloem",
              note: null,
              check: "2 cups flour",
            },
            {
              amount: { min: 3, max: null },
              unit: null,
              name: "eieren",
              note: null,
              check: "3 eggs",
            },
          ],
          steps: ["Kook de bonen 20 minuten."],
          sourceUrl: "https://recepten.example.test/stoof",
        });
      return Response.json({ slug: "bonenstoof" }, { status: 201 });
    });
    const reload = vi.fn(async () => {});
    renderApp("/nieuw", undefined, { editor: "editor", reload });

    await userEvent.type(
      screen.getByLabelText("Van een link"),
      "https://recepten.example.test/stoof",
    );
    await userEvent.click(screen.getByRole("button", { name: "Haal op" }));

    expect(await screen.findByRole("status")).toHaveProperty(
      "textContent",
      "Overgenomen van recepten.example.test. Kijk 3 gemarkeerde punten na en bewaar het zelf.",
    );
    expect(calls[0]).toEqual({
      method: "POST",
      url: "/api/edit/import/link",
      body: { url: "https://recepten.example.test/stoof" },
    });
    expect(screen.getByLabelText("Naam")).toHaveProperty("value", "Bonenstoof");
    expect(screen.getByLabelText("Hoeveelheid 1")).toHaveProperty("value", "400");
    expect(screen.getByLabelText("Eenheid 1")).toHaveProperty("value", "g");
    expect(screen.getByLabelText("Stap 1")).toHaveProperty("value", "Kook de bonen 20 minuten.");
    expect(screen.getByLabelText("Bron")).toHaveProperty(
      "value",
      "https://recepten.example.test/stoof",
    );
    expect(screen.getByText("Niet duidelijk op de pagina: vul het aantal zelf in.")).toBeDefined();
    expect(screen.getByLabelText("Eenheid 2")).toHaveProperty("value", "cups");
    expect(screen.getByText("Controleer de eenheid. Op de pagina: 2 cups flour")).toBeDefined();
    expect(screen.getByText("Controleer de eenheid. Op de pagina: 3 eggs")).toBeDefined();
    expect(screen.queryByText(/Op de pagina: 400/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Verwijder ingrediënt 2" }));
    expect(calls.filter((call) => call.url === "/api/edit/recipes")).toHaveLength(0);

    await userEvent.type(screen.getByLabelText("Personen"), "4");
    await userEvent.click(screen.getByRole("button", { name: "Bewaar" }));
    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(calls.at(-1)?.body).toMatchObject({
      title: "Bonenstoof",
      servings: { min: 4, max: null },
      sourceUrl: "https://recepten.example.test/stoof",
    });
  });

  it("shows why a link gave no recipe and changes nothing", async () => {
    mockFetch({ error: "Op deze pagina vond ik geen recept." }, 400);
    renderApp("/nieuw", undefined, { editor: "editor" });
    await userEvent.type(screen.getByLabelText("Naam"), "Eigen titel");

    await userEvent.type(screen.getByLabelText("Van een link"), "https://example.test/blog");
    await userEvent.click(screen.getByRole("button", { name: "Haal op" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "Op deze pagina vond ik geen recept. Typ het zelf over, of probeer de link van het recept zelf.",
    );
    expect(alert.closest(".import-link")).not.toBeNull();
    expect(screen.getByLabelText("Naam")).toHaveProperty("value", "Eigen titel");
  });

  it("says plainly when a site does not let itself be read", async () => {
    mockFetch({ error: "Deze site laat zich niet uitlezen." }, 400);
    renderApp("/nieuw", undefined, { editor: "editor" });
    await userEvent.type(screen.getByLabelText("Van een link"), "https://example.test/x");
    await userEvent.click(screen.getByRole("button", { name: "Haal op" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Deze site laat zich niet uitlezen. Typ het recept zelf over in het formulier.",
    );
  });

  it("asks for a web link before it fetches anything", async () => {
    const calls = mockFetch();
    renderApp("/nieuw", undefined, { editor: "editor" });
    await userEvent.type(screen.getByLabelText("Van een link"), "bonenstoof");
    await userEvent.click(screen.getByRole("button", { name: "Haal op" }));
    expect(screen.getByRole("alert").textContent).toBe("Plak een link die begint met https://.");
    expect(calls).toHaveLength(0);
  });

  it("shows that it is reading while the link loads", async () => {
    let answer: (value: Response) => void = () => {};
    vi.stubGlobal("fetch", () => new Promise<Response>((done) => (answer = done)));
    renderApp("/nieuw", undefined, { editor: "editor" });
    await userEvent.type(screen.getByLabelText("Van een link"), "https://example.test/x");
    await userEvent.click(screen.getByRole("button", { name: "Haal op" }));

    const block = screen.getByLabelText("Van een link").closest(".import-link") as HTMLElement;
    expect(block.getAttribute("aria-busy")).toBe("true");
    expect(within(block).getByRole("status").textContent).toBe(
      "Recept lezen en in het Nederlands zetten. Dat duurt een paar tellen.",
    );
    expect(screen.getByLabelText("Van een link")).toHaveProperty("readOnly", true);
    answer(Response.json({ error: "Op deze pagina vond ik geen recept." }, { status: 400 }));
    await screen.findByRole("alert");
    expect(block.getAttribute("aria-busy")).toBeNull();
  });

  it("asks before a link replaces what was typed", async () => {
    mockFetch(
      {
        title: "Bonenstoof",
        servings: { min: 4, max: null },
        servingsUnclear: false,
        ingredients: [],
        steps: ["Kook."],
        sourceUrl: "https://recepten.example.test/stoof",
      },
      200,
    );
    renderApp("/nieuw", undefined, { editor: "editor" });
    await userEvent.type(screen.getByLabelText("Naam"), "Eigen titel");
    await userEvent.type(
      screen.getByLabelText("Van een link"),
      "https://recepten.example.test/stoof",
    );
    await userEvent.click(screen.getByRole("button", { name: "Haal op" }));

    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Houd mijn tekst" }));
    expect(screen.getByLabelText("Naam")).toHaveProperty("value", "Eigen titel");

    await userEvent.click(screen.getByRole("button", { name: "Haal op" }));
    await userEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Vervang" }),
    );
    expect(screen.getByLabelText("Naam")).toHaveProperty("value", "Bonenstoof");
  });

  it("links an ingredient to another recipe by its title, never to the recipe itself", async () => {
    const calls = mockFetch({ slug: "linzencurry" }, 200);
    renderApp("/recept/linzencurry/bewerken", undefined, { editor: "editor" });

    await userEvent.click(
      screen.getByRole("button", { name: "Koppel ingrediënt 1 aan een recept" }),
    );
    const search = screen.getByRole("searchbox", { name: "Zoek een recept voor ingrediënt 1" });
    await userEvent.type(search, "linzen");
    expect(screen.queryByRole("button", { name: "Linzencurry" })).toBeNull();
    await userEvent.clear(search);
    await userEvent.type(search, "yoghurt");
    await userEvent.click(screen.getByRole("button", { name: "Kruidenyoghurtsaus" }));

    expect(screen.getByText("Recept: Kruidenyoghurtsaus")).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Bewaar" }));
    const save = () => calls.filter((call) => call.method === "PUT").at(-1);
    await waitFor(() => expect(save()).toBeDefined());
    expect(
      (save()?.body as { ingredientGroups: { ingredients: { recipe?: string }[] }[] } | undefined)
        ?.ingredientGroups[0]?.ingredients[0]?.recipe,
    ).toBe("kruidenyoghurtsaus");
  });

  it("takes the link of an ingredient off", async () => {
    const calls = mockFetch({ slug: "linzencurry" }, 200);
    renderApp(
      "/recept/linzencurry/bewerken",
      {
        status: "ready",
        chapters,
        labels,
        units,
        recipes: linkedRecipes,
      },
      { editor: "editor" },
    );

    expect(screen.getByText("Recept: Kruidenyoghurtsaus")).toBeDefined();
    await userEvent.click(
      screen.getByRole("button", { name: "Haal de koppeling bij ingrediënt 1 weg" }),
    );
    expect(screen.queryByText("Recept: Kruidenyoghurtsaus")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Bewaar" }));
    const save = () => calls.filter((call) => call.method === "PUT").at(-1);
    await waitFor(() => expect(save()).toBeDefined());
    expect(
      (save()?.body as { ingredientGroups: { ingredients: object[] }[] } | undefined)
        ?.ingredientGroups[0]?.ingredients[0],
    ).not.toHaveProperty("recipe");
  });

  it("lets a linked recipe be made at home or bought ready-made", async () => {
    const calls = mockFetch({ slug: "linzencurry" }, 200);
    renderApp(
      "/recept/linzencurry/bewerken",
      { status: "ready", chapters, labels, units, recipes: linkedRecipes },
      { editor: "editor" },
    );

    const make = screen.getByRole("radio", { name: "Zelf maken" }) as HTMLInputElement;
    expect(make.checked).toBe(true);
    await userEvent.click(screen.getByRole("radio", { name: "Kant-en-klaar" }));
    await userEvent.click(screen.getByRole("button", { name: "Bewaar" }));

    const save = () => calls.filter((call) => call.method === "PUT").at(-1);
    await waitFor(() => expect(save()).toBeDefined());
    expect(
      (save()?.body as { ingredientGroups: { ingredients: object[] }[] } | undefined)
        ?.ingredientGroups[0]?.ingredients[0],
    ).toMatchObject({ recipe: "kruidenyoghurtsaus", recipeMode: "buy" });
  });

  it("offers a link only for a new recipe", () => {
    renderApp("/recept/appeltaartje/bewerken", undefined, { editor: "editor" });
    expect(screen.queryByLabelText("Van een link")).toBeNull();
    expect(screen.getByLabelText("Bron")).toHaveProperty("value", "");
  });

  it("picks units from the list, most used first, and maps pasted units to it", async () => {
    renderApp("/nieuw", undefined, { editor: "editor" });

    const unit = screen.getByLabelText("Eenheid 1");
    const list = document.getElementById(unit.getAttribute("list") ?? "");
    const options = [...(list?.querySelectorAll("option") ?? [])].map((option) => option.value);
    expect(options.slice(0, 2)).toEqual(["g", "el"]);
    expect(options).toContain("teen");
    expect(list?.querySelector('option[value="teen"]')?.getAttribute("label")).toBe("teen / tenen");

    await userEvent.click(screen.getByRole("button", { name: "Plak als tekst" }));
    await userEvent.type(screen.getByLabelText("Ingrediënten als tekst"), "2 tenen knoflook");
    await userEvent.click(screen.getByRole("button", { name: "Voeg toe" }));

    expect(screen.getAllByDisplayValue("teen")).toHaveLength(1);
  });

  it("updates an existing recipe and keeps its content", async () => {
    const calls = mockFetch({ slug: "appeltaartje" }, 200);
    renderApp("/recept/appeltaartje/bewerken", undefined, { editor: "editor" });

    expect(screen.getByLabelText("Naam")).toHaveProperty("value", "Appeltaartje");
    expect(
      screen
        .getAllByLabelText("Naam van de groep")
        .map((input) => (input as HTMLInputElement).value),
    ).toEqual(["Voor het deeg", "Voor de vulling"]);
    await userEvent.clear(screen.getByLabelText("Naam"));
    await userEvent.type(screen.getByLabelText("Naam"), "Appeltaart");
    await userEvent.click(screen.getByRole("button", { name: "Bewaar" }));

    // After saving, the recipe page also asks the week menu when it was eaten.
    const saves = () => calls.filter((call) => call.method !== "GET");
    await waitFor(() => expect(saves()).toHaveLength(1));
    expect(saves()[0]?.method).toBe("PUT");
    expect(saves()[0]?.url).toBe("/api/edit/recipes/appeltaartje");
    expect(saves()[0]?.body).toMatchObject({
      title: "Appeltaart",
      servings: { min: 6, max: 8 },
      ingredientGroups: [{ name: "Voor het deeg" }, { name: "Voor de vulling" }],
    });
  });

  it("links ingredients to a step by hand and shows what no step uses", async () => {
    const calls = mockFetch({ slug: "gemberlimonade" }, 200);
    renderApp("/recept/gemberlimonade/bewerken", undefined, { editor: "editor" });

    await userEvent.click(screen.getByRole("button", { name: "Ingrediënten bij stap 1" }));
    await userEvent.click(screen.getByRole("button", { name: "Ingrediënten bij stap 2" }));
    const stepGroup = (n: number) =>
      screen.getByRole("group", { name: `Ingrediënten bij stap ${n}` });
    expect(
      within(stepGroup(1))
        .getByRole("button", { name: /limoenen/ })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.queryByText(/Nog bij geen stap/)).toBeNull();

    await userEvent.clear(screen.getByLabelText("Stap 1"));
    await userEvent.type(screen.getByLabelText("Stap 1"), "Rasp de gember.");
    expect(screen.getByText(/Nog bij geen stap/).textContent).toContain("limoenen");

    const lime = within(stepGroup(2)).getByRole("button", { name: "limoenen" });
    expect(lime.getAttribute("aria-pressed")).toBe("false");
    await userEvent.click(lime);
    expect(lime.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText(/Nog bij geen stap/)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Bewaar" }));
    const saves = () => calls.filter((call) => call.method !== "GET");
    await waitFor(() => expect(saves()).toHaveLength(1));
    expect((saves()[0]?.body as { stepLinks: unknown } | undefined)?.stepLinks).toEqual([
      { step: 1, ingredient: 1, source: "manual" },
    ]);
  });

  it("explains a chip that cannot be turned off because the step names it", async () => {
    renderApp("/recept/gemberlimonade/bewerken", undefined, { editor: "editor" });
    await userEvent.click(screen.getByRole("button", { name: "Ingrediënten bij stap 1" }));

    const lime = within(screen.getByRole("group", { name: "Ingrediënten bij stap 1" })).getByRole(
      "button",
      { name: "limoenen" },
    );
    expect(lime).toHaveProperty("disabled", true);
    expect(lime.getAttribute("title")).toBe("Deze stap noemt dit ingrediënt");
    // A title does not show on a phone, so the explanation is also on screen.
    const hint = document.getElementById(lime.getAttribute("aria-describedby") ?? "");
    expect(hint?.textContent).toBe(
      "Gedimd: de stap noemt dit ingrediënt, dus het hoort er altijd bij.",
    );
  });

  it("asks AI where the loose ingredients go, and keeps the suggestions as AI links", async () => {
    const calls: { url: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : undefined });
      if (url === "/api/edit/links/suggest") {
        return Response.json({ links: [{ step: 1, ingredient: 1 }], usage: { remaining: 9990 } });
      }
      return Response.json({ slug: "gemberlimonade" });
    });
    renderApp("/recept/gemberlimonade/bewerken", undefined, { editor: "editor" });

    expect(screen.queryByRole("button", { name: "Stel koppelingen voor" })).toBeNull();
    await userEvent.clear(screen.getByLabelText("Stap 1"));
    await userEvent.type(screen.getByLabelText("Stap 1"), "Rasp de gember.");
    await userEvent.click(screen.getByRole("button", { name: "Stel koppelingen voor" }));

    expect(await screen.findByText(/1 voorstel/)).toBeDefined();
    expect(calls.find((call) => call.url === "/api/edit/links/suggest")?.body).toEqual({
      ingredients: [
        { name: "gember", group: null },
        { name: "limoenen", group: null },
        { name: "bruiswater", group: null },
        { name: "honing", group: null },
      ],
      steps: ["Rasp de gember.", "Meng met honing en vul aan met bruiswater."],
      loose: [1],
    });
    expect(screen.queryByText(/Nog bij geen stap/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Ingrediënten bij stap 2" }));
    const lime = within(screen.getByRole("group", { name: "Ingrediënten bij stap 2" })).getByRole(
      "button",
      { name: "limoenen (AI)" },
    );
    expect(lime.getAttribute("aria-pressed")).toBe("true");

    await userEvent.click(screen.getByRole("button", { name: "Bewaar" }));
    await waitFor(() =>
      expect(calls.some((call) => call.url.endsWith("/gemberlimonade"))).toBe(true),
    );
    const saved = calls.find((call) => call.url === "/api/edit/recipes/gemberlimonade");
    expect((saved?.body as { stepLinks: unknown } | undefined)?.stepLinks).toEqual([
      { step: 1, ingredient: 1, source: "ai" },
    ]);
  });

  it("offers no suggestions before there is a step", async () => {
    renderApp("/nieuw", undefined, { editor: "editor" });
    await userEvent.type(screen.getAllByLabelText("Ingrediënt 1")[0] as HTMLElement, "ui");

    expect(screen.getByText(/Nog bij geen stap/)).toBeDefined();
    expect(screen.queryByRole("button", { name: "Stel koppelingen voor" })).toBeNull();
  });

  it("keeps a toggle made while the suggestion was on its way", async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal("fetch", async (url: string) => {
      if (url === "/api/edit/links/suggest") {
        await gate;
        return Response.json({ links: [{ step: 1, ingredient: 1 }] });
      }
      return Response.json({ slug: "gemberlimonade" });
    });
    renderApp("/recept/gemberlimonade/bewerken", undefined, { editor: "editor" });
    await userEvent.clear(screen.getByLabelText("Stap 1"));
    await userEvent.type(screen.getByLabelText("Stap 1"), "Rasp de gember.");
    await userEvent.click(screen.getByRole("button", { name: "Stel koppelingen voor" }));

    await userEvent.click(screen.getByRole("button", { name: "Ingrediënten bij stap 1" }));
    await userEvent.click(
      within(screen.getByRole("group", { name: "Ingrediënten bij stap 1" })).getByRole("button", {
        name: "honing",
      }),
    );
    release();

    expect(await screen.findByText(/1 voorstel/)).toBeDefined();
    const step1 = screen.getByRole("group", { name: "Ingrediënten bij stap 1" });
    expect(within(step1).getByRole("button", { name: "honing" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("shows why a suggestion did not work and keeps the form", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json(
        { error: "Het voorstel duurt te lang. Probeer het zo nog eens." },
        { status: 504 },
      ),
    );
    renderApp("/recept/gemberlimonade/bewerken", undefined, { editor: "editor" });
    await userEvent.clear(screen.getByLabelText("Stap 1"));
    await userEvent.type(screen.getByLabelText("Stap 1"), "Rasp de gember.");
    await userEvent.click(screen.getByRole("button", { name: "Stel koppelingen voor" }));

    expect((await screen.findByRole("alert")).textContent).toContain("duurt te lang");
    expect(screen.getByLabelText("Stap 1")).toHaveProperty("value", "Rasp de gember.");
  });

  it("explains what to fix before sending anything", async () => {
    const calls = mockFetch();
    renderApp("/nieuw", undefined, { editor: "editor" });

    await userEvent.click(screen.getByRole("button", { name: "Bewaar" }));

    expect(screen.getByRole("alert").textContent).toBe("Geef het recept een naam.");
    expect(calls).toHaveLength(0);
  });

  it("shows the server's message and keeps the form", async () => {
    mockFetch({ error: "Onbekend label: pittig" }, 400);
    renderApp("/recept/appeltaartje/bewerken", undefined, { editor: "editor" });

    await userEvent.click(screen.getByRole("button", { name: "Bewaar" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Onbekend label: pittig");
    expect(screen.getByLabelText("Naam")).toHaveProperty("value", "Appeltaartje");
  });

  it("deletes a recipe after confirming", async () => {
    const calls = mockFetch(null, 204);
    renderApp("/recept/appeltaartje/bewerken", undefined, { editor: "editor" });

    await userEvent.click(screen.getByRole("button", { name: "Recept verwijderen" }));
    const dialog = screen.getByRole("alertdialog", { name: "Appeltaartje verwijderen?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Verwijder" }));

    await waitFor(() =>
      expect(calls[0]).toMatchObject({ method: "DELETE", url: "/api/edit/recipes/appeltaartje" }),
    );
  });

  it("asks before throwing away changes", async () => {
    renderApp("/recept/appeltaartje/bewerken", undefined, { editor: "editor" });

    await userEvent.type(screen.getByLabelText("Naam"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Annuleer" }));

    expect(screen.getByRole("alertdialog", { name: "Weggaan?" })).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Weggaan" }));
    expect(screen.getByRole("heading", { level: 1, name: "Appeltaartje" })).toBeDefined();
  });
});

describe("edit entry points", () => {
  it("send anonymous visitors through the login", async () => {
    const requestEdit = vi.fn();
    renderApp("/recept/linzencurry", undefined, { requestEdit });

    await userEvent.click(screen.getAllByRole("button", { name: "Bewerken" })[0] as HTMLElement);
    expect(requestEdit).toHaveBeenCalledWith("/recept/linzencurry/bewerken");
  });

  it("offer a new recipe from the tab bar", async () => {
    const requestEdit = vi.fn();
    renderApp("/", undefined, { requestEdit });

    await userEvent.click(screen.getByRole("button", { name: "Nieuw" }));
    expect(requestEdit).toHaveBeenCalledWith("/nieuw");
  });

  it("offer the management page from the tab bar", async () => {
    const requestEdit = vi.fn();
    renderApp("/", undefined, { requestEdit });

    await userEvent.click(screen.getByRole("button", { name: "Mijn" }));
    expect(requestEdit).toHaveBeenCalledWith("/beheer");
  });

  it("mark the management tab as the current page", () => {
    renderApp("/beheer", undefined, { editor: "editor" });

    const tab = screen.getByRole("button", { name: "Mijn" });
    expect(tab.getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Recepten" }).getAttribute("aria-current")).toBeNull();
  });
});
