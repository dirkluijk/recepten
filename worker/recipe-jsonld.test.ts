import { describe, expect, it } from "vitest";
import { findRecipe, servingsFromYield } from "./recipe-jsonld.ts";

// Synthetic pages: made-up recipes in the shapes sites use, no real recipe texts.
const page = (...blocks: unknown[]) =>
  `<!doctype html><html><head><title>Test</title>${blocks
    .map(
      (block) =>
        `<script type="application/ld+json">${typeof block === "string" ? block : JSON.stringify(block)}</script>`,
    )
    .join("\n")}</head><body><img src="https://example.test/photo.jpg"></body></html>`;

const plain = {
  "@context": "https://schema.org",
  "@type": "Recipe",
  name: "Test stew &amp; rice",
  image: ["https://example.test/stew.jpg"],
  recipeYield: "4 servings",
  recipeIngredient: ["200 g test beans", "1 test onion, chopped", " 2 tbsp test oil "],
  recipeInstructions: [
    { "@type": "HowToStep", text: "Chop the onion." },
    { "@type": "HowToStep", text: "Cook <b>everything</b>&nbsp;together." },
  ],
};

describe("finding the recipe on a page", () => {
  it("reads a plain Recipe block and leaves the images alone", () => {
    expect(findRecipe(page(plain))).toEqual({
      title: "Test stew & rice",
      yield: "4 servings",
      ingredients: ["200 g test beans", "1 test onion, chopped", "2 tbsp test oil"],
      steps: ["Chop the onion.", "Cook everything together."],
    });
  });

  it("finds it inside @graph, in an array and with a @type list", () => {
    const graph = {
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebPage", name: "Page" },
        { ...plain, "@type": ["Recipe", "NewsArticle"], name: "In a graph" },
      ],
    };
    expect(findRecipe(page(graph))?.title).toBe("In a graph");
    expect(
      findRecipe(page([{ "@type": "Organization" }, { ...plain, name: "In a list" }]))?.title,
    ).toBe("In a list");
  });

  it("skips a broken block and takes the next one", () => {
    expect(findRecipe(page("{ not json", plain))?.title).toBe("Test stew & rice");
  });

  it("flattens HowToSection steps in order", () => {
    const sections = {
      ...plain,
      recipeInstructions: [
        {
          "@type": "HowToSection",
          name: "Sauce",
          itemListElement: [
            { "@type": "HowToStep", text: "Stir the sauce." },
            { "@type": "HowToStep", name: "Taste it." },
          ],
        },
        { "@type": "HowToSection", name: "Serve", itemListElement: [{ text: "Serve warm." }] },
      ],
    };
    expect(findRecipe(page(sections))?.steps).toEqual([
      "Stir the sauce.",
      "Taste it.",
      "Serve warm.",
    ]);
  });

  it("splits instructions given as one text, and takes a list of strings", () => {
    expect(
      findRecipe(page({ ...plain, recipeInstructions: "Step one.\n\nStep two.<br>Step three." }))
        ?.steps,
    ).toEqual(["Step one.", "Step two.", "Step three."]);
    expect(findRecipe(page({ ...plain, recipeInstructions: ["One.", "Two."] }))?.steps).toEqual([
      "One.",
      "Two.",
    ]);
  });

  it("takes the first yield of a list", () => {
    expect(findRecipe(page({ ...plain, recipeYield: ["6", "6 portions"] }))?.yield).toBe("6");
    expect(findRecipe(page({ ...plain, recipeYield: 3 }))?.yield).toBe("3");
    expect(findRecipe(page({ ...plain, recipeYield: undefined }))?.yield).toBeNull();
  });

  it("finds nothing on a page without a recipe, or a recipe without ingredients or steps", () => {
    expect(findRecipe("<html><body><h1>Pasta</h1></body></html>")).toBeNull();
    expect(findRecipe(page({ "@type": "Article", name: "News" }))).toBeNull();
    expect(findRecipe(page({ ...plain, recipeIngredient: [] }))).toBeNull();
    expect(findRecipe(page({ ...plain, recipeInstructions: [] }))).toBeNull();
  });
});

describe("servings from the yield", () => {
  it.each([
    ["4", { min: 4, max: null }],
    ["4 servings", { min: 4, max: null }],
    ["6-8 personen", { min: 6, max: 8 }],
    ["Serves 2", { min: 2, max: null }],
    ["voor 3 pers.", { min: 3, max: null }],
    ["2 porties", { min: 2, max: null }],
  ])("reads %s", (text, servings) => {
    expect(servingsFromYield(text)).toEqual(servings);
  });

  it.each([["12 cookies"], ["1 loaf"], ["0"], ["8-4"], ["about a jar"], [null]])(
    "leaves %s open",
    (text) => {
      expect(servingsFromYield(text)).toBeNull();
    },
  );
});
