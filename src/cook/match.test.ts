import { describe, expect, it } from "vitest";
import type { Ingredient } from "../../shared/types.ts";
import { ingredientsForStep } from "./match.ts";

const refs = (names: string[]) =>
  names.map((name, index) => ({
    key: `0-${index}`,
    ingredient: { amount: null, unit: null, name, note: null } satisfies Ingredient,
    group: null,
  }));

const names = (step: string, list: string[]) =>
  ingredientsForStep(step, refs(list)).map((ref) => ref.ingredient.name);

describe("ingredientsForStep", () => {
  it("finds ingredients named in the step", () => {
    expect(
      names("Voeg kikkererwten, tomaten en de bouillonblokjes toe.", [
        "kikkererwten",
        "tomaten",
        "bouillonblokje",
        "feta",
      ]),
    ).toEqual(["kikkererwten", "tomaten", "bouillonblokje"]);
  });

  it("treats plural and singular as the same", () => {
    expect(names("Fruit de uien glazig.", ["ui", "rode ui"])).toEqual(["ui", "rode ui"]);
    expect(names("Snijd de ui.", ["uien"])).toEqual(["uien"]);
  });

  it("does not match a word inside another word", () => {
    expect(names("Fruit de knoflook.", ["ui"])).toEqual([]);
    expect(names("Zet de pan op het vuur.", ["peper"])).toEqual([]);
  });

  it("matches the last word of a longer name", () => {
    expect(names("Rasp de kaas erover.", ["oude kaas"])).toEqual(["oude kaas"]);
  });

  it("takes a whole group when the step names it", () => {
    const list = [
      {
        key: "0-0",
        ingredient: { amount: null, unit: null, name: "yoghurt", note: null },
        group: "Voor de marinade",
      },
      {
        key: "1-0",
        ingredient: { amount: null, unit: null, name: "kip", note: null },
        group: "Voor de schotel",
      },
      {
        key: "1-1",
        ingredient: { amount: null, unit: null, name: "ui", note: null },
        group: "Voor de schotel",
      },
    ];

    expect(ingredientsForStep("Meng de marinade met de kip.", list).map((ref) => ref.key)).toEqual([
      "0-0",
      "1-0",
    ]);
  });

  it("ignores case and accents", () => {
    expect(names("Voeg de CRÈME FRAÎCHE toe.", ["crème fraîche"])).toEqual(["crème fraîche"]);
  });

  describe("compounds", () => {
    it("finds a compound ingredient by its head word in the step", () => {
      expect(names("Smelt de boter in een pan.", ["roomboter", "suiker"])).toEqual(["roomboter"]);
      expect(names("Bak de champignons.", ["kastanjechampignons"])).toEqual([
        "kastanjechampignons",
      ]);
      expect(names("Rooster de noten.", ["ongezouten pistachenoten"])).toEqual([
        "ongezouten pistachenoten",
      ]);
      expect(names("Bak de vis kort.", ["witvis"])).toEqual(["witvis"]);
    });

    it("finds an ingredient inside a compound in the step", () => {
      expect(names("Voeg de tuinerwten toe.", ["erwten"])).toEqual(["erwten"]);
      // Only the head counts: the knoflook in it stays unlinked.
      expect(names("Maak een knoflookmayonaise.", ["mayonaise", "knoflook"])).toEqual([
        "mayonaise",
      ]);
    });

    it("leaves a head word alone when another ingredient has it too", () => {
      expect(names("Verhit de olie.", ["zonnebloemolie", "olijfolie"])).toEqual([]);
      expect(names("Verhit de olie.", ["olie", "sesamolie"])).toEqual(["olie"]);
      expect(names("Besprenkel met sesamolie.", ["olie", "sesamolie"])).toEqual(["sesamolie"]);
    });

    it("does not take generic head words", () => {
      expect(names("Kook de pasta.", ["misopasta"])).toEqual([]);
      expect(names("Giet het water af.", ["rozenwater"])).toEqual([]);
      expect(names("Maak de saus.", ["sojasaus"])).toEqual([]);
      expect(names("Schil de appels.", ["aardappelen"])).toEqual([]);
      expect(names("Voeg de andere kruiden toe.", ["koriander"])).toEqual([]);
    });

    it("keeps short parts out", () => {
      expect(names("Snijd de ui.", ["bosui"])).toEqual([]);
      expect(names("Rasp de kaas.", ["roomkaasje"])).toEqual([]);
    });
  });
});
